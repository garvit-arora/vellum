import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import * as XLSX from "xlsx";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const BulkAiSchema = z.object({
  candidates: z.array(
    z.object({
      name: z.string(),
      email: z.string(),
    })
  ),
});

function inferNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "Candidate";
  return local
    .replace(/[._+-]+/g, " ")
    .replace(/\d+/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ") || "Candidate";
}

function dedupeCandidates(
  raw: Array<{ name?: string; email?: string }>
): Array<{ name: string; email: string }> {
  const seen = new Set<string>();
  const out: Array<{ name: string; email: string }> = [];
  for (const item of raw) {
    const email = (item.email ?? "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (seen.has(email)) continue;
    seen.add(email);
    const name = (item.name ?? "").trim() || inferNameFromEmail(email);
    out.push({ name: name.slice(0, 120), email });
  }
  return out.slice(0, 200);
}

function extractFromSheetRows(
  rows: Array<Record<string, unknown>>
): Array<{ name: string; email: string }> {
  const found: Array<{ name: string; email: string }> = [];
  for (const row of rows) {
    const entries = Object.entries(row);
    let email = "";
    let name = "";
    let firstName = "";
    let lastName = "";

    for (const [k, v] of entries) {
      const key = k.toLowerCase().trim();
      const val = String(v ?? "").trim();
      if (!val) continue;

      if (!email && (key.includes("email") || key.includes("mail"))) {
        const m = val.match(EMAIL_REGEX);
        if (m?.[0]) email = m[0];
      } else if (key.includes("first") && key.includes("name")) {
        firstName = val;
      } else if (key.includes("last") && key.includes("name")) {
        lastName = val;
      } else if (!name && (key.includes("name") || key.includes("candidate"))) {
        name = val;
      }
    }

    // Fallback: scan any cell for an email if header wasn't labeled clearly
    if (!email) {
      for (const [, v] of entries) {
        const m = String(v ?? "").match(EMAIL_REGEX);
        if (m?.[0]) {
          email = m[0];
          break;
        }
      }
    }

    if (!name && (firstName || lastName)) {
      name = `${firstName} ${lastName}`.trim();
    }

    if (email) {
      found.push({ name, email });
    }
  }
  return dedupeCandidates(found);
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json(
        { ok: false, error: "Please upload a PDF, Excel (.xlsx/.xls), or CSV file." },
        { status: 400 }
      );
    }

    const fileName = file instanceof File && file.name ? file.name : "candidates";
    const lower = fileName.toLowerCase();
    const bytes = new Uint8Array(await file.arrayBuffer());

    let candidates: Array<{ name: string; email: string }> = [];

    if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) {
      const wb = XLSX.read(bytes, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (firstSheet) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          wb.Sheets[firstSheet],
          { defval: "" }
        );
        candidates = extractFromSheetRows(rows);
      }
    } else if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      const extracted = await extractText(bytes, { mergePages: true });
      const pdfText = (
        Array.isArray(extracted.text)
          ? extracted.text.join("\n")
          : String(extracted.text ?? "")
      ).slice(0, 24000);

      // Use Azure OpenAI to cleanly isolate ONLY name + email and discard all other details
      const aiRes = await callAzureOpenAIJson({
        schema: BulkAiSchema,
        systemPrompt: [
          "Extract ONLY each candidate's full name and email address from the document text.",
          "DISCARD and IGNORE all other fields (phone, address, college, age, GPA, gender, notes, links).",
          'Return strict JSON: { "candidates": [{ "name": string, "email": string }] }',
        ].join("\n"),
        userPrompt: pdfText.slice(0, 12000),
      });

      if (aiRes.ok && aiRes.data?.candidates?.length) {
        candidates = dedupeCandidates(aiRes.data.candidates);
      } else {
        // Regex fallback if AI unreachable
        const emails = Array.from(new Set(pdfText.match(EMAIL_REGEX) ?? []));
        candidates = dedupeCandidates(
          emails.map((email) => ({ name: inferNameFromEmail(email), email }))
        );
      }
    } else {
      const plain = await file.text();
      const emails = Array.from(new Set(plain.match(EMAIL_REGEX) ?? []));
      candidates = dedupeCandidates(
        emails.map((email) => ({ name: inferNameFromEmail(email), email }))
      );
    }

    if (candidates.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No valid email addresses found in the uploaded file." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      fileName,
      count: candidates.length,
      candidates,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to parse candidate file.",
      },
      { status: 500 }
    );
  }
}

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { z } from "zod";
import {
  getGoogleSheetCsvUrls,
  getWorkflowById,
  saveWorkflow,
} from "@/lib/workflow-store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";
import { uploadResumeToFutureAgiKB } from "@/lib/future-agi-kb";
import { saveCandidateProfile } from "@/lib/candidate-store";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { getJobFormById } from "@/lib/form-store";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

// Exclude demographic & contact-noise columns so ONLY technical/relevant details are stored
const IGNORED_COLUMN_REGEX =
  /\b(timestamp|phone|mobile|whatsapp|contact|age|dob|date of birth|gender|sex|college|university|school|gpa|cgpa|grade|address|city|state|country|pin|zip|marital|nationality|ethnicity|race|religion|photo|resume url)\b/i;

const TailoredQuestionsSchema = z.object({
  skills: z.array(z.string()).max(15),
  questions: z.array(z.string()).max(4),
});

interface ParsedCandidateRow {
  name: string;
  email: string;
  relevantDetails: string;
}

const RunSchema = z.object({
  workflowId: z.string().min(1),
  sheetUrl: z.string().optional(),
  formId: z.string().optional(),
  origin: z.string().optional(),
  rows: z
    .array(
      z.object({
        name: z.string(),
        email: z.string().email(),
        relevantDetails: z.string().optional(),
      })
    )
    .optional(),
});

function inferName(email: string): string {
  const local = email.split("@")[0] ?? "Candidate";
  return (
    local
      .replace(/[._+-]+/g, " ")
      .replace(/\d+/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ") || "Candidate"
  );
}

function extractCandidatesFromCsv(csvText: string): ParsedCandidateRow[] {
  const wb = XLSX.read(csvText, { type: "string" });
  const sheet = wb.SheetNames[0];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheet], {
    defval: "",
  });

  const seen = new Set<string>();
  const out: ParsedCandidateRow[] = [];

  for (const row of rows) {
    let email = "";
    let name = "";
    let first = "";
    let last = "";
    const detailParts: string[] = [];

    for (const [k, v] of Object.entries(row)) {
      const key = k.toLowerCase().trim();
      const val = String(v ?? "").trim();
      if (!val) continue;

      if (!email && (key.includes("email") || key.includes("mail"))) {
        const m = val.match(EMAIL_REGEX);
        if (m?.[0]) email = m[0].toLowerCase();
      } else if (key.includes("first") && key.includes("name")) {
        first = val;
      } else if (key.includes("last") && key.includes("name")) {
        last = val;
      } else if (!name && (key.includes("name") || key.includes("candidate"))) {
        name = val;
      } else if (!IGNORED_COLUMN_REGEX.test(key)) {
        // Keep only role-relevant form answers (projects, stack, experience, GitHub, etc.)
        detailParts.push(`${k.trim()}: ${val.slice(0, 400)}`);
      }
    }

    if (!email) {
      for (const [, v] of Object.entries(row)) {
        const m = String(v ?? "").match(EMAIL_REGEX);
        if (m?.[0]) {
          email = m[0].toLowerCase();
          break;
        }
      }
    }
    if (!email || seen.has(email)) continue;
    seen.add(email);
    const fullName = name || `${first} ${last}`.trim() || inferName(email);
    out.push({
      name: fullName.slice(0, 120),
      email,
      relevantDetails: detailParts.join("\n").slice(0, 2400),
    });
  }
  return out;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid workflow execution request." },
      { status: 400 }
    );
  }

  const wf = await getWorkflowById(parsed.data.workflowId);
  if (!wf) {
    return NextResponse.json(
      { ok: false, error: "Workflow not found." },
      { status: 404 }
    );
  }

  const origin =
    parsed.data.origin ||
    req.headers.get("origin") ||
    "http://localhost:3000";

  let candidates: ParsedCandidateRow[] = [];
  let sourceLabel =
    wf.sourceType === "vellum_form"
      ? "Vellum Form"
      : wf.sourceType === "google_sheet"
        ? "Google Sheet"
        : "Excel / CSV";

  if (parsed.data.rows && parsed.data.rows.length > 0) {
    candidates = parsed.data.rows.map((r) => ({
      name: r.name.trim() || inferName(r.email),
      email: r.email.trim().toLowerCase(),
      relevantDetails: (r.relevantDetails || "").trim().slice(0, 2400),
    }));
  } else if (wf.sourceType === "vellum_form" || parsed.data.formId) {
    const targetFormId = parsed.data.formId || wf.formId || "";
    const form = targetFormId ? await getJobFormById(targetFormId) : null;
    if (!form) {
      return NextResponse.json(
        {
          ok: false,
          error: "Select a published Vellum Form in the Trigger node first.",
        },
        { status: 400 }
      );
    }
    sourceLabel = `Form: ${form.headlinePrefix || form.roleName}`;
    const seen = new Set<string>();
    for (const sub of form.submissions) {
      const email = (sub.email || "").trim().toLowerCase();
      if (!email || !EMAIL_REGEX.test(email) || seen.has(email)) continue;
      seen.add(email);
      const detailParts: string[] = [];
      if (sub.experience) detailParts.push(`Experience: ${sub.experience.slice(0, 500)}`);
      if (sub.linkedin) detailParts.push(`LinkedIn: ${sub.linkedin}`);
      if (sub.github) detailParts.push(`GitHub: ${sub.github}`);
      if (sub.answers) {
        for (const [k, v] of Object.entries(sub.answers)) {
          const valStr = Array.isArray(v) ? v.join(", ") : String(v ?? "").trim();
          if (valStr && !IGNORED_COLUMN_REGEX.test(k)) {
            detailParts.push(`${k}: ${valStr.slice(0, 400)}`);
          }
        }
      }
      candidates.push({
        name: (sub.name || inferName(email)).trim().slice(0, 120),
        email,
        relevantDetails: detailParts.join("\n").slice(0, 2400),
      });
    }
  } else {
    const rawUrl = parsed.data.sheetUrl || wf.sheetUrl || "";
    const csvUrls = getGoogleSheetCsvUrls(rawUrl);
    if (csvUrls.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Provide a valid public Google Sheet URL (Share -> Anyone with link can view) or upload an Excel/CSV file.",
        },
        { status: 400 }
      );
    }
    try {
      let csvText = "";
      let lastStatus = 0;
      for (const csvUrl of csvUrls) {
        const fetchRes = await fetch(csvUrl, {
          cache: "no-store",
          redirect: "follow",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; VellumBot/1.0; +https://vellum.local)",
          },
        });
        lastStatus = fetchRes.status;
        if (fetchRes.ok) {
          const text = await fetchRes.text();
          // Ensure Google didn't return an HTML sign-in page
          if (text && !text.trimStart().startsWith("<!DOCTYPE html") && !text.trimStart().startsWith("<html")) {
            csvText = text;
            break;
          }
        }
      }
      if (!csvText) {
        return NextResponse.json(
          {
            ok: false,
            error: `Could not read Google Sheet (HTTP ${lastStatus || 400}). Make sure the sheet is published to web (File → Share → Publish to web) or set to "Anyone with the link can view".`,
          },
          { status: 502 }
        );
      }
      candidates = extractCandidatesFromCsv(csvText);
      sourceLabel = "Google Sheet (Live CSV)";
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to fetch Google Sheet.",
        },
        { status: 502 }
      );
    }
  }

  const alreadySent = new Set(wf.sentEmails.map((e) => e.toLowerCase()));
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const newlySent: string[] = [];

  for (const c of candidates) {
    if (alreadySent.has(c.email)) {
      skippedCount++;
      continue;
    }

    // 1. If form contains relevant technical details, store in Future AGI Knowledge Base
    //    AND pre-generate tailored questions so the live interview opens prepared!
    if (c.relevantDetails && c.relevantDetails.length >= 20) {
      const kbIdSlug = `form-${crypto
        .createHash("sha1")
        .update(c.email)
        .digest("hex")
        .slice(0, 8)}`;

      void uploadResumeToFutureAgiKB({
        candidateId: kbIdSlug,
        candidateName: c.name,
        kitId: wf.kitId,
        sanitizedText: c.relevantDetails,
        originalFileName: `${kbIdSlug}-form-details.txt`,
      });

      const prepRes = await callAzureOpenAIJson({
        schema: TailoredQuestionsSchema,
        systemPrompt: [
          `Extract technical skills and prepare 3 sharp, fair interview questions tailored to this candidate's form submission for the role "${wf.roleTitle}".`,
          "NEVER reference age, gender, college name, GPA, or demographic info.",
          'Return strict JSON: { "skills": string[], "questions": string[] }',
        ].join("\n"),
        userPrompt: c.relevantDetails.slice(0, 2000),
      }).catch(() => null);

      const skills = prepRes?.ok && prepRes.data ? prepRes.data.skills : [];
      const preparedQuestions =
        prepRes?.ok && prepRes.data ? prepRes.data.questions : [];

      await saveCandidateProfile({
        kitId: wf.kitId,
        name: c.name,
        email: c.email,
        about: c.relevantDetails.slice(0, 600),
        resumeText: c.relevantDetails,
        resumeChunks: c.relevantDetails.match(/.{1,360}/g) ?? [],
        extractedSkills: skills,
        extractedHighlights: preparedQuestions,
      }).catch(() => {});
    }

    // 2. Send unique Round 1 invite email via Resend
    try {
      const sendRes = await fetch(`${origin.replace(/\/+$/, "")}/api/invites/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: wf.kitId,
          candidateName: c.name,
          candidateEmail: c.email,
          round: 1,
          origin,
        }),
      });
      if (sendRes.ok) {
        sentCount++;
        alreadySent.add(c.email);
        newlySent.push(c.email);
      } else {
        failedCount++;
      }
    } catch {
      failedCount++;
    }
  }

  const runLog = {
    runId: `wfr-${crypto.randomBytes(3).toString("hex")}`,
    at: new Date().toISOString(),
    source: sourceLabel,
    checkedCount: candidates.length,
    sentCount,
    skippedCount,
    failedCount,
    sampleEmails: newlySent.slice(0, 5),
  };

  const updated = await saveWorkflow({
    ...wf,
    sheetUrl: parsed.data.sheetUrl || wf.sheetUrl,
    lastSyncedAt: runLog.at,
    sentEmails: Array.from(alreadySent),
    runs: [runLog, ...(wf.runs ?? [])].slice(0, 20),
  });

  // Forward workflow execution span to Future AGI traceAI
  const trace = createTraceContext();
  trace.recordStaticSpan("workflow.auto_invite", "chain", "ok", {
    workflow_id: wf.id,
    kit_id: wf.kitId,
    role: wf.roleTitle,
    source: sourceLabel,
    checked_count: candidates.length,
    sent_count: sentCount,
    skipped_count: skippedCount,
    failed_count: failedCount,
  });
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  return NextResponse.json({
    ok: true,
    workflow: updated,
    run: runLog,
  });
}

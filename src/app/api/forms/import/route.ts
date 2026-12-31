import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import * as XLSX from "xlsx";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import type { FormBlock } from "@/lib/form-store";

const AiImportSchema = z.object({
  title: z.string(),
  blocks: z.array(
    z.object({
      type: z.enum([
        "short_text",
        "long_text",
        "multiple_choice",
        "checkboxes",
        "dropdown",
        "number",
        "email",
        "link",
        "date",
        "rating",
        "heading1",
        "heading2",
        "text",
        "divider",
      ]),
      label: z.string(),
      placeholder: z.string().optional(),
      required: z.boolean().optional(),
      options: z.array(z.string()).optional(),
    })
  ),
});

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const source = String(form.get("source") ?? "file");
    const file = form.get("file");

    let rawText = String(form.get("text") ?? "").trim();
    let fallbackTitle = "Imported form";

    if (file instanceof Blob && file.size > 0) {
      const fileName = file instanceof File && file.name ? file.name : "form";
      fallbackTitle = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      const lower = fileName.toLowerCase();

      if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractText(bytes, { mergePages: true });
        rawText = (
          Array.isArray(extracted.text)
            ? extracted.text.join("\n")
            : String(extracted.text ?? "")
        ).slice(0, 16000);
      } else if (lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const wb = XLSX.read(bytes, { type: "array" });
        const sheet = wb.SheetNames[0];
        if (sheet) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
            wb.Sheets[sheet],
            { defval: "" }
          );
          const headers = rows[0] ? Object.keys(rows[0]) : [];
          if (headers.length > 0) {
            const blocks: FormBlock[] = headers.slice(0, 20).map((h, i) => {
              const l = h.toLowerCase();
              const type = l.includes("email")
                ? "email"
                : l.includes("date")
                  ? "date"
                  : l.includes("link") || l.includes("url") || l.includes("github") || l.includes("linkedin")
                    ? "link"
                    : l.includes("project") || l.includes("about") || l.includes("experience")
                      ? "long_text"
                      : "short_text";
              return {
                id: `imp-${Date.now()}-${i}`,
                type,
                label: h.trim() || `Question ${i + 1}`,
                placeholder: `Enter ${h.trim().toLowerCase()}`,
                required: l.includes("name") || l.includes("email"),
              };
            });
            return NextResponse.json({ ok: true, title: fallbackTitle, blocks });
          }
        }
      } else if (lower.endsWith(".json")) {
        const txt = await file.text();
        try {
          const parsed = JSON.parse(txt);
          if (Array.isArray(parsed?.blocks) && parsed.blocks.length > 0) {
            const blocks: FormBlock[] = parsed.blocks.slice(0, 30).map((b: Partial<FormBlock>, i: number) => ({
              id: `imp-${Date.now()}-${i}`,
              type: b.type || "short_text",
              label: String(b.label || `Question ${i + 1}`),
              placeholder: b.placeholder,
              required: Boolean(b.required),
              options: Array.isArray(b.options) ? b.options.map(String) : undefined,
            }));
            return NextResponse.json({
              ok: true,
              title: String(parsed.title || parsed.headlinePrefix || fallbackTitle),
              blocks,
            });
          }
        } catch {
          // Fall through to AI extraction
        }
        rawText = txt.slice(0, 12000);
      } else {
        rawText = (await file.text()).slice(0, 12000);
      }
    }

    if (!rawText || rawText.length < 5) {
      return NextResponse.json(
        { ok: false, error: "Could not read content from the uploaded file." },
        { status: 400 }
      );
    }

    const aiRes = await callAzureOpenAIJson({
      schema: AiImportSchema,
      systemPrompt: [
        "Convert this imported form document/text/schema into clean Vellum Tally-style form blocks.",
        "Preserve question intent and choices. Never invent demographic questions (age, gender, race, GPA).",
        'Return STRICT JSON: { "title": string, "blocks": [{ "type", "label", "placeholder"?, "required"?, "options"? }] }',
      ].join("\n"),
      userPrompt: `Source: ${source}\n\n${rawText.slice(0, 10000)}`,
    });

    if (aiRes.ok && aiRes.data && aiRes.data.blocks.length > 0) {
      const blocks: FormBlock[] = aiRes.data.blocks.map((b, i) => ({
        id: `imp-${Date.now()}-${i}`,
        type: b.type,
        label: b.label,
        placeholder: b.placeholder,
        required: b.required ?? false,
        options: b.options,
      }));
      return NextResponse.json({
        ok: true,
        title: aiRes.data.title || fallbackTitle,
        blocks,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Could not convert imported content into form blocks." },
      { status: 422 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Import failed." },
      { status: 500 }
    );
  }
}

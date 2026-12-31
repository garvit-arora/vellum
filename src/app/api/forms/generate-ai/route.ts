import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { defaultFormBlocks, type FormBlock } from "@/lib/form-store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const GenSchema = z.object({
  prompt: z.string().min(3).max(1200),
  roleName: z.string().optional(),
});

const AiFormSchema = z.object({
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
  summary: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = GenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Please describe the form you want to create." },
      { status: 400 }
    );
  }

  const aiRes = await callAzureOpenAIJson({
    schema: AiFormSchema,
    systemPrompt: [
      "You are an expert hiring form designer inside Vellum (a Tally-style doc form builder).",
      "Generate a clean, practical job application form with 5 to 9 blocks.",
      "ALWAYS include a Full name (short_text, required) and Email (email, required) block.",
      "NEVER include demographic questions (age, gender, race, college pedigree, GPA, marital status, photo).",
      "Allowed types: short_text, long_text, multiple_choice, checkboxes, dropdown, number, email, link, date, rating, heading1, heading2, text, divider.",
      'Return STRICT JSON: { "title": string, "summary": string, "blocks": [{ "type", "label", "placeholder"?, "required"?, "options"? }] }',
    ].join("\n"),
    userPrompt: [
      `Request: ${parsed.data.prompt}`,
      parsed.data.roleName ? `Target Role: ${parsed.data.roleName}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  if (aiRes.ok && aiRes.data && aiRes.data.blocks.length > 0) {
    const blocks: FormBlock[] = aiRes.data.blocks.map((b, i) => ({
      id: `ai-${Date.now()}-${i}`,
      type: b.type,
      label: b.label,
      placeholder: b.placeholder,
      required: b.required ?? false,
      options: b.options,
    }));

    const trace = createTraceContext();
    trace.recordStaticSpan("job_form.ai_generate", "llm", "ok", {
      prompt_preview: parsed.data.prompt.slice(0, 140),
      block_count: blocks.length,
      title: aiRes.data.title,
    }, aiRes.latencyMs || 1);
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);

    return NextResponse.json({
      ok: true,
      title: aiRes.data.title,
      summary: aiRes.data.summary || `Built ${blocks.length} form blocks tailored to your request.`,
      blocks,
    });
  }

  return NextResponse.json({
    ok: true,
    title: parsed.data.roleName || "Technical Application",
    summary: "Created a clean starter form with name, email, links, project highlights, and preferred date.",
    blocks: defaultFormBlocks(),
  });
}

import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { recordLearningSignal } from "@/lib/learning-loop";
import { readPeopleStore } from "@/lib/candidate-store";
import {
  getKitById,
  saveRun,
  type TraceRunRecord,
} from "@/lib/store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

function getEnvLocal(name: string): string {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, "").trim();
    }
  } catch {
    // Fallback
  }
  return process.env[name]?.trim() ?? "";
}

const EvalRequestSchema = z.object({
  kitId: z.string(),
  transcript: z.array(
    z.object({
      speaker: z.enum(["ai", "candidate"]),
      text: z.string(),
    })
  ),
  code: z.string().optional(),
  boardSummary: z.string().optional(),
  sandboxSummary: z.string().optional(),
});

const RubricOutputSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterion: z.string(),
        weight: z.number(),
        score: z.number().min(0).max(4).nullable(),
        evidenceQuote: z.string().min(3),
        rationale: z.string().min(5),
      })
    )
    .min(1),
  overallSummary: z.string().min(10),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = EvalRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid evaluation payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const kit = await getKitById(parsed.data.kitId);
  const ctx = createTraceContext();

  const rubricSpec = kit?.question?.rubric ?? [
    {
      criterion: "Problem Decomposition & Constraints",
      weight: 25,
      evidenceSource: "Transcript quote",
    },
    {
      criterion: "Correctness & Edge-Case Handling",
      weight: 30,
      evidenceSource: "Sandbox output or code snippet",
    },
    {
      criterion: "Failure-Mode & Scale Tradeoffs",
      weight: 25,
      evidenceSource: "Transcript quote",
    },
    {
      criterion: "Clarity & Communication",
      weight: 20,
      evidenceSource: "Transcript quote",
    },
  ];

  const systemPrompt = [
    "You are an evidence-linked technical interview rubric grader.",
    "STRICT ANTI-HALLUCINATION RULE: Every score (0-4) MUST cite a verbatim quote from the candidate transcript or sandbox output in `evidenceQuote`. If no evidence exists for a criterion, set `score: null` and explain what is missing.",
    "FAIRNESS RULE: Never score age, gender, college name, appearance, or demographic attributes.",
    'Return strict JSON: { "criteria": [{ "criterion", "weight", "score": 0..4 | null, "evidenceQuote", "rationale" }], "overallSummary": string }',
  ].join("\n\n");

  const userPrompt = [
    `Kit: ${kit?.title ?? parsed.data.kitId} (${kit?.category ?? "Technical"})`,
    `Rubric Criteria:\n${JSON.stringify(rubricSpec, null, 2)}`,
    parsed.data.sandboxSummary
      ? `Sandbox Result:\n${parsed.data.sandboxSummary}`
      : "Sandbox Result: Not executed",
    parsed.data.code ? `Candidate Code:\n${parsed.data.code}` : "",
    parsed.data.boardSummary
      ? `Whiteboard Architecture Summary:\n${parsed.data.boardSummary}`
      : "",
    `Transcript:\n${parsed.data.transcript
      .map((t) => `${t.speaker === "ai" ? "AI" : "Candidate"}: ${t.text}`)
      .join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const { result: evalRes } = await ctx.withSpan(
    "llm.rubric.evaluate",
    "Azure OpenAI",
    { kitId: parsed.data.kitId },
    async (setAttrs) => {
      const r = await callAzureOpenAIJson({
        systemPrompt,
        userPrompt,
        schema: RubricOutputSchema,
        temperature: 0.1,
      });
      setAttrs({ ok: r.ok, latencyMs: r.latencyMs, error: r.error ?? null });
      return r;
    }
  );

  if (!evalRes.ok || !evalRes.data) {
    return NextResponse.json(
      {
        ok: false,
        configured: evalRes.configured,
        error: evalRes.error || "Rubric evaluation failed",
      },
      { status: evalRes.configured ? 502 : 503 }
    );
  }

  const forwarded = await forwardTraceToFutureAGI(ctx.traceId, ctx.spans);

  const run: TraceRunRecord = {
    runId: ctx.runId,
    traceId: ctx.traceId,
    kitId: parsed.data.kitId,
    kitTitle: kit?.title ?? parsed.data.kitId,
    kind: "rubric_grading",
    status: "verified",
    createdAt: new Date().toISOString(),
    spans: ctx.spans,
    rubricEvaluation: {
      ...evalRes.data,
      source: "azure_openai",
      evaluatedAt: new Date().toISOString(),
    },
    forwardedToFutureAGI: forwarded,
  };

  await saveRun(run);

  // Feed anonymized interview outcome into the self-improving question engine + Future AGI Knowledge Base
  const scoredCriteria = evalRes.data.criteria.filter((c) => typeof c.score === "number");
  const avgScoreRatio =
    scoredCriteria.length > 0
      ? scoredCriteria.reduce((acc, c) => acc + Number(c.score ?? 0), 0) /
        (scoredCriteria.length * 4)
      : 0;
  const lowCriteria = scoredCriteria
    .filter((c) => Number(c.score ?? 0) <= 2)
    .map((c) => c.criterion);

  void recordLearningSignal(
    {
      kind: "interview_eval",
      role: kit?.role ?? kit?.title ?? parsed.data.kitId,
      kitId: parsed.data.kitId,
      questionTitle: kit?.title ?? parsed.data.kitId,
      scoreRatio: avgScoreRatio,
      weakAreas: lowCriteria.slice(0, 4),
      note: evalRes.data.overallSummary || `Completed interview evaluation across ${scoredCriteria.length} criteria.`,
    },
    true
  );

  // Automatically email the evidence-linked report to the registered recruiter via Resend
  let reportEmailed = false;
  try {
    const people = await readPeopleStore();
    const recruiterEmail = people.recruiter?.recruiterEmail?.trim();
    const resendKey = getEnvLocal("RESEND_API_KEY");
    const fromEmail = getEnvLocal("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
    const origin = req.headers.get("origin") || "http://localhost:3000";

    if (recruiterEmail && resendKey) {
      const rowsHtml = evalRes.data.criteria
        .map(
          (c) => `
            <tr>
              <td style="padding:10px;border-bottom:1px solid #e5e7eb;font-weight:600;">${c.criterion}</td>
              <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${c.score !== null ? `${c.score}/4` : "—"}</td>
              <td style="padding:10px;border-bottom:1px solid #e5e7eb;color:#4b5563;">"${c.evidenceQuote}"</td>
            </tr>`
        )
        .join("");

      const html = `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;max-width:620px;margin:0 auto;padding:32px;color:#191919;background:#fff;border:1px solid #e5e7eb;border-radius:16px;">
          <p style="font-size:12px;color:#2383e2;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin:0 0 8px;">Interview Report Ready</p>
          <h1 style="font-size:22px;margin:0 0 10px;">${kit?.title ?? parsed.data.kitId}</h1>
          <p style="font-size:14px;color:#4b5563;line-height:1.6;margin:0 0 18px;">${evalRes.data.overallSummary}</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin:0 0 20px;">
            <thead><tr style="background:#f9fafb;text-align:left;"><th style="padding:10px;">Criterion</th><th style="padding:10px;">Score</th><th style="padding:10px;">Evidence</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <a href="${origin}/runs/${run.runId}" style="display:inline-block;background:#191919;color:#fff;text-decoration:none;padding:11px 22px;border-radius:8px;font-size:14px;font-weight:600;">View Full Trace & Report →</a>
        </div>
      `;

      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recruiterEmail],
          subject: `Candidate Report: ${kit?.role ?? parsed.data.kitId} (${run.runId})`,
          html,
        }),
      });
      reportEmailed = mailRes.ok;
    }
  } catch {
    // Non-fatal if mail fails
  }

  return NextResponse.json({ ok: true, run, reportEmailed });
}

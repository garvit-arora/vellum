import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { getRoleSpecialization } from "@/lib/role-difficulty";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const RequestSchema = z.object({
  role: z.string().min(1).max(160),
  category: z.string().optional(),
  topic: z.string().max(200).optional(),
  difficulty: z.enum(["Easy", "Medium", "Hard"]).optional(),
});

const McqSetSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(10).max(260),
        options: z.array(z.string().min(1).max(140)).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(8).max(240),
        difficulty: z.enum(["Easy", "Medium", "Hard"]),
      })
    )
    .min(1)
    .max(4),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid MCQ request." },
      { status: 400 }
    );
  }

  const spec = getRoleSpecialization(parsed.data.role, parsed.data.category);
  if (!spec.allowMcqFallback) {
    return NextResponse.json(
      {
        ok: false,
        blocked: true,
        error: "MCQ fallback is disabled for Senior / Staff roles.",
      },
      { status: 403 }
    );
  }

  const trace = createTraceContext();
  const { result } = await trace.withSpan(
    "questions.generate_mcq_fallback",
    "azure_openai",
    {
      role: parsed.data.role,
      track: spec.track,
      difficulty: parsed.data.difficulty ?? "Easy",
    },
    async () =>
      callAzureOpenAIJson({
        systemPrompt: [
          "You generate concise, fair, multiple-choice technical concept checks for candidates who need a gentler entry point.",
          spec.questionPromptDirective,
          "Return STRICT JSON: { questions: [{ question, options: [4 distinct options], correctIndex: 0-3, explanation, difficulty }] }.",
          "Make distractors realistic and never trick/ambiguous. Keep every question under 2 sentences.",
        ].join("\n"),
        userPrompt: `Role: ${parsed.data.role}\nTrack: ${parsed.data.category ?? "General"}\nTopic: ${parsed.data.topic || spec.focusAreas.join(", ")}\nTarget difficulty: ${parsed.data.difficulty ?? (spec.track === "ai_ml" ? "Medium" : "Easy")}\nGenerate 3 MCQs (progressing Easy -> Medium).`,
        schema: McqSetSchema,
        temperature: 0.45,
      })
  );

  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  if (!result.ok || !result.data?.questions?.length) {
    return NextResponse.json(
      { ok: false, error: result.error || "Could not generate MCQs." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    questions: result.data.questions,
    track: spec.track,
    traceId: trace.traceId,
  });
}

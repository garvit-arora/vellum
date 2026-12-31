import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { pickCodeforcesPair } from "@/lib/codeforces";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { getKitById } from "@/lib/store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";
import { buildAdaptiveQuestionGuidance } from "@/lib/learning-loop";
import { getRoleSpecialization } from "@/lib/role-difficulty";

const NextQuestionSchema = z.object({
  kitId: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  excludeTitles: z.array(z.string()).optional(),
  excludeCfIds: z.array(z.string()).optional(),
  requestNote: z.string().max(400).optional(),
});

export interface GeneratedCodingProblem {
  badge: string;
  difficulty: string;
  title: string;
  prompt: string;
  constraints: string[];
  examples: Array<{
    input: string;
    output: string;
    explanation?: string;
  }>;
  sourceTag?: string;
  cfIdsUsed?: string[];
  starterCode?: string;
}

const ProblemJsonSchema = z.object({
  badge: z.string(),
  difficulty: z.string(),
  title: z.string(),
  prompt: z.string(),
  constraints: z.array(z.string()),
  examples: z.array(
    z.object({
      input: z.string(),
      output: z.string(),
      explanation: z.string().optional(),
    })
  ),
  starterCode: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = NextQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid question request" },
      { status: 400 }
    );
  }

  const {
    kitId,
    difficulty = "medium",
    excludeTitles = [],
    excludeCfIds = [],
    requestNote = "",
  } = parsed.data;

  const stored = await getKitById(kitId);
  const bank = EXPANDED_ROLE_KITS.find((k) => k.id === kitId);
  const role = stored?.role || bank?.role || "Software Engineer";
  const category = stored?.category || bank?.category || "DSA";
  const spec = getRoleSpecialization(role, category);
  const isAiRole = spec.track === "ai_ml";
  const effectiveCfDifficulty: "medium" | "hard" =
    difficulty === "hard" && !isAiRole ? "hard" : "medium";

  // Pull 2 live/archived Codeforces problems + Future AGI closed-loop adaptive calibration!
  const [cfPair, adaptive] = await Promise.all([
    pickCodeforcesPair(excludeCfIds, effectiveCfDifficulty),
    buildAdaptiveQuestionGuidance(role),
  ]);
  const combinedExcludeTitles = Array.from(
    new Set([...excludeTitles, ...adaptive.recentTitles])
  );

  const systemPrompt = isAiRole
    ? `You are a Principal AI & Data Systems interviewer designing a brand-new, realistic coding challenge.
${spec.questionPromptDirective}
Return STRICT JSON matching this exact schema:
{
  "badge": "Python · AI & Data" (or relevant short tag),
  "difficulty": "${difficulty === "easy" ? "Easy" : difficulty === "hard" ? "Hard" : "Medium"}",
  "title": "Concise compelling title (different from excluded titles)",
  "prompt": "A thorough, detailed 2-3 paragraph problem statement. Keep the coding/data-structure mechanics EASY to MEDIUM (clean Python/Pandas/vector/pipeline logic), while embedding VERY HARD real-world AI engineering judgment (hallucination checks, RAG retrieval skew, eval metrics, KV-cache/latency budgets, or edge cases).",
  "constraints": ["3 to 4 concrete constraints"],
  "examples": [
    { "input": "clear input example", "output": "clear output example", "explanation": "brief step-by-step explanation" },
    { "input": "second edge-case input", "output": "second output", "explanation": "why this edge case works" }
  ],
  "starterCode": "def solve(df):\\n    # Your implementation\\n    pass"
}`
    : `You are a Staff Algorithms interviewer blending Codeforces algorithmic depth with LeetCode clarity.
${spec.questionPromptDirective}
Fuse the core algorithmic ideas from these two real Codeforces problems into a COMPLETELY NEW, original engineering interview problem (never copy them verbatim):
1) ${cfPair[0]?.name} (${cfPair[0]?.id}, rating ${cfPair[0]?.rating}, tags: ${cfPair[0]?.tags.join(", ")})
2) ${cfPair[1]?.name} (${cfPair[1]?.id}, rating ${cfPair[1]?.rating}, tags: ${cfPair[1]?.tags.join(", ")})

Return STRICT JSON matching this exact schema:
{
  "badge": "${category} · Codeforces Mix",
  "difficulty": "${difficulty === "easy" ? "Easy" : difficulty === "hard" ? "Hard" : "Medium"}",
  "title": "Original problem title (must NOT match any excluded title)",
  "prompt": "A thorough, detailed 2-3 paragraph problem statement with real-world context, exact function signature requirements, edge cases, and clear goals (longer and richer than a one-liner).",
  "constraints": ["3 to 5 strict constraints with Big-O target"],
  "examples": [
    { "input": "clear example 1 input", "output": "clear example 1 output", "explanation": "concise walkthrough" },
    { "input": "clear example 2 edge-case input", "output": "clear example 2 output", "explanation": "why edge case yields this output" }
  ],
  "starterCode": "function solve(input) {\\n  // Write your solution here\\n}"
}`;

  const userPrompt = [
    `Role: ${role}`,
    `Difficulty requested: ${difficulty}`,
    adaptive.guidanceText ? adaptive.guidanceText : "",
    combinedExcludeTitles.length > 0
      ? `NEVER reuse or closely resemble these previous titles: ${combinedExcludeTitles.join(" | ")}`
      : "",
    requestNote ? `Candidate request: ${requestNote}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const aiRes = await callAzureOpenAIJson({
    systemPrompt,
    userPrompt,
    schema: ProblemJsonSchema,
  });

  if (aiRes.ok && aiRes.data && aiRes.data.title && aiRes.data.prompt) {
    const trace = createTraceContext();
    trace.recordStaticSpan(
      "question.generate_cf_mix",
      "llm",
      "ok",
      {
        kit_id: kitId,
        role,
        difficulty,
        cf_ids: cfPair.map((c) => c.id).join(","),
        generated_title: aiRes.data.title,
        adaptive_signals_used: adaptive.signalCount,
        adaptive_avg_score_pct: adaptive.avgScorePct ?? -1,
      },
      aiRes.latencyMs || 1
    );
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);

    return NextResponse.json({
      ok: true,
      traceId: trace.traceId,
      problem: {
        ...aiRes.data,
        cfIdsUsed: cfPair.map((c) => c.id),
        sourceTag: isAiRole
          ? "AI / Data Pipeline"
          : `Inspired by CF ${cfPair.map((c) => c.id).join(" + ")}`,
      },
    });
  }

  // Fallback crafted directly from the real fetched Codeforces pair if AI fails
  return NextResponse.json({
    ok: true,
    problem: {
      badge: isAiRole ? "Python · Pandas" : "Algorithms · CF Mix",
      difficulty: difficulty === "hard" ? "Hard" : "Medium",
      title: `${cfPair[0]?.name || "Partition Scheduler"} Optimizer`,
      prompt: `You are building a real-time ${role} service that fuses two algorithmic patterns: ${cfPair[0]?.tags.join(", ")} (from CF ${cfPair[0]?.id}) and ${cfPair[1]?.tags.join(", ")} (from CF ${cfPair[1]?.id}).\n\nGiven an array of task descriptors with start time, cost, and priority weight, compute the optimal assignment minimizing the maximum load across workers while honoring strict ordering constraints. Your solution should run cleanly on large inputs, avoid quadratic scans, and handle ties deterministically.`,
      constraints: [
        "1 ≤ n ≤ 2 × 10⁵",
        `Target complexity: O(n log n) or better`,
        "Handle duplicate weights, empty inputs, and single-element arrays",
      ],
      examples: [
        {
          input: "nums = [4, 2, 7, 1, 5], k = 2",
          output: "10",
          explanation: "Partitioning into [4, 2, 1] and [7, 5] balances peak load optimally.",
        },
        {
          input: "nums = [9], k = 1",
          output: "9",
          explanation: "Single element must go to the only worker.",
        },
      ],
      sourceTag: `Inspired by CF ${cfPair.map((c) => c.id).join(" + ")}`,
      cfIdsUsed: cfPair.map((c) => c.id),
      starterCode: isAiRole
        ? "def solve(nums, k):\n    # Implement your solution\n    pass\n"
        : "function solve(nums, k) {\n  // Implement your solution\n  return 0;\n}\n",
    },
  });
}

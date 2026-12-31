import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { runCodeInSandbox } from "@/lib/sandbox";
import { getKitById } from "@/lib/store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";
import { recordLearningSignal } from "@/lib/learning-loop";

const SandboxRunSchema = z.object({
  kitId: z.string().optional(),
  code: z.string().min(1),
  language: z.string().optional(),
  questionTitle: z.string().optional(),
  questionPrompt: z.string().optional(),
  constraints: z.array(z.string()).optional(),
  examples: z
    .array(
      z.object({
        input: z.string(),
        output: z.string(),
      })
    )
    .optional(),
  functionName: z.string().regex(/^[a-zA-Z_$][a-zA-Z0-9_$]*$/).optional(),
  testCases: z
    .array(
      z.object({
        name: z.string(),
        input: z.array(z.unknown()),
        expected: z.unknown(),
      })
    )
    .optional(),
});

const AiJudgeSchema = z.object({
  results: z.array(
    z.object({
      name: z.string(),
      passed: z.boolean(),
      actual: z.string().optional(),
      expected: z.string().optional(),
      error: z.string().optional(),
    })
  ),
  review: z.string().optional(),
  timeComplexity: z.string().optional(),
  spaceComplexity: z.string().optional(),
});

const DEFAULT_FUNCTION_NAME = "solve";
const DEFAULT_TEST_CASES = [
  { name: "Standard ascending window", input: [[1, 3, -1, -3, 5, 3, 6, 7], 3], expected: [3, 3, 5, 5, 6, 7] },
  { name: "Single element", input: [[42], 1], expected: [42] },
  { name: "All negative values", input: [[-5, -2, -9, -1], 2], expected: [-2, -2, -1] },
  { name: "Full array window", input: [[2, 7, 1, 9], 4], expected: [9] },
];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SandboxRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sandbox payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const {
    code,
    language = "javascript",
    questionTitle,
    questionPrompt,
    constraints = [],
    examples = [],
  } = parsed.data;

  // Strict AI code evaluator: judges ANY language (Python/Pandas, Java, C++, JS, TS, Go, etc.)
  // strictly against the EXACT active question, constraints, and edge cases!
  if (questionPrompt && questionPrompt.trim().length > 10) {
    const judgeRes = await callAzureOpenAIJson({
      schema: AiJudgeSchema,
      systemPrompt: `You are a STRICT Staff Engineer code judge & test runner.
Trace the candidate's code mentally line-by-line against 4-5 rigorous test cases (standard, boundary, empty/single-element, duplicate/negative/missing values, and complexity constraint).
Rules:
- Be STRICT: if the code is stubbed, empty, placeholder, returns a dummy value, has syntax errors, logic bugs, wrong edge-case handling, or fails the problem prompt, mark those tests passed: false with a clear short reason.
- Never falsely pass incomplete or wrong code.
- Return STRICT JSON ONLY:
{
  "results": [
    { "name": "Short test case name", "passed": true/false, "actual": "short output or error", "expected": "expected output", "error": "short bug reason if failed, omit if passed" }
  ],
  "review": "2 crisp, constructive sentences reviewing correctness, edge cases, and what to fix.",
  "timeComplexity": "e.g. O(n log n)",
  "spaceComplexity": "e.g. O(n)"
}`,
      userPrompt: [
        `Problem: ${questionTitle || "Coding Problem"}`,
        `Statement:\n${questionPrompt}`,
        constraints.length > 0 ? `Constraints:\n- ${constraints.join("\n- ")}` : "",
        examples.length > 0
          ? `Examples:\n${examples.map((e, i) => `Example ${i + 1}: Input: ${e.input} -> Output: ${e.output}`).join("\n")}`
          : "",
        `Language: ${language}`,
        `Candidate Code:\n\`\`\`${language}\n${code.slice(0, 6000)}\n\`\`\``,
      ]
        .filter(Boolean)
        .join("\n\n"),
    });

    if (judgeRes.ok && judgeRes.data && Array.isArray(judgeRes.data.results) && judgeRes.data.results.length > 0) {
      const normalized = judgeRes.data.results.map((r) => ({
        name: r.name || "Test case",
        passed: Boolean(r.passed),
        actual: r.actual ?? "",
        expected: r.expected ?? "",
        error: r.error,
        durationMs: 0,
      }));
      const passedCount = normalized.filter((r) => r.passed).length;
      const trace = createTraceContext();
      trace.recordStaticSpan(
        "coding.strict_ai_judge",
        "llm",
        "ok",
        {
          question_title: questionTitle || "Coding Problem",
          language,
          passed_count: passedCount,
          total_count: normalized.length,
          all_passed: passedCount === normalized.length,
          time_complexity: judgeRes.data.timeComplexity || "",
        },
        judgeRes.latencyMs || 1
      );
      void forwardTraceToFutureAGI(trace.traceId, trace.spans);

      // Feed strict code judge outcome back into the self-improving question engine
      const failedNames = normalized.filter((r) => !r.passed).map((r) => r.name);
      void recordLearningSignal(
        {
          kind: "code_eval",
          role: questionTitle || "Engineering",
          kitId: parsed.data.kitId || "unknown",
          questionTitle: questionTitle || "Coding Problem",
          scoreRatio: normalized.length > 0 ? passedCount / normalized.length : 0,
          weakAreas: failedNames.slice(0, 4),
          note: judgeRes.data.review || "",
        },
        false
      );

      return NextResponse.json({
        ok: true,
        gradedBy: "ai-strict-judge",
        traceId: trace.traceId,
        review: judgeRes.data.review || "",
        timeComplexity: judgeRes.data.timeComplexity || "",
        spaceComplexity: judgeRes.data.spaceComplexity || "",
        report: {
          passedCount,
          totalCount: normalized.length,
          allPassed: passedCount === normalized.length,
          results: normalized,
        },
      });
    }
  }

  // Fallback to isolated node:vm sandbox if no questionPrompt provided or AI judge unreachable
  let functionName = parsed.data.functionName;
  let testCases = parsed.data.testCases;
  if (parsed.data.kitId) {
    const kit = await getKitById(parsed.data.kitId);
    if (kit?.question) {
      functionName = functionName || kit.question.functionName;
      testCases = testCases || kit.question.testCases;
    }
  }
  if (!functionName || !testCases || testCases.length === 0) {
    functionName = DEFAULT_FUNCTION_NAME;
    testCases = DEFAULT_TEST_CASES;
  }

  const report = runCodeInSandbox({
    code,
    functionName,
    testCases,
  });

  return NextResponse.json({ ok: true, gradedBy: "vm-sandbox", report });
}

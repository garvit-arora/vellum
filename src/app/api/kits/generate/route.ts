import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  callAzureOpenAIJson,
  getAzureConfigStatus,
} from "@/lib/azure-openai";
import { evaluateKitGates } from "@/lib/gates";
import { runHybridRagSearch } from "@/lib/hybrid-rag";
import { checkOmegaNovelty, persistOmegaMemory } from "@/lib/omega-memory";
import { runCodeInSandbox } from "@/lib/sandbox";
import {
  getKitById,
  saveRun,
  upsertKit,
  type GeneratedQuestion,
  type StoredKit,
  type TraceRunRecord,
} from "@/lib/store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const GenerateRequestSchema = z.object({
  kitId: z.string().optional(),
  title: z.string().min(2).max(120),
  role: z.string().min(2).max(120),
  category: z.enum(["DSA", "System Design", "Hybrid"]),
  jobDescription: z.string().max(4000).optional(),
  failureModeSeeds: z.array(z.string()).optional(),
});

const GeneratedQuestionSchema = z.object({
  title: z.string().min(3),
  promptMarkdown: z.string().min(20),
  constraints: z.array(z.string()).min(1),
  failureModeSeeds: z.array(z.string()),
  functionName: z.string().regex(/^[a-zA-Z_$][a-zA-Z0-9_$]*$/),
  starterCode: z.string().min(10),
  referenceSolution: z.string().min(10),
  testCases: z
    .array(
      z.object({
        name: z.string().min(1),
        input: z.array(z.unknown()),
        expected: z.unknown(),
        isEdgeCase: z.boolean().optional(),
      })
    )
    .min(3),
  rubric: z
    .array(
      z.object({
        criterion: z.string().min(3),
        weight: z.number().min(5).max(80),
        evidenceSource: z.string().min(5),
      })
    )
    .min(2),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = GenerateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid generation request", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const ctx = createTraceContext();
  const kitId = input.kitId || `kit-${Date.now().toString(36)}`;
  const existingKit = input.kitId ? await getKitById(input.kitId) : null;

  // 1. Span: jd.parse
  ctx.recordStaticSpan("jd.parse", "Omega Pipeline", "ok", {
    role: input.role,
    category: input.category,
    jdLength: input.jobDescription?.length ?? 0,
    seedCount: input.failureModeSeeds?.length ?? 0,
  });

  // 2. Span: omega.memory.deduplicate (pre-check)
  const { result: preOmega } = await ctx.withSpan(
    "omega.memory.lookup",
    "future-agi/omega",
    { role: input.role, category: input.category },
    async (setAttrs) => {
      const check = await checkOmegaNovelty(
        `${input.title} ${input.role} ${input.jobDescription ?? ""}`
      );
      setAttrs({
        priorCountChecked: check.priorCountChecked,
        preCheckSimilarity: check.maxSimilarity,
      });
      return check;
    }
  );

  // 2b. Span: rag.hybrid_rrf.retrieve (BM25 + CharNgram Vector + RRF)
  const { result: ragResult } = await ctx.withSpan(
    "rag.hybrid_rrf.retrieve",
    "Hybrid RAG (BM25+Vec+RRF)",
    { topK: 4 },
    async (setAttrs) => {
      const res = await runHybridRagSearch({
        query: `${input.title} ${input.role} ${input.jobDescription ?? ""} ${(input.failureModeSeeds ?? []).join(" ")}`,
        topK: 4,
      });
      setAttrs({
        corpusSize: res.corpusSize,
        hitsReturned: res.hits.length,
        topRrfScore: res.hits[0]?.rrfScore ?? 0,
      });
      return res;
    }
  );

  // 3. Span: llm.prompt_and_reference.generate (Azure OpenAI)
  const azureStatus = getAzureConfigStatus();
  const systemPrompt = [
    "You are an expert technical interview designer building NOVEL, un-memorizable coding & system-design prompts.",
    "STRICT FAIRNESS RULES: Never mention age, gender, race, religion, college pedigree, GPA, or photo/appearance scoring.",
    "You MUST return valid JSON matching the exact schema:",
    `{
      "title": string,
      "promptMarkdown": string,
      "constraints": string[],
      "failureModeSeeds": string[],
      "functionName": string (valid JS identifier),
      "starterCode": string (plain JS function definition, NO TypeScript types, NO export keyword),
      "referenceSolution": string (plain JS function definition matching functionName, NO TypeScript types, NO export keyword, NO require/import),
      "testCases": [{ "name": string, "input": any[], "expected": any, "isEdgeCase": boolean }] (at least 4 tests including edge cases; deterministic pure JSON values),
      "rubric": [{ "criterion": string, "weight": number (sum to 100), "evidenceSource": string }]
    }`,
    "The referenceSolution MUST pass all testCases in a pure Node.js vm context with no external modules.",
  ].join("\n\n");

  const userPrompt = [
    `Role: ${input.role}`,
    `Track: ${input.category}`,
    `Kit Title: ${input.title}`,
    input.jobDescription ? `Job Description:\n${input.jobDescription}` : "",
    input.failureModeSeeds?.length
      ? `Failure-Mode Seeds to integrate:\n- ${input.failureModeSeeds.join("\n- ")}`
      : "",
    preOmega.closestMatchTitle
      ? `Avoid repeating prior question titled: "${preOmega.closestMatchTitle}"`
      : "",
    ragResult.hits.length > 0
      ? `Hybrid RAG Context (use for architectural depth, do NOT copy verbatim):\n${ragResult.hits
          .map(
            (h) =>
              `- [${h.doc.source} | RRF=${h.rrfScore}] ${h.doc.title}: ${h.doc.text.slice(0, 220)}`
          )
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const { result: llmRes } = await ctx.withSpan(
    "llm.prompt_and_reference.generate",
    "Azure OpenAI",
    {
      provider: "azure_openai",
      configured: azureStatus.configured,
      deployment: azureStatus.deployment,
      apiStyle: azureStatus.apiStyle,
    },
    async (setAttrs) => {
      const res = await callAzureOpenAIJson({
        systemPrompt,
        userPrompt,
        schema: GeneratedQuestionSchema,
        temperature: 0.35,
      });
      setAttrs({
        ok: res.ok,
        latencyMs: res.latencyMs,
        totalTokens: res.usage?.totalTokens ?? null,
        error: res.error ?? null,
      });
      return res;
    }
  );

  if (!llmRes.ok || !llmRes.data) {
    const failedRun: TraceRunRecord = {
      runId: ctx.runId,
      traceId: ctx.traceId,
      kitId,
      kitTitle: input.title,
      kind: "generation",
      status: "error",
      createdAt: new Date().toISOString(),
      spans: ctx.spans,
      omegaCheck: {
        memoryId: preOmega.memoryId,
        maxSimilarity: preOmega.maxSimilarity,
        closestMatchTitle: preOmega.closestMatchTitle,
        priorCountChecked: preOmega.priorCountChecked,
        isNovel: preOmega.isNovel,
      },
      forwardedToFutureAGI: false,
    };
    await saveRun(failedRun);
    return NextResponse.json(
      {
        ok: false,
        configured: llmRes.configured,
        error: llmRes.error || "Azure OpenAI generation failed",
        run: failedRun,
      },
      { status: llmRes.configured ? 502 : 503 }
    );
  }

  const question: GeneratedQuestion = {
    id: `q-${Date.now().toString(36)}`,
    title: llmRes.data.title,
    category: input.category,
    role: input.role,
    promptMarkdown: llmRes.data.promptMarkdown,
    constraints: llmRes.data.constraints,
    failureModeSeeds: llmRes.data.failureModeSeeds,
    functionName: llmRes.data.functionName,
    starterCode: llmRes.data.starterCode,
    referenceSolution: llmRes.data.referenceSolution,
    testCases: llmRes.data.testCases,
    rubric: llmRes.data.rubric,
    source: "azure_openai",
    model: llmRes.model,
    createdAt: new Date().toISOString(),
  };

  // 4. Span: sandbox.reference.verify
  const { result: sandboxReport } = await ctx.withSpan(
    "sandbox.reference.verify",
    "Isolated VM Worker",
    {
      functionName: question.functionName,
      testCount: question.testCases.length,
    },
    async (setAttrs) => {
      const report = runCodeInSandbox({
        code: question.referenceSolution,
        functionName: question.functionName,
        testCases: question.testCases,
      });
      setAttrs({
        passed: report.passedCount,
        failed: report.failedCount,
        allPassed: report.allPassed,
      });
      return report;
    }
  );

  // 5. Span: omega.novelty.score (post-generation exact prompt check)
  const postOmega = await checkOmegaNovelty(
    `${question.title}\n${question.promptMarkdown}`
  );

  // 6. Span: agent_learn.gates.evaluate
  const gates = evaluateKitGates({
    question,
    omegaCheck: postOmega,
    sandboxReport,
  });
  const allGatesPassed = gates.every((g) => g.status === "passed");
  ctx.recordStaticSpan(
    "agent_learn.gates.evaluate",
    "agent-learning-kit",
    allGatesPassed ? "ok" : "blocked",
    {
      allPassed: allGatesPassed,
      novelty: gates.find((g) => g.gate === "novelty")?.status ?? "blocked",
      solvability:
        gates.find((g) => g.gate === "solvability")?.status ?? "blocked",
      faithfulness:
        gates.find((g) => g.gate === "faithfulness")?.status ?? "blocked",
      fairness_pii:
        gates.find((g) => g.gate === "fairness_pii")?.status ?? "blocked",
    }
  );

  // Persist into Omega Memory only if novel (so future runs deduplicate against it)
  if (postOmega.isNovel) {
    await persistOmegaMemory({
      memoryId: postOmega.memoryId,
      kitId,
      title: question.title,
      role: input.role,
      category: input.category,
      promptText: question.promptMarkdown,
      shingles: postOmega.shingles,
    });
  }

  const forwarded = await forwardTraceToFutureAGI(ctx.traceId, ctx.spans);

  const fairnessGate = gates.find((g) => g.gate === "fairness_pii");
  const noveltyGate = gates.find((g) => g.gate === "novelty");

  const updatedKit: StoredKit = {
    ...(existingKit ?? {
      id: kitId,
      section: "last_updates" as const,
      owner: "Hiring Pipeline",
      createdAt: new Date().toISOString(),
    }),
    id: kitId,
    title: question.title,
    role: input.role,
    category: input.category,
    updatedLabel: allGatesPassed ? "Verified" : "Blocked by gate",
    questionCount: 1,
    verificationStatus: allGatesPassed ? "verified" : "blocked",
    fairnessStatus: fairnessGate?.status === "passed" ? "cleared" : "flagged",
    noveltyGateStatus:
      noveltyGate?.status === "passed" ? "passed" : "blocked",
    omegaMemoryId: postOmega.memoryId,
    latestRunId: ctx.runId,
    failureModeSeeds: question.failureModeSeeds,
    description: question.promptMarkdown.slice(0, 220),
    question,
    gates,
    sandboxReport,
  };

  await upsertKit(updatedKit);

  const runRecord: TraceRunRecord = {
    runId: ctx.runId,
    traceId: ctx.traceId,
    kitId,
    kitTitle: updatedKit.title,
    kind: "generation",
    status: allGatesPassed ? "verified" : "blocked",
    createdAt: new Date().toISOString(),
    spans: ctx.spans,
    sandboxReport,
    gates,
    omegaCheck: {
      memoryId: postOmega.memoryId,
      maxSimilarity: postOmega.maxSimilarity,
      closestMatchTitle: postOmega.closestMatchTitle,
      priorCountChecked: postOmega.priorCountChecked,
      isNovel: postOmega.isNovel,
    },
    forwardedToFutureAGI: forwarded,
  };

  await saveRun(runRecord);

  return NextResponse.json({
    ok: true,
    kit: updatedKit,
    run: runRecord,
    allGatesPassed,
  });
}

import crypto from "node:crypto";
import { z } from "zod";
import { callAzureOpenAIJson, getAzureConfigStatus } from "./azure-openai";
import { evaluateKitGates } from "./gates";
import { runHybridRagSearch } from "./hybrid-rag";
import { checkOmegaNovelty, persistOmegaMemory } from "./omega-memory";
import { runCodeInSandbox } from "./sandbox";
import {
  getRunById,
  OMEGA_STEPS,
  saveRun,
  upsertKit,
  type GeneratedQuestion,
  type OmegaStepName,
  type StoredKit,
  type TraceRunRecord,
  type TraceSpanRecord,
} from "./store";
import { forwardTraceToFutureAGI } from "./trace-ai";
import type { KitCategory } from "./types";

const PII_STRIP_REGEX =
  /\b(age|years old|male|female|gender|ivy league|gpa|race|ethnicity|religion|marital status|photo|headshot)\b[^.,;\n]*/gi;

function sha256State(data: unknown): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex")
    .slice(0, 16);
}

function makeSpan(
  traceId: string,
  name: string,
  component: string,
  status: "ok" | "error" | "blocked",
  durationMs: number,
  attributes: Record<string, string | number | boolean | null>,
  error?: string
): TraceSpanRecord {
  const now = Date.now();
  return {
    spanId: crypto.randomBytes(8).toString("hex"),
    traceId,
    name,
    component,
    status,
    startTimeMs: now - durationMs,
    endTimeMs: now,
    durationMs: Math.max(1, durationMs),
    attributes,
    error,
  };
}

const ProblemStepSchema = z.object({
  title: z.string().min(3),
  promptMarkdown: z.string().min(20),
  constraints: z.array(z.string()).min(1),
  failureModeSeeds: z.array(z.string()),
});

const ArtifactsStepSchema = z.object({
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

export interface StartRunInput {
  title: string;
  role: string;
  category: KitCategory;
  jobDescription?: string;
  failureModeSeeds?: string[];
  /** Optional: pause immediately after this step index (1..4) for deterministic live demos */
  pauseAfterStep?: number;
}

export async function createCheckpointedRun(
  input: StartRunInput
): Promise<TraceRunRecord> {
  const runId = `run-${crypto.randomBytes(4).toString("hex")}`;
  const traceId = crypto.randomBytes(16).toString("hex");
  const kitId = `kit-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const run: TraceRunRecord = {
    runId,
    traceId,
    kitId,
    kitTitle: input.title,
    kind: "generation",
    status: "blocked",
    pipelineStatus: "running",
    lastCompletedStep: 0,
    stateHash: sha256State({}),
    stopRequested: false,
    resumedFromStep: null,
    skippedSteps: [],
    checkpointData: {},
    inputPayload: {
      title: input.title,
      role: input.role,
      category: input.category,
      jobDescription: input.jobDescription,
      failureModeSeeds: input.failureModeSeeds,
    },
    createdAt: now,
    updatedAt: now,
    spans: [],
    forwardedToFutureAGI: false,
  };

  await saveRun(run);
  return run;
}

/**
 * Executes remaining checkpoints of a durable Omega run starting from
 * `lastCompletedStep + 1`. Checks disk `stopRequested` before every single step
 * so `POST /api/runs/:id/stop` gracefully aborts mid-run without losing progress.
 */
export async function executeCheckpointedRun(
  runId: string,
  options?: { isResume?: boolean; pauseAfterStep?: number }
): Promise<TraceRunRecord> {
  let run = await getRunById(runId);
  if (!run || !run.inputPayload) {
    throw new Error(`Run ${runId} not found or missing inputPayload`);
  }

  const startStep = (run.lastCompletedStep ?? 0) + 1;
  const input = run.inputPayload;
  const cp = { ...(run.checkpointData ?? {}) };

  if (options?.isResume) {
    const skipped = OMEGA_STEPS.slice(0, run.lastCompletedStep ?? 0) as unknown as OmegaStepName[];
    run = {
      ...run,
      pipelineStatus: "running",
      stopRequested: false,
      resumedFromStep: run.lastCompletedStep ?? 0,
      skippedSteps: Array.from(new Set([...(run.skippedSteps ?? []), ...skipped])),
      updatedAt: new Date().toISOString(),
      spans: [
        ...run.spans,
        makeSpan(
          run.traceId,
          "checkpoint_resumed",
          "future-agi/omega",
          "ok",
          2,
          {
            run_id: run.runId,
            step_index: startStep,
            skipped_count: skipped.length,
            state_hash: run.stateHash ?? "",
          }
        ),
      ],
    };
    await saveRun(run);
  }

  for (let stepIndex = startStep; stepIndex <= OMEGA_STEPS.length; stepIndex++) {
    // Reload from disk to observe live POST /api/runs/:id/stop calls
    const fresh = await getRunById(runId);
    if (!fresh) throw new Error(`Run ${runId} disappeared`);
    run = fresh;

    if (run.stopRequested) {
      run.pipelineStatus = "paused";
      run.updatedAt = new Date().toISOString();
      run.spans.push(
        makeSpan(
          run.traceId,
          "checkpoint_stopped",
          "future-agi/omega",
          "blocked",
          1,
          {
            run_id: run.runId,
            step_index: stepIndex - 1,
            paused_before_step: OMEGA_STEPS[stepIndex - 1],
            state_hash: run.stateHash ?? "",
          }
        )
      );
      await saveRun(run);
      return run;
    }

    const stepName = OMEGA_STEPS[stepIndex - 1];
    const stepStarted = Date.now();

    try {
      // ── Step 1: parse_role ───────────────────────────────────────────────
      if (stepName === "parse_role") {
        const sanitizedJD = (input.jobDescription ?? "")
          .replace(PII_STRIP_REGEX, "[redacted]")
          .trim();
        const skills = Array.from(
          new Set(
            `${input.title} ${input.role} ${sanitizedJD}`
              .toLowerCase()
              .match(/\b(distributed|consensus|redis|kafka|postgres|api|latency|throughput|scheduler|graph|dp|cache|rag|ml|python|typescript|go|rust|kubernetes|idempotent|retry|queue|search)\b/g) ?? []
          )
        );
        cp.parse_role = {
          role: input.role,
          category: input.category,
          sanitizedJD,
          extractedSkills: skills.length > 0 ? skills : [input.category.toLowerCase()],
          piiStripped: sanitizedJD !== (input.jobDescription ?? "").trim(),
          failureModeSeeds: input.failureModeSeeds ?? [],
        };
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint.1.parse_role",
            "future-agi/omega",
            "ok",
            Date.now() - stepStarted,
            { run_id: run.runId, step_index: 1, skill_count: skills.length }
          )
        );
      }

      // ── Step 2: synthesize_problem ───────────────────────────────────────
      if (stepName === "synthesize_problem") {
        const parsedRole = cp.parse_role as {
          sanitizedJD?: string;
          failureModeSeeds?: string[];
        };
        const rag = await runHybridRagSearch({
          query: `${input.title} ${input.role} ${parsedRole?.sanitizedJD ?? ""}`,
          topK: 4,
        });
        const omegaCheck = await checkOmegaNovelty(
          `${input.title} ${input.role} ${parsedRole?.sanitizedJD ?? ""}`
        );

        const azureCfg = getAzureConfigStatus();
        const llmRes = await callAzureOpenAIJson({
          systemPrompt: [
            "Design ONE novel, un-memorizable technical interview prompt.",
            "NEVER reference age, gender, college pedigree, GPA, or photo scoring.",
            'Return strict JSON: { "title": string, "promptMarkdown": string, "constraints": string[], "failureModeSeeds": string[] }',
          ].join("\n\n"),
          userPrompt: [
            `Role: ${input.role} | Track: ${input.category} | Title: ${input.title}`,
            parsedRole?.sanitizedJD ? `JD:\n${parsedRole.sanitizedJD}` : "",
            parsedRole?.failureModeSeeds?.length
              ? `Seeds: ${parsedRole.failureModeSeeds.join("; ")}`
              : "",
            rag.hits.length
              ? `Hybrid RAG Context (avoid repeating):\n${rag.hits
                  .map((h) => `- ${h.doc.title} (RRF=${h.rrfScore})`)
                  .join("\n")}`
              : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
          schema: ProblemStepSchema,
          temperature: 0.35,
        });

        if (!llmRes.ok || !llmRes.data) {
          throw new Error(
            llmRes.error || `Azure OpenAI failed (${azureCfg.configured ? "API error" : "missing keys"})`
          );
        }

        cp.synthesize_problem = {
          ...llmRes.data,
          ragHits: rag.hits.length,
          omegaPreSimilarity: omegaCheck.maxSimilarity,
        };
        run.omegaCheck = {
          memoryId: omegaCheck.memoryId,
          maxSimilarity: omegaCheck.maxSimilarity,
          closestMatchTitle: omegaCheck.closestMatchTitle,
          priorCountChecked: omegaCheck.priorCountChecked,
          isNovel: omegaCheck.isNovel,
        };
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint.2.synthesize_problem",
            "Azure OpenAI + Hybrid RAG",
            "ok",
            Date.now() - stepStarted,
            {
              run_id: run.runId,
              step_index: 2,
              rag_hits: rag.hits.length,
              tokens: llmRes.usage?.totalTokens ?? null,
            }
          )
        );
      }

      // ── Step 3: build_artifacts ──────────────────────────────────────────
      if (stepName === "build_artifacts") {
        const problem = cp.synthesize_problem as z.infer<typeof ProblemStepSchema>;
        const llmRes = await callAzureOpenAIJson({
          systemPrompt: [
            "Given the interview prompt below, produce executable JavaScript reference solution, edge-case tests, and evidence-linked rubric.",
            "Plain JavaScript ONLY (NO TypeScript types, NO export, NO require/import).",
            'Return strict JSON: { "functionName": string, "starterCode": string, "referenceSolution": string, "testCases": [{ "name": string, "input": any[], "expected": any, "isEdgeCase": boolean }], "rubric": [{ "criterion": string, "weight": number, "evidenceSource": string }] }',
          ].join("\n\n"),
          userPrompt: `Title: ${problem.title}\n\nPrompt:\n${problem.promptMarkdown}\n\nConstraints:\n${problem.constraints.join("\n")}`,
          schema: ArtifactsStepSchema,
          temperature: 0.2,
        });

        if (!llmRes.ok || !llmRes.data) {
          throw new Error(llmRes.error || "Failed building reference artifacts");
        }

        cp.build_artifacts = llmRes.data;
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint.3.build_artifacts",
            "Azure OpenAI",
            "ok",
            Date.now() - stepStarted,
            {
              run_id: run.runId,
              step_index: 3,
              test_count: llmRes.data.testCases.length,
              rubric_count: llmRes.data.rubric.length,
            }
          )
        );
      }

      // ── Step 4: verify_solvability ───────────────────────────────────────
      if (stepName === "verify_solvability") {
        const problem = cp.synthesize_problem as z.infer<typeof ProblemStepSchema>;
        const artifacts = cp.build_artifacts as z.infer<typeof ArtifactsStepSchema>;

        const question: GeneratedQuestion = {
          id: `q-${Date.now().toString(36)}`,
          title: problem.title,
          category: input.category,
          role: input.role,
          promptMarkdown: problem.promptMarkdown,
          constraints: problem.constraints,
          failureModeSeeds: problem.failureModeSeeds,
          functionName: artifacts.functionName,
          starterCode: artifacts.starterCode,
          referenceSolution: artifacts.referenceSolution,
          testCases: artifacts.testCases,
          rubric: artifacts.rubric,
          source: "azure_openai",
          createdAt: new Date().toISOString(),
        };

        const sandboxReport = runCodeInSandbox({
          code: question.referenceSolution,
          functionName: question.functionName,
          testCases: question.testCases,
        });

        const postOmega = await checkOmegaNovelty(
          `${question.title}\n${question.promptMarkdown}`
        );

        const gates = evaluateKitGates({
          question,
          omegaCheck: postOmega,
          sandboxReport,
        });

        const allPassed = gates.every((g) => g.status === "passed");
        cp.verify_solvability = {
          question,
          sandboxReport,
          gates,
          allPassed,
          omegaMemoryId: postOmega.memoryId,
          shingles: postOmega.shingles,
          isNovel: postOmega.isNovel,
        };
        run.sandboxReport = sandboxReport;
        run.gates = gates;
        run.status = allPassed ? "verified" : "blocked";
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint.4.verify_solvability",
            "Sandbox + agent-learning-kit",
            allPassed ? "ok" : "blocked",
            Date.now() - stepStarted,
            {
              run_id: run.runId,
              step_index: 4,
              passed_tests: sandboxReport.passedCount,
              total_tests: sandboxReport.totalCount,
              all_gates_passed: allPassed,
            }
          )
        );
      }

      // ── Step 5: publish_kit ──────────────────────────────────────────────
      if (stepName === "publish_kit") {
        const verified = cp.verify_solvability as {
          question: GeneratedQuestion;
          sandboxReport: NonNullable<TraceRunRecord["sandboxReport"]>;
          gates: NonNullable<TraceRunRecord["gates"]>;
          allPassed: boolean;
          omegaMemoryId: string;
          shingles: string[];
          isNovel: boolean;
        };

        if (verified.isNovel) {
          await persistOmegaMemory({
            memoryId: verified.omegaMemoryId,
            kitId: run.kitId,
            title: verified.question.title,
            role: input.role,
            category: input.category,
            promptText: verified.question.promptMarkdown,
            shingles: verified.shingles,
          });
        }

        const kit: StoredKit = {
          id: run.kitId,
          title: verified.question.title,
          role: input.role,
          category: input.category,
          section: "last_updates",
          updatedLabel: verified.allPassed ? "Verified" : "Blocked by gate",
          owner: "Hiring Pipeline",
          questionCount: 1,
          verificationStatus: verified.allPassed ? "verified" : "blocked",
          fairnessStatus:
            verified.gates.find((g) => g.gate === "fairness_pii")?.status ===
            "passed"
              ? "cleared"
              : "flagged",
          noveltyGateStatus:
            verified.gates.find((g) => g.gate === "novelty")?.status === "passed"
              ? "passed"
              : "blocked",
          omegaMemoryId: verified.omegaMemoryId,
          latestRunId: run.runId,
          failureModeSeeds: verified.question.failureModeSeeds,
          description: verified.question.promptMarkdown.slice(0, 220),
          question: verified.question,
          gates: verified.gates,
          sandboxReport: verified.sandboxReport,
          createdAt: new Date().toISOString(),
        };
        await upsertKit(kit);

        cp.publish_kit = { kitId: kit.id, invitePath: `/room/${kit.id}/prep` };
        run.kitTitle = kit.title;
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint.5.publish_kit",
            "Omega Publisher",
            "ok",
            Date.now() - stepStarted,
            { run_id: run.runId, step_index: 5, kit_id: kit.id }
          )
        );
      }

      // Persist checkpoint state atomically after EVERY single step
      run.checkpointData = cp;
      run.lastCompletedStep = stepIndex;
      run.stateHash = sha256State(cp);
      run.updatedAt = new Date().toISOString();
      if (stepIndex === OMEGA_STEPS.length) {
        run.pipelineStatus = "completed";
        run.forwardedToFutureAGI = await forwardTraceToFutureAGI(
          run.traceId,
          run.spans
        );
      }
      await saveRun(run);

      // Optional deterministic mid-run pause for live Track 01 demos
      if (options?.pauseAfterStep && stepIndex === options.pauseAfterStep) {
        run.pipelineStatus = "paused";
        run.stopRequested = true;
        run.spans.push(
          makeSpan(
            run.traceId,
            "checkpoint_stopped",
            "future-agi/omega",
            "blocked",
            1,
            {
              run_id: run.runId,
              step_index: stepIndex,
              reason: "demo_pause_after_step",
              state_hash: run.stateHash,
            }
          )
        );
        await saveRun(run);
        return run;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      run.pipelineStatus = "failed";
      run.status = "error";
      run.checkpointData = cp;
      run.stateHash = sha256State(cp);
      run.updatedAt = new Date().toISOString();
      run.spans.push(
        makeSpan(
          run.traceId,
          `checkpoint.${stepIndex}.${stepName}`,
          "future-agi/omega",
          "error",
          Date.now() - stepStarted,
          { run_id: run.runId, step_index: stepIndex },
          msg
        )
      );
      await saveRun(run);
      return run;
    }
  }

  return run;
}

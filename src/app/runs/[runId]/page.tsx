"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Loader2,
  Pause,
  Play,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { VellumMark } from "@/components/monochrome-glyphs";
import { BLUR_FADE_TRANSITION, BlurFade } from "@/components/motion-primitives";
import { OMEGA_STEPS } from "@/lib/types";
import type {
  GeneratedQuestion,
  OmegaMemoryEntry,
  StoredKit,
  TraceRunRecord,
} from "@/lib/store";
import { cn } from "@/lib/utils";

export default function RunReportPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = use(params);
  const [run, setRun] = useState<TraceRunRecord | null>(null);
  const [kit, setKit] = useState<StoredKit | null>(null);
  const [allRuns, setAllRuns] = useState<TraceRunRecord[]>([]);
  const [omegaMemory, setOmegaMemory] = useState<OmegaMemoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showTechDetails, setShowTechDetails] = useState(false);

  const loadRuns = async () => {
    try {
      const listRes = await fetch("/api/runs");
      if (listRes.ok) {
        const listData = await listRes.json();
        const runs = (listData.runs ?? []) as TraceRunRecord[];
        const kits = (listData.kits ?? []) as StoredKit[];
        setAllRuns(runs);
        setOmegaMemory((listData.omegaMemory ?? []) as OmegaMemoryEntry[]);
        const selectedRun =
          runId === "latest" || runId === "shell-preview"
            ? (runs[0] ?? null)
            : (runs.find((r) => r.runId === runId) ?? null);
        setRun(selectedRun);
        const matchedKit = selectedRun
          ? (kits.find((k) => k.id === selectedRun.kitId) ?? null)
          : null;
        setKit(matchedKit);
      }
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    void loadRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  const handleStop = async () => {
    if (!run) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${run.runId}/stop`, { method: "POST" });
      if (res.ok) {
        await loadRuns();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async () => {
    if (!run) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${run.runId}/resume`, { method: "POST" });
      if (res.ok) {
        await loadRuns();
      }
    } finally {
      setBusy(false);
    }
  };

  const maxDuration = run
    ? Math.max(...run.spans.map((s) => s.durationMs), 1)
    : 1;

  const hasResumed =
    run &&
    (run.spans.some((s) => s.name === "checkpoint_resumed") ||
      (run.skippedSteps?.length ?? 0) > 0);

  const generatedQuestion: GeneratedQuestion | null =
    kit?.question ??
    ((run?.checkpointData?.question as GeneratedQuestion | undefined) ?? null);

  const rubricItems = generatedQuestion?.rubric ?? [];

  const isPaused = run?.pipelineStatus === "paused" || run?.pipelineStatus === "failed";
  const isCompleted = run?.pipelineStatus === "completed";

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      {/* Clean Monochrome Header */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-6 backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span className="h-4 w-px bg-[#E5E7EB]" />
          <div className="flex items-center gap-2">
            <VellumMark className="h-4 w-4 text-[#111827]" />
            <span className="font-display text-sm font-semibold text-[#111827]">
              Generated Question
            </span>
          </div>
        </div>

        {run && (
          <div className="flex items-center gap-2">
            {!isCompleted && (
              <button
                type="button"
                disabled={busy || run.pipelineStatus === "paused"}
                onClick={() => void handleStop()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>
            )}
            {isPaused && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResume()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>Finish Generating</span>
              </button>
            )}
            {kit && (
              <Link
                href={`/room/${kit.id}/prep`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 text-xs font-medium text-white hover:bg-[#27272A]"
              >
                <span>Preview Room</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-4xl px-6 py-10">
        {!loaded ? (
          <div className="flex items-center justify-center py-24 text-sm text-[#6B7280]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            <span>Loading question...</span>
          </div>
        ) : !run ? (
          <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-6 py-16 text-center">
            <h1 className="font-display text-xl font-semibold text-[#111827]">
              No generated question found yet
            </h1>
            <p className="mt-1.5 text-sm text-[#6B7280]">
              Pick signals on Signal Radar or create a new kit from your dashboard.
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <Link
                href="/signals"
                className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#27272A]"
              >
                Open Signal Radar
              </Link>
              <Link
                href="/dashboard"
                className="rounded-lg border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Title & Clean Metadata */}
            <BlurFade>
              <div className="border-b border-[#E5E7EB] pb-6">
                <div className="flex flex-wrap items-center gap-2">
                  {kit?.category && (
                    <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[11px] font-medium text-white">
                      {kit.category}
                    </span>
                  )}
                  {kit?.role && (
                    <span className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-[#374151]">
                      {kit.role}
                    </span>
                  )}
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                      isCompleted
                        ? "bg-[#ECFDF5] text-[#047857]"
                        : "bg-[#F3F4F6] text-[#4B5563]"
                    )}
                  >
                    {isCompleted ? "Ready for candidates" : run.pipelineStatus ?? run.status}
                  </span>
                </div>

                <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight text-[#111827]">
                  {generatedQuestion?.title || kit?.title || run.kitTitle}
                </h1>
              </div>
            </BlurFade>

            {/* The Actual Interview Question (Recruiter-Friendly!) */}
            <BlurFade delay={0.04}>
              <section className="rounded-2xl border border-[#E5E7EB] bg-white p-7 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Interview Question
                </p>

                {generatedQuestion ? (
                  <div className="mt-4 space-y-6">
                    <p className="whitespace-pre-wrap text-[15.5px] leading-relaxed text-[#1F2937]">
                      {generatedQuestion.promptMarkdown}
                    </p>

                    {generatedQuestion.constraints &&
                      generatedQuestion.constraints.length > 0 && (
                        <div className="border-t border-[#F3F4F6] pt-5">
                          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Key Requirements &amp; Constraints
                          </h2>
                          <ul className="mt-2.5 space-y-1.5 text-sm text-[#374151]">
                            {generatedQuestion.constraints.map((c, i) => (
                              <li key={i} className="flex items-start gap-2.5">
                                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#111827]" />
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {generatedQuestion.failureModeSeeds &&
                      generatedQuestion.failureModeSeeds.length > 0 && (
                        <div className="border-t border-[#F3F4F6] pt-5">
                          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Real-World Scenarios Combined
                          </h2>
                          <ul className="mt-2.5 space-y-1.5 text-sm text-[#374151]">
                            {generatedQuestion.failureModeSeeds.map((seed, i) => (
                              <li key={i} className="flex items-start gap-2.5">
                                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6B7280]" />
                                <span>{seed}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[#6B7280]">
                    {isPaused
                      ? "This question is paused halfway. Click Finish Generating above to complete it."
                      : "This question is still being synthesized."}
                  </p>
                )}
              </section>
            </BlurFade>

            {/* What Recruiters Should Look For (Plain-English Rubric) */}
            {rubricItems.length > 0 && (
              <BlurFade delay={0.07}>
                <section className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-6">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    What a Great Answer Covers
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {rubricItems.map((item, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#111827]">
                            {item.criterion}
                          </h3>
                          {typeof item.weight === "number" && (
                            <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#4B5563]">
                              {Math.round(item.weight)}%
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
                          {item.evidenceSource}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </BlurFade>
            )}

            {/* Switch to another recent question */}
            {allRuns.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className="text-xs font-medium text-[#6B7280]">
                  Other generated questions:
                </span>
                {allRuns.slice(0, 6).map((r) => (
                  <Link
                    key={r.runId}
                    href={`/runs/${r.runId}`}
                    className={cn(
                      "max-w-[220px] truncate rounded-full border px-3 py-1 text-xs transition-colors",
                      run.runId === r.runId
                        ? "border-[#111827] bg-[#111827] text-white"
                        : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#9CA3AF]"
                    )}
                  >
                    {r.kitTitle}
                  </Link>
                ))}
              </div>
            )}

            {/* Collapsed-by-default Technical Trace Details (for engineers / judges) */}
            <div className="border-t border-[#E5E7EB] pt-5">
              <button
                type="button"
                onClick={() => setShowTechDetails((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#6B7280] transition-colors hover:text-[#111827]"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>
                  {showTechDetails
                    ? "Hide technical trace details"
                    : "Show technical trace details (Future AGI & checkpoints)"}
                </span>
                {showTechDetails ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <AnimatePresence>
                {showTechDetails && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-5 space-y-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-5">
                      {/* Checkpoints */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-[#111827]">
                            Checkpoints · Trace ID{" "}
                            <code className="font-mono font-normal text-[#6B7280]">
                              {run.traceId}
                            </code>
                          </h3>
                          {hasResumed && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-medium text-[#047857]">
                              <CheckCircle2 className="h-3 w-3" />
                              Resumed ({run.skippedSteps?.length ?? 0} skipped)
                            </span>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                          {OMEGA_STEPS.map((step, i) => {
                            const idx = i + 1;
                            const done = (run.lastCompletedStep ?? 0) >= idx;
                            return (
                              <div
                                key={step}
                                className={cn(
                                  "rounded-lg border px-2.5 py-2 text-[11px]",
                                  done
                                    ? "border-[#111827] bg-white text-[#111827]"
                                    : "border-[#E5E7EB] bg-white/60 text-[#9CA3AF]"
                                )}
                              >
                                <p className="font-mono text-[10px] text-[#6B7280]">
                                  {idx}/5 · {done ? "done" : "wait"}
                                </p>
                                <p className="mt-0.5 truncate font-medium">{step}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Spans */}
                      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                        {run.spans.map((span, idx) => {
                          const pct = Math.max(
                            8,
                            Math.round((span.durationMs / maxDuration) * 100)
                          );
                          return (
                            <div
                              key={span.spanId}
                              className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F4F6] px-4 py-2.5 text-xs last:border-b-0"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-medium text-[#111827]">
                                  {idx + 1}. {span.name}
                                </span>
                                <span className="ml-2 text-[#6B7280]">
                                  {span.component}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E5E7EB]">
                                  <div
                                    className="h-full rounded-full bg-[#111827]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[11px] text-[#4B5563]">
                                  {span.durationMs}ms · {span.status}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Memory + Checks */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-[#111827]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Automated Verification</span>
                          </div>
                          <p className="mt-1.5 text-[#6B7280]">
                            {run.sandboxReport
                              ? `Checked ${run.sandboxReport.totalCount} test cases (${run.sandboxReport.passedCount} passed).`
                              : "No automated test report attached."}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-[#111827]">
                            <Database className="h-3.5 w-3.5" />
                            <span>Novelty Check</span>
                          </div>
                          <p className="mt-1.5 text-[#6B7280]">
                            {run.omegaCheck
                              ? `Similarity ${run.omegaCheck.maxSimilarity} across ${run.omegaCheck.priorCountChecked} prior prompt(s).`
                              : `${omegaMemory.length} unique prompt(s) stored in memory.`}
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Loader2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { motion } from "motion/react";
import { VellumMark } from "@/components/monochrome-glyphs";
import { BLUR_FADE_TRANSITION, BlurFade } from "@/components/motion-primitives";
import { OMEGA_STEPS } from "@/lib/types";
import type { OmegaMemoryEntry, TraceRunRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function RunReportPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = use(params);
  const [run, setRun] = useState<TraceRunRecord | null>(null);
  const [allRuns, setAllRuns] = useState<TraceRunRecord[]>([]);
  const [omegaMemory, setOmegaMemory] = useState<OmegaMemoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const [ragQuery, setRagQuery] = useState("network partition idempotent retry");
  const [ragHits, setRagHits] = useState<
    Array<{
      doc: { id: string; title: string; source: string; category: string; text: string };
      bm25Score: number;
      vectorScore: number;
      rrfScore: number;
      matchedTerms: string[];
    }>
  >([]);
  const [ragMeta, setRagMeta] = useState<{ corpusSize: number; latencyMs: number } | null>(null);
  const [ragLoading, setRagLoading] = useState(false);

  const loadRuns = async () => {
    try {
      const listRes = await fetch("/api/runs");
      if (listRes.ok) {
        const listData = await listRes.json();
        const runs = (listData.runs ?? []) as TraceRunRecord[];
        setAllRuns(runs);
        setOmegaMemory((listData.omegaMemory ?? []) as OmegaMemoryEntry[]);
        if (runId === "latest" || runId === "shell-preview") {
          setRun(runs[0] ?? null);
        } else {
          setRun(runs.find((r) => r.runId === runId) ?? null);
        }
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
        const data = await res.json();
        setRun(data.run);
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
        const data = await res.json();
        setRun(data.run);
        await loadRuns();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRagSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ragQuery.trim()) return;
    setRagLoading(true);
    try {
      const res = await fetch("/api/rag/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: ragQuery.trim(), topK: 4 }),
      });
      if (res.ok) {
        const data = await res.json();
        setRagHits(data.hits ?? []);
        setRagMeta({ corpusSize: data.corpusSize ?? 0, latencyMs: data.latencyMs ?? 0 });
      }
    } finally {
      setRagLoading(false);
    }
  };

  const maxDuration = run
    ? Math.max(...run.spans.map((s) => s.durationMs), 1)
    : 1;

  const hasResumed =
    run &&
    (run.spans.some((s) => s.name === "checkpoint_resumed") ||
      (run.skippedSteps?.length ?? 0) > 0);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-6 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] hover:text-[#111827]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Kits</span>
          </Link>
          <span className="h-4 w-px bg-[#E5E7EB]" />
          <div className="flex items-center gap-2">
            <VellumMark className="h-4 w-4 text-[#6D28D9]" />
            <span className="font-mono text-xs text-[#6B7280]">
              /runs/{run?.runId ?? runId}
            </span>
          </div>
        </div>
        {run && (
          <div className="flex items-center gap-2">
            {run.pipelineStatus !== "completed" && (
              <button
                type="button"
                disabled={busy || run.pipelineStatus === "paused"}
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Stop Mid-Run</span>
              </button>
            )}
            {(run.pipelineStatus === "paused" ||
              run.pipelineStatus === "failed") && (
              <button
                type="button"
                disabled={busy}
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>Resume from Checkpoint</span>
              </button>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-10">
        <BlurFade>
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-6">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-[#6D28D9]">
                Future AGI Observability & Track 01 Checkpoints
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#111827]">
                Traces & Rubric Report
              </h1>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                {run
                  ? `${run.kitTitle} · Trace ID ${run.traceId}`
                  : loaded
                    ? "No traceAI runs recorded yet. Start a checkpointed run from the dashboard."
                    : "Loading traceAI store..."}
              </p>
            </div>
            {run && (
              <div className="flex flex-wrap items-center gap-2">
                {hasResumed && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-medium text-[#047857]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      Resumed Seamlessly ({run.skippedSteps?.length ?? 0} skipped)
                    </span>
                  </span>
                )}
                <span className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 font-mono text-xs text-[#111827]">
                  {run.pipelineStatus ?? run.status}
                </span>
              </div>
            )}
          </div>
        </BlurFade>

        {/* Recent runs switcher */}
        {allRuns.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {allRuns.slice(0, 8).map((r) => (
              <Link
                key={r.runId}
                href={`/runs/${r.runId}`}
                className={cn(
                  "rounded-full border px-3 py-1 font-mono text-xs transition-colors",
                  run?.runId === r.runId
                    ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                    : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#C4B5FD]"
                )}
              >
                {r.runId} · {r.pipelineStatus ?? r.status}
              </Link>
            ))}
          </div>
        )}

        {/* 5-Step Durable Omega Checkpoints */}
        {run && (
          <BlurFade delay={0.04} className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#111827]">
                Omega Durable Checkpoints
              </h2>
              <span className="font-mono text-xs text-[#6B7280]">
                state_hash: {run.stateHash ?? "—"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-5">
              {OMEGA_STEPS.map((step, i) => {
                const idx = i + 1;
                const done = (run.lastCompletedStep ?? 0) >= idx;
                const skipped = run.skippedSteps?.includes(step);
                return (
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, filter: "blur(6px)" }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    transition={{ ...BLUR_FADE_TRANSITION, delay: i * 0.04 }}
                    className={cn(
                      "rounded-xl border p-3.5",
                      done
                        ? skipped
                          ? "border-[#A7F3D0] bg-[#ECFDF5]"
                          : "border-[#C4B5FD] bg-[#F5F3FF]"
                        : "border-[#E5E7EB] bg-[#F9FAFB]"
                    )}
                  >
                    <p className="font-mono text-[10px] font-medium text-[#6B7280]">
                      STEP {idx} · {skipped ? "SKIPPED" : done ? "DONE" : "PENDING"}
                    </p>
                    <p className="mt-1 truncate text-xs font-semibold text-[#111827]">
                      {step}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </BlurFade>
        )}

        {/* Trace Waterfall */}
        <BlurFade delay={0.07} className="mt-9">
          <div className="flex items-center gap-2 text-[#111827]">
            <Terminal className="h-4 w-4 text-[#6D28D9]" />
            <h2 className="font-display text-lg font-semibold">
              traceAI Pipeline Waterfall
            </h2>
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
            {run && run.spans.length > 0 ? (
              <div className="divide-y divide-[#F3F4F6]">
                {run.spans.map((span, idx) => {
                  const pct = Math.max(
                    8,
                    Math.round((span.durationMs / maxDuration) * 100)
                  );
                  const isResume = span.name === "checkpoint_resumed";
                  const isStop = span.name === "checkpoint_stopped";
                  return (
                    <div
                      key={span.spanId}
                      className={cn(
                        "grid grid-cols-1 items-center gap-2 px-5 py-3.5 text-sm sm:grid-cols-12",
                        isResume && "bg-[#ECFDF5]/60",
                        isStop && "bg-[#FEF3C7]/40"
                      )}
                    >
                      <div className="sm:col-span-5">
                        <p className="font-mono text-xs font-medium text-[#111827]">
                          {idx + 1}. {span.name}
                        </p>
                        <p className="font-mono text-[11px] text-[#6B7280]">
                          span:{span.spanId}
                          {span.error ? ` · ${span.error}` : ""}
                        </p>
                      </div>
                      <div className="sm:col-span-3 font-mono text-xs text-[#4B5563]">
                        {span.component}
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:col-span-4 sm:justify-end">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#E5E7EB]">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              isResume ? "bg-[#059669]" : isStop ? "bg-[#D97706]" : "bg-[#6D28D9]"
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="min-w-[84px] text-right font-mono text-xs text-[#374151]">
                          {span.durationMs}ms · {span.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-6 py-10 text-center text-sm text-[#6B7280]">
                No spans captured yet. Start a checkpointed Omega run from the
                dashboard.
              </div>
            )}
          </div>
        </BlurFade>

        {/* Test Cases & Omega Memory */}
        <BlurFade
          delay={0.1}
          className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <section className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-5">
            <div className="flex items-center gap-2 text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-sm font-semibold">
                Sandbox Test-Case Verification
              </h2>
            </div>
            {run?.sandboxReport ? (
              <div className="mt-3 space-y-1.5 font-mono text-xs">
                <p className="font-medium text-[#111827]">
                  Passed {run.sandboxReport.passedCount}/
                  {run.sandboxReport.totalCount}
                </p>
                {run.sandboxReport.results.map((tc) => (
                  <div
                    key={tc.name}
                    className="flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 text-[11px]"
                  >
                    <span className="truncate pr-2 text-[#374151]">
                      {tc.name}
                    </span>
                    <span className={tc.passed ? "text-[#059669]" : "text-[#DC2626]"}>
                      {tc.passed ? "PASS" : "FAIL"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#6B7280]">
                No sandbox output recorded for this run yet.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-5">
            <div className="flex items-center gap-2 text-[#111827]">
              <Database className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-sm font-semibold">Omega Memory Novelty</h2>
            </div>
            <p className="mt-2 text-sm text-[#4B5563]">
              {run?.omegaCheck
                ? `Memory ID ${run.omegaCheck.memoryId} · Max similarity ${run.omegaCheck.maxSimilarity} across ${run.omegaCheck.priorCountChecked} stored prompt(s).`
                : `${omegaMemory.length} unique prompt(s) stored in local Omega Memory.`}
            </p>
          </section>
        </BlurFade>

        {/* Interactive Hybrid RAG Explorer */}
        <BlurFade delay={0.12} className="mt-8">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[#6D28D9]" />
                <h2 className="font-display text-lg font-semibold text-[#111827]">
                  Hybrid RAG Retrieval (BM25 + Vector Cosine + RRF)
                </h2>
              </div>
              {ragMeta && (
                <span className="font-mono text-xs text-[#6B7280]">
                  {ragMeta.corpusSize} docs · {ragMeta.latencyMs}ms
                </span>
              )}
            </div>
            <form
              onSubmit={handleRagSearch}
              className="mt-4 flex flex-wrap gap-2.5"
            >
              <input
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                placeholder="Query failure modes, kits, or rubric docs..."
                className="min-w-[240px] flex-1 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={ragLoading}
                className="rounded-xl bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
              >
                {ragLoading ? "Searching..." : "Run Hybrid Search"}
              </button>
            </form>
            {ragHits.length > 0 && (
              <div className="mt-4 space-y-2.5">
                {ragHits.map((hit) => (
                  <div
                    key={hit.doc.id}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#111827]">
                        {hit.doc.title}{" "}
                        <span className="ml-1 font-mono text-xs font-normal text-[#6D28D9]">
                          [{hit.doc.source}]
                        </span>
                      </span>
                      <span className="font-mono text-xs text-[#4B5563]">
                        RRF {hit.rrfScore} · BM25 {hit.bm25Score} · Vec{" "}
                        {hit.vectorScore}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-[#6B7280]">
                      {hit.doc.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </BlurFade>

        {/* Evidence-Linked Rubric */}
        <BlurFade delay={0.14} className="mt-8">
          <h2 className="font-display text-lg font-semibold text-[#111827]">
            Evidence-Linked Rubric
          </h2>
          <div className="mt-3 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] font-mono text-xs uppercase text-[#6B7280]">
                <tr>
                  <th className="px-5 py-3 font-medium">Criterion</th>
                  <th className="px-5 py-3 font-medium">Weight</th>
                  <th className="px-5 py-3 font-medium">Evidence Link</th>
                  <th className="px-5 py-3 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {run?.rubricEvaluation ? (
                  run.rubricEvaluation.criteria.map((row) => (
                    <tr key={row.criterion}>
                      <td className="px-5 py-3.5 font-medium text-[#111827]">
                        {row.criterion}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-[#6B7280]">
                        {row.weight}%
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#374151]">
                        &ldquo;{row.evidenceQuote}&rdquo;
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#111827]">
                        {row.score !== null ? `${row.score}/4` : "—"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-8 text-center text-sm text-[#6B7280]"
                    >
                      No rubric evaluation recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </BlurFade>
      </main>
    </div>
  );
}

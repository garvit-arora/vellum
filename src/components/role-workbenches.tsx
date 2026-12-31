"use client";

import { useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  Check,
  Database,
  GitPullRequest,
  Layers,
  Loader2,
  Send,
  ShieldAlert,
  Webhook,
  X,
} from "lucide-react";
import type { WorkbenchKind } from "@/app/api/workbenches/generate/route";
import { cn } from "@/lib/utils";

const META: Record<
  WorkbenchKind,
  { label: string; icon: typeof Database; hint: string }
> = {
  sql: { label: "SQL Lab", icon: Database, hint: "Write & test a query" },
  pr_diff: {
    label: "PR Diff Review",
    icon: GitPullRequest,
    hint: "Flag bugs line by line",
  },
  incident: {
    label: "Incident Console",
    icon: ShieldAlert,
    hint: "Logs & latency triage",
  },
  prompt_eval: {
    label: "Prompt & Eval Arena",
    icon: Activity,
    hint: "Tighten prompt & grounding",
  },
  api_inspector: {
    label: "API Inspector",
    icon: Webhook,
    hint: "Audit payload & retries",
  },
  product_case: {
    label: "Case Canvas",
    icon: Layers,
    hint: "Structure trade-offs",
  },
};

export const WORKBENCH_LIST: Array<{
  kind: WorkbenchKind;
  label: string;
  icon: typeof Database;
}> = (Object.keys(META) as WorkbenchKind[]).map((kind) => ({
  kind,
  label: META[kind].label,
  icon: META[kind].icon,
}));

export function RoleWorkbenchDrawer({
  kind,
  data,
  loading,
  onClose,
  onSubmitToAi,
}: {
  kind: WorkbenchKind;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  loading: boolean;
  onClose: () => void;
  onSubmitToAi: (summary: string) => void;
}) {
  const meta = META[kind];
  const Icon = meta.icon;

  // SQL state
  const [sql, setSql] = useState("");
  // PR Diff state
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [prNote, setPrNote] = useState("");
  // Incident state
  const [sevFilter, setSevFilter] = useState<"ALL" | "ERROR" | "WARN" | "INFO">("ALL");
  const [rootCause, setRootCause] = useState("");
  // Prompt Eval state
  const [promptDraft, setPromptDraft] = useState("");
  const [caseStatus, setCaseStatus] = useState<Record<number, "pass" | "fail">>({});
  // API Inspector state
  const [payloadText, setPayloadText] = useState("");
  const [apiNotes, setApiNotes] = useState("");
  // Product Case state
  const [goalText, setGoalText] = useState("");
  const [tradeoffText, setTradeoffText] = useState("");
  const [rolloutText, setRolloutText] = useState("");

  const activeSql = sql || data?.starterSql || "";
  const activePrompt = promptDraft || data?.starterPrompt || "";
  const activePayload = payloadText || data?.payloadJson || "";

  let validJson = true;
  if (kind === "api_inspector" && activePayload) {
    try {
      JSON.parse(activePayload);
    } catch {
      validJson = false;
    }
  }

  const submitCurrent = () => {
    if (kind === "sql") {
      onSubmitToAi(
        `I wrote this SQL query for "${data?.title ?? "SQL task"}":\n${activeSql}\nPlease evaluate correctness and edge cases.`
      );
    } else if (kind === "pr_diff") {
      const lines = Object.keys(flagged).filter((k) => flagged[Number(k)]);
      onSubmitToAi(
        `PR review for ${data?.filename ?? "diff"}: I flagged lines [${lines.join(", ") || "none"}]. Notes: ${prNote || "No extra notes."}`
      );
    } else if (kind === "incident") {
      onSubmitToAi(
        `Incident root cause for ${data?.service ?? "service"}: ${rootCause || "Still analyzing."}`
      );
    } else if (kind === "prompt_eval") {
      const passed = Object.values(caseStatus).filter((s) => s === "pass").length;
      onSubmitToAi(
        `Updated system prompt (${passed} evals marked pass):\n${activePrompt}\nPlease critique grounding and edge cases.`
      );
    } else if (kind === "api_inspector") {
      onSubmitToAi(
        `API inspection for ${data?.endpoint ?? "endpoint"} (valid JSON: ${validJson}): ${apiNotes || activePayload.slice(0, 400)}`
      );
    } else {
      onSubmitToAi(
        `Product case response — Metric: ${goalText}. Trade-offs: ${tradeoffText}. Rollout: ${rolloutText}.`
      );
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111827] text-white">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#111827]">
              {meta.label}
            </h3>
            <p className="text-[11px] text-[#6B7280]">{meta.hint}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Animated Content Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {loading || !data ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 text-xs text-[#6B7280]">
            <Loader2 className="h-5 w-5 animate-spin text-[#111827]" />
            <span>Loading {meta.label}...</span>
          </div>
        ) : (
          <motion.div
            key={kind}
            initial={{ opacity: 0, filter: "blur(6px)", y: 8 }}
            animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div>
              <h4 className="font-display text-base font-semibold text-[#111827]">
                {data.title}
              </h4>
              {(data.prompt || data.summary || data.alertSummary || data.task || data.scenario) && (
                <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                  {data.prompt ||
                    data.summary ||
                    data.alertSummary ||
                    data.task ||
                    data.scenario}
                </p>
              )}
            </div>

            {/* 1. SQL LAB */}
            {kind === "sql" && (
              <>
                <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
                  <div className="border-b border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#374151]">
                    Table: {data.tableName}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="bg-[#FAFAFA] text-[#6B7280]">
                        <tr>
                          {(data.columns ?? []).map((col: string) => (
                            <th key={col} className="px-3 py-1.5 font-medium">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6] text-[#1F2937]">
                        {(data.rows ?? []).map((r: string[], i: number) => (
                          <tr key={i}>
                            {r.map((cell, j) => (
                              <td key={j} className="whitespace-nowrap px-3 py-1.5">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <textarea
                  value={activeSql}
                  onChange={(e) => setSql(e.target.value)}
                  rows={5}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#0F172A] p-3.5 font-mono text-xs leading-relaxed text-[#F8FAFC] focus:border-[#111827] focus:outline-none"
                />
              </>
            )}

            {/* 2. PR DIFF REVIEW */}
            {kind === "pr_diff" && (
              <>
                <div className="overflow-hidden rounded-xl border border-[#E5E7EB] font-mono text-[11.5px]">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[11px] text-[#374151]">
                    <span>{data.filename}</span>
                    <span className="text-[#6B7280]">Click any line to flag</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {(data.lines ?? []).map(
                      (line: { num: number; type: string; text: string }) => {
                        const isFlagged = Boolean(flagged[line.num]);
                        return (
                          <button
                            key={line.num}
                            type="button"
                            onClick={() =>
                              setFlagged((p) => ({
                                ...p,
                                [line.num]: !p[line.num],
                              }))
                            }
                            className={cn(
                              "flex w-full items-center gap-3 px-3 py-1.5 text-left transition-colors",
                              line.type === "add" && "bg-[#ECFDF5]/80 text-[#065F46]",
                              line.type === "del" && "bg-[#FEF2F2]/80 text-[#991B1B]",
                              line.type === "ctx" && "bg-white text-[#374151]",
                              isFlagged && "ring-2 ring-inset ring-[#DC2626]"
                            )}
                          >
                            <span className="w-6 shrink-0 text-right text-[#9CA3AF]">
                              {line.num}
                            </span>
                            <span className="w-3 shrink-0 font-bold">
                              {line.type === "add" ? "+" : line.type === "del" ? "-" : " "}
                            </span>
                            <span className="flex-1 whitespace-pre-wrap break-all">
                              {line.text}
                            </span>
                            {isFlagged && (
                              <span className="rounded bg-[#DC2626] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                                BUG
                              </span>
                            )}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
                <textarea
                  value={prNote}
                  onChange={(e) => setPrNote(e.target.value)}
                  rows={2}
                  placeholder="Describe the bugs you spotted and how you'd fix them..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
              </>
            )}

            {/* 3. INCIDENT CONSOLE */}
            {kind === "incident" && (
              <>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                    <span className="font-mono font-semibold text-[#111827]">
                      {data.service} · p99 latency (ms)
                    </span>
                    <span className="text-[#DC2626]">
                      peak {Math.max(...(data.latencySeries ?? [0]))}ms
                    </span>
                  </div>
                  <div className="mt-3 flex h-20 items-end gap-1.5">
                    {(data.latencySeries ?? []).map((val: number, i: number) => {
                      const max = Math.max(...(data.latencySeries ?? [1]), 1);
                      const pct = Math.max(8, Math.round((val / max) * 100));
                      return (
                        <motion.div
                          key={i}
                          initial={{ height: 0 }}
                          animate={{ height: `${pct}%` }}
                          transition={{ duration: 0.35, delay: i * 0.025 }}
                          className={cn(
                            "flex-1 rounded-t",
                            pct > 65 ? "bg-[#DC2626]" : pct > 35 ? "bg-[#F59E0B]" : "bg-[#111827]"
                          )}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  {(["ALL", "ERROR", "WARN", "INFO"] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setSevFilter(lv)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors",
                        sevFilter === lv
                          ? "border-[#111827] bg-[#111827] text-white"
                          : "border-[#E5E7EB] bg-white text-[#4B5563]"
                      )}
                    >
                      {lv}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#0B0F19] p-3 font-mono text-[11px] text-[#E5E7EB]">
                  {(data.logs ?? [])
                    .filter(
                      (l: { level: string }) =>
                        sevFilter === "ALL" || l.level === sevFilter
                    )
                    .map(
                      (
                        l: { ts: string; level: string; msg: string },
                        i: number
                      ) => (
                        <div key={i} className="flex gap-2">
                          <span className="shrink-0 text-[#6B7280]">{l.ts}</span>
                          <span
                            className={cn(
                              "w-11 shrink-0 font-semibold",
                              l.level === "ERROR"
                                ? "text-[#F87171]"
                                : l.level === "WARN"
                                  ? "text-[#FBBF24]"
                                  : "text-[#60A5FA]"
                            )}
                          >
                            {l.level}
                          </span>
                          <span className="break-words">{l.msg}</span>
                        </div>
                      )
                    )}
                </div>

                <textarea
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  rows={2}
                  placeholder="Write your root-cause hypothesis and immediate mitigation..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
              </>
            )}

            {/* 4. PROMPT & EVAL ARENA */}
            {kind === "prompt_eval" && (
              <>
                <textarea
                  value={activePrompt}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  rows={4}
                  placeholder="Refine the system prompt..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] p-3 text-xs leading-relaxed text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
                <div className="space-y-2">
                  {(data.cases ?? []).map(
                    (c: { input: string; expected: string }, i: number) => {
                      const st = caseStatus[i];
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs"
                        >
                          <p className="font-medium text-[#111827]">{c.input}</p>
                          <p className="mt-1 text-[11px] text-[#6B7280]">
                            Expected: {c.expected}
                          </p>
                          <div className="mt-2 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setCaseStatus((p) => ({ ...p, [i]: "pass" }))
                              }
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium",
                                st === "pass"
                                  ? "border-[#059669] bg-[#ECFDF5] text-[#047857]"
                                  : "border-[#E5E7EB] text-[#6B7280]"
                              )}
                            >
                              <Check className="h-2.5 w-2.5" />
                              Pass
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCaseStatus((p) => ({ ...p, [i]: "fail" }))
                              }
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-[10px] font-medium",
                                st === "fail"
                                  ? "border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]"
                                  : "border-[#E5E7EB] text-[#6B7280]"
                              )}
                            >
                              Fail
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </>
            )}

            {/* 5. API / PAYLOAD INSPECTOR */}
            {kind === "api_inspector" && (
              <>
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 font-mono text-xs">
                  <span className="rounded bg-[#111827] px-2 py-0.5 text-[10px] font-bold text-white">
                    {data.method}
                  </span>
                  <span className="truncate text-[#111827]">{data.endpoint}</span>
                  <span
                    className={cn(
                      "ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium",
                      validJson
                        ? "bg-[#ECFDF5] text-[#047857]"
                        : "bg-[#FEF2F2] text-[#991B1B]"
                    )}
                  >
                    {validJson ? "Valid JSON" : "Invalid JSON"}
                  </span>
                </div>
                <textarea
                  value={activePayload}
                  onChange={(e) => setPayloadText(e.target.value)}
                  rows={7}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#0F172A] p-3 font-mono text-xs text-[#F8FAFC] focus:border-[#111827] focus:outline-none"
                />
                <textarea
                  value={apiNotes}
                  onChange={(e) => setApiNotes(e.target.value)}
                  rows={2}
                  placeholder="How would you fix idempotency, signature verification, and types?"
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
              </>
            )}

            {/* 6. PRODUCT CASE CANVAS */}
            {kind === "product_case" && (
              <>
                {Array.isArray(data.constraints) && (
                  <div className="flex flex-wrap gap-1.5">
                    {data.constraints.map((c: string, i: number) => (
                      <span
                        key={i}
                        className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] text-[#374151]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      North-Star Metric
                    </label>
                    <textarea
                      value={goalText}
                      onChange={(e) => setGoalText(e.target.value)}
                      rows={2}
                      placeholder="Primary metric and target delta..."
                      className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Key Trade-offs
                    </label>
                    <textarea
                      value={tradeoffText}
                      onChange={(e) => setTradeoffText(e.target.value)}
                      rows={2}
                      placeholder="What are you choosing NOT to build?"
                      className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      2-Week Rollout Plan
                    </label>
                    <textarea
                      value={rolloutText}
                      onChange={(e) => setRolloutText(e.target.value)}
                      rows={2}
                      placeholder="Experiment phases and success criteria..."
                      className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </div>

      {/* Footer Action */}
      <div className="flex items-center justify-end border-t border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
        <button
          type="button"
          disabled={loading || !data}
          onClick={submitCurrent}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Share with Vellum</span>
        </button>
      </div>
    </div>
  );
}

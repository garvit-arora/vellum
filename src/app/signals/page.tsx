"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { VellumMark } from "@/components/monochrome-glyphs";
import { BLUR_FADE_TRANSITION } from "@/components/motion-primitives";
import type {
  AutoSynthesizedProblem,
  RealWorldSignal,
  SignalCategory,
} from "@/lib/signal-store";
import { PHASE1_SHELL_KITS, type KitCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: ("All" | SignalCategory)[] = [
  "All",
  "Outage & Scaling",
  "AI & Models",
  "Product & Infra",
  "Leadership & Updates",
];

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function timeAgo(iso: string) {
  const diffMin = Math.max(
    1,
    Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  );
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export default function SignalRadarPage() {
  const router = useRouter();
  const [signals, setSignals] = useState<RealWorldSignal[]>([]);
  const [autoProblems, setAutoProblems] = useState<AutoSynthesizedProblem[]>([]);
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [lastAutoSynthesizedAt, setLastAutoSynthesizedAt] = useState<string | null>(null);
  const [sourceSummary, setSourceSummary] = useState<
    { name: string; count: number }[]
  >([]);
  const [collecting, setCollecting] = useState(false);
  const [filter, setFilter] = useState<"All" | SignalCategory>("All");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [track, setTrack] = useState<KitCategory>("System Design");
  const [role, setRole] = useState("");
  const [roleOpen, setRoleOpen] = useState(false);
  const roleDropRef = useRef<HTMLDivElement | null>(null);
  const [synthesizing, setSynthesizing] = useState(false);

  const roleOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const k of PHASE1_SHELL_KITS) {
      const label = (k.role || k.title || "").trim();
      if (label && !seen.has(label)) {
        seen.add(label);
        out.push(label);
      }
    }
    return out;
  }, []);

  useEffect(() => {
    if (!roleOpen) return;
    const onDown = (e: MouseEvent) => {
      if (roleDropRef.current && !roleDropRef.current.contains(e.target as Node)) {
        setRoleOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [roleOpen]);
  const [error, setError] = useState<string | null>(null);

  const runAutoSync = async (force = false) => {
    if (force) setCollecting(true);
    setError(null);
    try {
      const res = await fetch("/api/signals/auto", {
        method: force ? "POST" : "GET",
        headers: force ? { "Content-Type": "application/json" } : undefined,
        body: force ? JSON.stringify({ force: true }) : undefined,
      });
      const data = await res.json();
      if (res.ok) {
        setSignals(data.signals ?? []);
        setAutoProblems(data.autoProblems ?? []);
        setLastCollectedAt(data.lastCollectedAt ?? null);
        setLastAutoSynthesizedAt(data.lastAutoSynthesizedAt ?? null);
        if (Array.isArray(data.sources) && data.sources.length > 0) {
          setSourceSummary(data.sources);
        }
      } else if (force) {
        setError(data.error || "Failed refreshing live signals.");
      }
    } catch {
      if (force) setError("Network error fetching live feeds.");
    } finally {
      if (force) setCollecting(false);
    }
  };

  // Auto-check on mount (0 tokens if < 6h old) + repeat every 6 hours while open
  useEffect(() => {
    void runAutoSync(false);
    const id = window.setInterval(() => {
      void runAutoSync(false);
    }, SIX_HOURS_MS);
    return () => window.clearInterval(id);
  }, []);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSynthesize = async () => {
    if (selectedIds.length === 0) return;
    setSynthesizing(true);
    setError(null);
    try {
      const res = await fetch("/api/signals/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signalIds: selectedIds,
          category: track,
          role: role.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.run?.runId) {
        router.push(`/runs/${data.run.runId}`);
      } else {
        setError(data.error || "Synthesis failed.");
      }
    } catch {
      setError("Network error synthesizing problem.");
    } finally {
      setSynthesizing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return signals.filter((s) => {
      if (filter !== "All" && s.category !== filter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q)
      );
    });
  }, [signals, filter, query]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-28 text-[#111827]">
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
              Signal Radar
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-[11px] text-[#6B7280] sm:inline-flex">
            <Clock className="h-3.5 w-3.5" />
            <span>Auto-syncs every 6h</span>
          </span>
          <button
            type="button"
            disabled={collecting}
            onClick={() => void runAutoSync(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-60"
          >
            {collecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{collecting ? "Syncing..." : "Refresh now"}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-6 py-9">
        {/* Clean Header Row (removed the old pill) */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-6">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827]">
              Live Signal Archive
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#6B7280]">
              Fresh engineering incidents, product launches, and updates from
              Hacker News, Cloudflare, GitHub, Ars Technica, TechCrunch, and The
              Verge. Select 1–3 signals to wrap into a novel interview problem.
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs text-[#6B7280]">
            <div>
              <p className="font-semibold text-[#111827]">
                {signals.length} signals
              </p>
              <p>
                {lastCollectedAt
                  ? `Updated ${timeAgo(lastCollectedAt)}`
                  : "Pending sync"}
              </p>
            </div>
            <div className="h-7 w-px bg-[#E5E7EB]" />
            <div>
              <p className="font-semibold text-[#111827]">
                {autoProblems.length} auto-problems
              </p>
              <p>
                {lastAutoSynthesizedAt
                  ? `Built ${timeAgo(lastAutoSynthesizedAt)}`
                  : "6h low-token cycle"}
              </p>
            </div>
          </div>
        </div>

        {/* Auto-Synthesized Problems (6h Low-Token Cycle) */}
        {autoProblems.length > 0 && (
          <section className="mt-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-[#111827]" />
                <h2 className="font-display text-sm font-semibold text-[#111827]">
                  Auto-synthesized this cycle
                </h2>
              </div>
              <span className="text-[11px] text-[#9CA3AF]">
                2 fresh problems every 6h · low-token mode
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {autoProblems.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  onClick={() => toggleSelect(p.signalId)}
                  className="cursor-pointer rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 transition-colors hover:border-[#111827] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#111827] px-2 py-0.5 text-[10px] font-medium text-white">
                      {p.track}
                    </span>
                    <span className="font-mono text-[10px] text-[#6B7280]">
                      {p.source} · {timeAgo(p.createdAt)}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-[#111827]">
                    {p.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                    {p.prompt}
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-[#6B7280]">
                    Constraint: {p.constraint}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Source Summary */}
        {sourceSummary.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {sourceSummary.map((s) => (
              <span
                key={s.name}
                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 font-mono text-[10px] text-[#374151]"
              >
                {s.name}: {s.count}
              </span>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Filter Chips + Search Bar */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                  filter === cat
                    ? "border-[#111827] bg-[#111827] text-white"
                    : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#9CA3AF] hover:text-[#111827]"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search signals..."
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] pl-8 pr-3 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Signals Grid */}
        {filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#111827]">
              No matching signals yet
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Click &ldquo;Refresh now&rdquo; to collect fresh engineering and
              product updates.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((sig, idx) => {
              const selected = selectedIds.includes(sig.id);
              const used = sig.usedForKitIds.length > 0;
              return (
                <motion.article
                  key={sig.id}
                  initial={{ opacity: 0, filter: "blur(6px)", y: 6 }}
                  animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                  transition={{
                    ...BLUR_FADE_TRANSITION,
                    delay: Math.min(idx * 0.02, 0.2),
                  }}
                  onClick={() => toggleSelect(sig.id)}
                  className={cn(
                    "flex cursor-pointer flex-col rounded-xl border bg-white p-4 transition-all",
                    selected
                      ? "border-[#111827] ring-2 ring-[#111827]/10"
                      : "border-[#E5E7EB] hover:border-[#9CA3AF]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#F3F4F6] px-2 py-0.5 font-mono text-[10px] font-medium text-[#374151]">
                      {sig.source}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {used && (
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-medium text-[#047857]">
                          Used
                        </span>
                      )}
                      <span
                        className={cn(
                          "flex h-4.5 w-4.5 items-center justify-center rounded-full border text-white transition-colors",
                          selected
                            ? "border-[#111827] bg-[#111827]"
                            : "border-[#D1D5DB] bg-white"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-2.5 line-clamp-2 text-[14px] font-semibold leading-snug text-[#111827]">
                    {sig.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                    {sig.summary}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#374151]">
                      {sig.category}
                    </span>
                    {sig.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#E5E7EB] px-2 py-0.5 font-mono text-[10px] text-[#6B7280]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-[#F3F4F6] pt-3 text-[11px] text-[#6B7280]">
                    <span>{timeAgo(sig.publishedAt)}</span>
                    <a
                      href={sig.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-medium text-[#4B5563] hover:text-[#111827]"
                    >
                      <span>Source</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Synthesize Bar when 1–3 signals selected */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={BLUR_FADE_TRANSITION}
            className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4"
          >
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white/95 px-4 py-3 shadow-[0_20px_50px_-12px_rgba(17,24,39,0.22)] backdrop-blur-xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                <Brain className="h-3.5 w-3.5" />
                <span>{selectedIds.length} selected</span>
              </span>

              <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
                {(["DSA", "System Design", "Hybrid"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrack(t)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      track === t
                        ? "bg-[#111827] text-white"
                        : "text-[#4B5563] hover:text-[#111827]"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div ref={roleDropRef} className="relative">
                <button
                  type="button"
                  onClick={() => setRoleOpen((v) => !v)}
                  className={cn(
                    "inline-flex w-44 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                    roleOpen
                      ? "border-[#111827] bg-white text-[#111827]"
                      : "border-[#D1D5DB] bg-white text-[#111827] hover:border-[#9CA3AF]"
                  )}
                >
                  <span className={cn("truncate", !role && "text-[#9CA3AF]")}>
                    {role || "Role (optional)"}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-[#6B7280] transition-transform",
                      roleOpen && "rotate-180"
                    )}
                  />
                </button>

                <AnimatePresence>
                  {roleOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      transition={{ duration: 0.16 }}
                      className="absolute bottom-full right-0 z-50 mb-2 w-60 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white py-1 shadow-xl"
                    >
                      <div className="max-h-60 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setRole("");
                            setRoleOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                        >
                          <span>Any / General Role</span>
                          {!role && <Check className="h-3.5 w-3.5 text-[#111827]" />}
                        </button>
                        {roleOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setRole(opt);
                              setRoleOpen(false);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[#F3F4F6]",
                              role === opt
                                ? "bg-[#F3F4F6] font-medium text-[#111827]"
                                : "text-[#374151]"
                            )}
                          >
                            <span className="truncate">{opt}</span>
                            {role === opt && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#111827]" />
                            )}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                disabled={synthesizing}
                onClick={handleSynthesize}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-60"
              >
                {synthesizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>Synthesize Problem</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

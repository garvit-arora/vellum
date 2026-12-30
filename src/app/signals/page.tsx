"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  Radio,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { VellumMark } from "@/components/monochrome-glyphs";
import { BLUR_FADE_TRANSITION } from "@/components/motion-primitives";
import type { RealWorldSignal, SignalCategory } from "@/lib/signal-store";
import type { KitCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: ("All" | SignalCategory)[] = [
  "All",
  "Outage & Scaling",
  "AI & Models",
  "Product & Infra",
  "Leadership & Updates",
];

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
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [sourceSummary, setSourceSummary] = useState<
    { name: string; count: number }[]
  >([]);
  const [collecting, setCollecting] = useState(false);
  const [filter, setFilter] = useState<"All" | SignalCategory>("All");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [track, setTrack] = useState<KitCategory>("System Design");
  const [role, setRole] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadArchive = async () => {
    const res = await fetch("/api/signals");
    if (res.ok) {
      const data = await res.json();
      setSignals(data.signals ?? []);
      setLastCollectedAt(data.lastCollectedAt ?? null);
    }
  };

  useEffect(() => {
    void loadArchive();
  }, []);

  const handleCollect = async () => {
    setCollecting(true);
    setError(null);
    try {
      const res = await fetch("/api/signals/collect", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSignals(data.signals ?? []);
        setLastCollectedAt(data.lastCollectedAt ?? null);
        setSourceSummary(data.sources ?? []);
      } else {
        setError(data.error || "Failed collecting live signals.");
      }
    } catch {
      setError("Network error fetching live feeds.");
    } finally {
      setCollecting(false);
    }
  };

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

  const filtered = useMemo(
    () =>
      filter === "All"
        ? signals
        : signals.filter((s) => s.category === filter),
    [signals, filter]
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-28 text-[#111827]">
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
            <span className="font-display text-sm font-semibold">
              Live Signal Radar
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={collecting}
          onClick={handleCollect}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-60"
        >
          {collecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>{collecting ? "Crawling Live Feeds..." : "Collect Live News & Posts"}</span>
        </button>
      </header>

      <main className="mx-auto max-w-[1160px] px-6 py-9">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-medium text-[#6D28D9]">
              <Radio className="h-3.5 w-3.5" />
              <span>Real-World News → Novel Un-Googlable Problems</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#111827]">
              Live Signal Archive
            </h1>
            <p className="mt-1.5 max-w-2xl text-[15px] text-[#6B7280]">
              Collects live stories, incidents, product launches, and engineering
              updates from Hacker News, Cloudflare, GitHub, Ars Technica,
              TechCrunch, and The Verge. Select 1–3 signals to wrap into a
              brand-new DSA, System Design, or AI interview problem.
            </p>
          </div>
          <div className="text-right text-xs text-[#6B7280]">
            <p className="font-semibold text-[#111827]">
              {signals.length} archived signals
            </p>
            <p>
              {lastCollectedAt
                ? `Updated ${timeAgo(lastCollectedAt)}`
                : "Not crawled yet"}
            </p>
          </div>
        </div>

        {/* Live Source Breakdown */}
        {sourceSummary.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {sourceSummary.map((s) => (
              <span
                key={s.name}
                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 font-mono text-[11px] text-[#374151]"
              >
                {s.name}: {s.count}
              </span>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Filter Chips */}
        <div className="mt-6 flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors",
                filter === cat
                  ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                  : "border-[#E5E7EB] bg-white text-[#374151] hover:border-[#C4B5FD]"
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Signals Grid */}
        {filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-6 py-16 text-center">
            <p className="text-base font-medium text-[#111827]">
              Archive is empty
            </p>
            <p className="mt-1.5 text-sm text-[#6B7280]">
              Click &ldquo;Collect Live News & Posts&rdquo; to ingest real, live
              engineering & product updates right now.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((sig, idx) => {
              const selected = selectedIds.includes(sig.id);
              const used = sig.usedForKitIds.length > 0;
              return (
                <motion.article
                  key={sig.id}
                  initial={{ opacity: 0, filter: "blur(6px)", y: 8 }}
                  animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                  transition={{
                    ...BLUR_FADE_TRANSITION,
                    delay: Math.min(idx * 0.025, 0.25),
                  }}
                  onClick={() => toggleSelect(sig.id)}
                  className={cn(
                    "cursor-pointer rounded-2xl border bg-white p-5 transition-all",
                    selected
                      ? "border-[#6D28D9] ring-2 ring-[#6D28D9]/20"
                      : "border-[#E5E7EB] hover:border-[#C4B5FD] hover:shadow-sm"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 font-mono text-[10px] font-medium text-[#374151]">
                      {sig.source}
                    </span>
                    <div className="flex items-center gap-2">
                      {used && (
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-medium text-[#047857]">
                          Used
                        </span>
                      )}
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full border text-white transition-colors",
                          selected
                            ? "border-[#6D28D9] bg-[#6D28D9]"
                            : "border-[#D1D5DB] bg-white"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-snug text-[#111827]">
                    {sig.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                    {sig.summary}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-medium text-[#6D28D9]">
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

                  <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3 text-[11px] text-[#6B7280]">
                    <span>{timeAgo(sig.publishedAt)}</span>
                    <a
                      href={sig.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-medium text-[#4B5563] hover:text-[#6D28D9]"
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
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{selectedIds.length} signal(s) selected</span>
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
                        ? "bg-[#6D28D9] text-white"
                        : "text-[#4B5563] hover:text-[#111827]"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Role (optional)"
                className="w-36 rounded-lg border border-[#D1D5DB] px-2.5 py-1.5 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
              />

              <button
                type="button"
                disabled={synthesizing}
                onClick={handleSynthesize}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
              >
                {synthesizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>Synthesize Novel Problem</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

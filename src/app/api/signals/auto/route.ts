import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { collectAllLiveSignals } from "@/lib/signal-collectors";
import {
  mergeCollectedSignals,
  readSignalArchive,
  saveAutoSynthesizedProblems,
  SIGNAL_REFRESH_INTERVAL_MS,
  type AutoSynthesizedProblem,
} from "@/lib/signal-store";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const CompactProblemsSchema = z.object({
  problems: z
    .array(
      z.object({
        idx: z.number().int().min(0).max(1),
        track: z.enum(["DSA", "System Design", "Hybrid"]),
        title: z.string().min(4).max(90),
        prompt: z.string().min(10).max(220),
        constraint: z.string().min(4).max(110),
      })
    )
    .max(2),
});

function isStale(iso: string | null | undefined): boolean {
  if (!iso) return true;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return true;
  return Date.now() - ms >= SIGNAL_REFRESH_INTERVAL_MS;
}

async function runAutoCycle(force = false) {
  let archive = await readSignalArchive();
  let collectedNow = false;
  let synthesizedNow = false;
  let sources: { name: string; count: number }[] = [];

  // 1. Collect live feeds at most once every 6 hours (unless forced)
  if (force || isStale(archive.lastCollectedAt) || archive.signals.length === 0) {
    try {
      const res = await collectAllLiveSignals();
      sources = res.sources;
      const merged = await mergeCollectedSignals(res.collected);
      archive = merged.archive;
      collectedNow = true;
    } catch {
      // Keep cached archive if feeds fail temporarily
    }
  }

  // 2. Low-token auto-synthesis at most once every 6 hours (only top 2 new signals!)
  const alreadySynthIds = new Set(
    (archive.autoProblems ?? []).map((p) => p.signalId)
  );
  const candidates = archive.signals
    .filter((s) => !alreadySynthIds.has(s.id))
    .slice(0, 2);

  if (
    candidates.length > 0 &&
    (force || isStale(archive.lastAutoSynthesizedAt))
  ) {
    const trace = createTraceContext();
    const compactInput = candidates
      .map(
        (s, i) =>
          `${i}: [${s.source}] ${s.title.slice(0, 90)} | ${s.summary.slice(0, 120)}`
      )
      .join("\n");

    const { result: aiRes } = await trace.withSpan(
      "signals.auto_synthesize_low_token",
      "signals",
      {
        "vellum.signal_count": candidates.length,
        "vellum.interval_hours": 6,
        "vellum.low_token_mode": true,
      },
      async () =>
        callAzureOpenAIJson({
          systemPrompt:
            "Turn each tech news item into 1 brief, novel engineering interview problem (no classic LeetCode). Reply strictly JSON: {problems:[{idx,track,title,prompt,constraint}]}. Keep prompt<=30 words.",
          userPrompt: compactInput,
          schema: CompactProblemsSchema,
          temperature: 0.4,
        })
    );

    if (aiRes.ok && aiRes.data?.problems?.length) {
      const now = new Date().toISOString();
      const created: AutoSynthesizedProblem[] = [];
      for (const p of aiRes.data.problems) {
        const sig = candidates[p.idx];
        if (!sig) continue;
        created.push({
          id: `ap-${crypto.randomBytes(4).toString("hex")}`,
          signalId: sig.id,
          source: sig.source,
          track: p.track,
          title: p.title.trim(),
          prompt: p.prompt.trim(),
          constraint: p.constraint.trim(),
          createdAt: now,
        });
      }
      if (created.length > 0) {
        archive = await saveAutoSynthesizedProblems(created);
        synthesizedNow = true;
        void forwardTraceToFutureAGI(trace.traceId, trace.spans);
      }
    }
  }

  return {
    ok: true,
    collectedNow,
    synthesizedNow,
    refreshIntervalHours: 6,
    lastCollectedAt: archive.lastCollectedAt,
    lastAutoSynthesizedAt: archive.lastAutoSynthesizedAt ?? null,
    nextRefreshAt: archive.lastCollectedAt
      ? new Date(
          new Date(archive.lastCollectedAt).getTime() + SIGNAL_REFRESH_INTERVAL_MS
        ).toISOString()
      : null,
    sources,
    autoProblems: archive.autoProblems ?? [],
    signals: archive.signals,
  };
}

export async function GET() {
  const result = await runAutoCycle(false);
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const force = Boolean(body?.force);
  const result = await runAutoCycle(force);
  return NextResponse.json(result);
}

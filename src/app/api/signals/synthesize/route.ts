import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createCheckpointedRun,
  executeCheckpointedRun,
} from "@/lib/omega-pipeline";
import { markSignalsUsed, readSignalArchive } from "@/lib/signal-store";

const SynthesizeSchema = z.object({
  signalIds: z.array(z.string()).min(1).max(3),
  category: z.enum(["DSA", "System Design", "Hybrid"]),
  role: z.string().min(2).max(120).optional(),
  pauseAfterStep: z.number().int().min(1).max(4).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SynthesizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Select 1–3 signals and a target track.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const archive = await readSignalArchive();
  const selected = archive.signals.filter((s) =>
    parsed.data.signalIds.includes(s.id)
  );
  if (selected.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Selected signals not found in archive." },
      { status: 404 }
    );
  }

  const primaryTitle =
    selected.length === 1
      ? `${selected[0].title.slice(0, 68)}`
      : `Combined Challenge: ${selected.map((s) => s.source).join(" + ")}`;

  const combinedJD = [
    "SYNTHESIZE A NOVEL, NON-GENERIC INTERVIEW PROBLEM DIRECTLY INSPIRED BY THESE REAL-WORLD RECENT EVENTS & STATEMENTS.",
    "Do NOT ask basic LeetCode textbook problems (no Two Sum, no Reverse Linked List, no basic LRU). Wrap the real product problem into an original algorithmic, systems, or AI engineering challenge.",
    ...selected.map(
      (s, i) =>
        `Signal ${i + 1} [${s.source} · ${s.category}]: ${s.title}\nURL: ${s.url}\nContext: ${s.summary}`
    ),
  ].join("\n\n");

  const failureSeeds = selected.map(
    (s) => `Real-world scenario from ${s.source}: ${s.title.slice(0, 90)}`
  );

  const run = await createCheckpointedRun({
    title: primaryTitle,
    role: parsed.data.role?.trim() || (parsed.data.category === "Hybrid" ? "AI Software Engineer" : parsed.data.category === "System Design" ? "Senior Backend Engineer" : "Software Engineer"),
    category: parsed.data.category,
    jobDescription: combinedJD,
    failureModeSeeds: failureSeeds,
    pauseAfterStep: parsed.data.pauseAfterStep,
  });

  const result = await executeCheckpointedRun(run.runId, {
    pauseAfterStep: parsed.data.pauseAfterStep,
  });

  await markSignalsUsed(
    selected.map((s) => s.id),
    result.kitId
  );

  return NextResponse.json({
    ok: result.pipelineStatus !== "failed",
    run: result,
    usedSignals: selected.map((s) => ({ id: s.id, title: s.title, source: s.source })),
  });
}

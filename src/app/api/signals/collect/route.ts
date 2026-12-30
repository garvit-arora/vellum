import { NextResponse } from "next/server";
import { collectAllLiveSignals } from "@/lib/signal-collectors";
import { mergeCollectedSignals } from "@/lib/signal-store";

export async function POST() {
  const { collected, sources } = await collectAllLiveSignals();
  const { addedCount, totalCount, archive } = await mergeCollectedSignals(collected);

  return NextResponse.json({
    ok: true,
    sources,
    fetchedCount: collected.length,
    addedCount,
    totalCount,
    lastCollectedAt: archive.lastCollectedAt,
    signals: archive.signals,
  });
}

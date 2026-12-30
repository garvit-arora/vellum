import { NextResponse } from "next/server";
import { readSignalArchive } from "@/lib/signal-store";

export async function GET() {
  const archive = await readSignalArchive();
  return NextResponse.json({
    ok: true,
    lastCollectedAt: archive.lastCollectedAt,
    totalCount: archive.signals.length,
    signals: archive.signals,
  });
}

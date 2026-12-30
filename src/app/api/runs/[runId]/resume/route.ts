import { NextRequest, NextResponse } from "next/server";
import { executeCheckpointedRun } from "@/lib/omega-pipeline";
import { getRunById } from "@/lib/store";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ runId: string }> }
) {
  const { runId } = await context.params;
  const existing = await getRunById(runId);
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Run not found" }, { status: 404 });
  }

  if (existing.pipelineStatus === "completed") {
    return NextResponse.json({
      ok: true,
      message: "Run already completed — no steps needed.",
      run: existing,
    });
  }

  const resumed = await executeCheckpointedRun(runId, { isResume: true });
  return NextResponse.json({
    ok: resumed.pipelineStatus !== "failed",
    run: resumed,
  });
}

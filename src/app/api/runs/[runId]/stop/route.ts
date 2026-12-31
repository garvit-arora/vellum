import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getRunById, OMEGA_STEPS, saveRun } from "@/lib/store";
import { forwardTraceToFutureAGI } from "@/lib/trace-ai";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ runId: string }> }
) {
  const { runId } = await context.params;
  const run = await getRunById(runId);
  if (!run) {
    return NextResponse.json({ ok: false, error: "Run not found" }, { status: 404 });
  }

  if (run.pipelineStatus === "completed") {
    return NextResponse.json({
      ok: true,
      message: "Run already completed",
      run,
    });
  }

  const stepIndex = run.lastCompletedStep ?? 0;
  run.stopRequested = true;
  run.pipelineStatus = "paused";
  run.updatedAt = new Date().toISOString();
  run.spans.push({
    spanId: crypto.randomBytes(8).toString("hex"),
    traceId: run.traceId,
    name: "checkpoint_stopped",
    component: "future-agi/omega",
    status: "blocked",
    startTimeMs: Date.now() - 1,
    endTimeMs: Date.now(),
    durationMs: 1,
    attributes: {
      run_id: run.runId,
      step_index: stepIndex,
      last_completed_step: OMEGA_STEPS[Math.max(0, stepIndex - 1)] ?? "none",
      state_hash: run.stateHash ?? "",
    },
  });

  await saveRun(run);
  void forwardTraceToFutureAGI(run.traceId, run.spans);
  return NextResponse.json({ ok: true, run });
}

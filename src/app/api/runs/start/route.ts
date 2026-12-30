import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createCheckpointedRun,
  executeCheckpointedRun,
} from "@/lib/omega-pipeline";

const StartRunSchema = z.object({
  title: z.string().min(2).max(120),
  role: z.string().min(2).max(120),
  category: z.enum(["DSA", "System Design", "Hybrid"]),
  jobDescription: z.string().max(4000).optional(),
  failureModeSeeds: z.array(z.string()).optional(),
  pauseAfterStep: z.number().int().min(1).max(4).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = StartRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid start run payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const run = await createCheckpointedRun(parsed.data);
  const result = await executeCheckpointedRun(run.runId, {
    pauseAfterStep: parsed.data.pauseAfterStep,
  });

  return NextResponse.json({
    ok: result.pipelineStatus !== "failed",
    run: result,
  });
}

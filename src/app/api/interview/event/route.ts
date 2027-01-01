import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { appendBehaviorEvent, readPeopleStore } from "@/lib/candidate-store";
import { forwardTraceToFutureAGI } from "@/lib/trace-ai";

const EventSchema = z.object({
  kitId: z.string().min(1),
  candidateId: z.string().optional(),
  type: z.enum([
    "answer",
    "warning_fullscreen",
    "warning_tab_switch",
    "warning_multi_display",
    "warning_camera_off",
    "warning_off_screen",
    "warning_dual_voice",
    "warning_multi_face",
    "warning_gaze_away",
    "warning_copy_paste",
    "warning_devtools",
    "warning_virtual_device",
    "warning_screenshare_stopped",
    "warning_typing_anomaly",
    "interview_terminated_warnings",
    "interview_completed",
  ]),
  detail: z.string().min(1).max(2000),
  warningCount: z.number().int().min(0).max(20).optional(),
});

export async function GET() {
  const store = await readPeopleStore();
  return NextResponse.json({ ok: true, events: store.events.slice(0, 100) });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = EventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid behavior event", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const event = await appendBehaviorEvent(parsed.data);

  // Sync every candidate answer & behavior event to Future AGI traceAI if configured
  const traceId = crypto.randomBytes(16).toString("hex");
  const isWarning = parsed.data.type.startsWith("warning_");
  const synced = await forwardTraceToFutureAGI(traceId, [
    {
      spanId: crypto.randomBytes(8).toString("hex"),
      traceId,
      name: `candidate.${parsed.data.type}`,
      component: "vellum-live-proctor",
      status: isWarning ? "blocked" : "ok",
      startTimeMs: Date.now() - 5,
      endTimeMs: Date.now(),
      durationMs: 5,
      attributes: {
        kitId: parsed.data.kitId,
        candidateId: parsed.data.candidateId ?? null,
        warningCount: parsed.data.warningCount ?? null,
        detail: parsed.data.detail.slice(0, 300),
      },
    },
  ]);

  return NextResponse.json({ ok: true, event, forwardedToFutureAGI: synced });
}

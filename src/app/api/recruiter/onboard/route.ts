import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readPeopleStore, saveRecruiterProfile } from "@/lib/candidate-store";
import { forwardTraceToFutureAGI } from "@/lib/trace-ai";
import crypto from "node:crypto";

const RecruiterSchema = z.object({
  companyName: z.string().min(2).max(120),
  brandName: z.string().max(120).optional(),
  recruiterName: z.string().min(2).max(120),
  recruiterEmail: z.string().email().max(160).optional(),
  recruiterRole: z.string().min(2).max(120),
  teamSize: z.string().min(1).max(60),
  hiringFocus: z.string().min(2).max(300),
  fairnessAccepted: z.boolean(),
});

export async function GET() {
  const store = await readPeopleStore();
  return NextResponse.json({
    ok: true,
    recruiter: store.recruiter,
    candidateCount: store.candidates.length,
    eventCount: store.events.length,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RecruiterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid recruiter onboarding payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const recruiter = await saveRecruiterProfile(parsed.data);

  // Forward onboarding event to Future AGI traceAI if configured
  const traceId = crypto.randomBytes(16).toString("hex");
  const synced = await forwardTraceToFutureAGI(traceId, [
    {
      spanId: crypto.randomBytes(8).toString("hex"),
      traceId,
      name: "recruiter.onboarded",
      component: "vellum-onboarding",
      status: "ok",
      startTimeMs: Date.now() - 10,
      endTimeMs: Date.now(),
      durationMs: 10,
      attributes: {
        company: recruiter.companyName,
        role: recruiter.recruiterRole,
        teamSize: recruiter.teamSize,
        fairnessAccepted: recruiter.fairnessAccepted,
      },
    },
  ]);

  return NextResponse.json({ ok: true, recruiter, forwardedToFutureAGI: synced });
}

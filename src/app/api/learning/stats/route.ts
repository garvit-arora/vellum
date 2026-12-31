import { NextResponse } from "next/server";
import { getAllLearningSignals } from "@/lib/learning-loop";

export async function GET() {
  const signals = await getAllLearningSignals();
  const codeSignals = signals.filter((s) => s.kind === "code_eval");
  const interviewSignals = signals.filter((s) => s.kind === "interview_eval");
  const avgScorePct =
    signals.length > 0
      ? Math.round(
          (signals.reduce((acc, s) => acc + s.scoreRatio, 0) / signals.length) *
            100
        )
      : null;

  return NextResponse.json({
    ok: true,
    totalSignals: signals.length,
    codeSignals: codeSignals.length,
    interviewSignals: interviewSignals.length,
    avgScorePct,
    recent: signals.slice(0, 15),
  });
}

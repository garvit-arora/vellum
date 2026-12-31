import { NextResponse } from "next/server";
import { getAllCandidateReports } from "@/lib/candidate-reports";

export const dynamic = "force-dynamic";

export async function GET() {
  const reports = await getAllCandidateReports();
  return NextResponse.json({
    ok: true,
    total: reports.length,
    strongHireCount: reports.filter((r) => r.recommendation === "Strong Hire").length,
    hireCount: reports.filter((r) => r.recommendation === "Hire").length,
    avgScore:
      reports.length > 0
        ? Math.round(reports.reduce((acc, r) => acc + r.score, 0) / reports.length)
        : 0,
    reports,
  });
}

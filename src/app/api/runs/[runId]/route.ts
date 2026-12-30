import { NextRequest, NextResponse } from "next/server";
import { getRunById } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ runId: string }> }
) {
  const { runId } = await context.params;
  const run = await getRunById(runId);
  if (!run) {
    return NextResponse.json({ error: "Run not found", run: null }, { status: 404 });
  }
  return NextResponse.json({ run });
}

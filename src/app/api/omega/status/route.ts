import { NextResponse } from "next/server";
import { getOmegaMemoryStatus } from "@/lib/omega-memory";

export async function GET() {
  const status = await getOmegaMemoryStatus();
  return NextResponse.json(status);
}

import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

export async function GET() {
  const store = await readStore();
  return NextResponse.json({
    runs: store.runs,
    omegaMemory: store.omegaMemory,
    kits: store.kits,
  });
}

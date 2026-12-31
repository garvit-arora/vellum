import { NextResponse } from "next/server";
import { readStoreWithMongo } from "@/lib/store";

export async function GET() {
  const store = await readStoreWithMongo();
  return NextResponse.json({
    runs: store.runs,
    omegaMemory: store.omegaMemory,
    kits: store.kits,
  });
}

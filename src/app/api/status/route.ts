import { NextResponse } from "next/server";
import { getAzureConfigStatus } from "@/lib/azure-openai";
import { getSarvamConfigStatus } from "@/lib/sarvam";
import { readStore } from "@/lib/store";

export async function GET() {
  const azure = getAzureConfigStatus();
  const sarvam = getSarvamConfigStatus();
  const store = await readStore();
  return NextResponse.json({
    azure,
    sarvam,
    futureAgi: {
      traceEndpointConfigured: Boolean(
        process.env.FI_API_KEY?.trim() && process.env.FI_SECRET_KEY?.trim()
      ),
      omegaRemoteConfigured: Boolean(
        process.env.OMEGA_API_URL?.trim() && process.env.OMEGA_API_KEY?.trim()
      ),
      localStoreActive: true,
    },
    counts: {
      kits: store.kits.length,
      runs: store.runs.length,
      omegaMemory: store.omegaMemory.length,
    },
    sandboxMode: process.env.SANDBOX_MODE === "docker" ? "docker" : "vm",
  });
}

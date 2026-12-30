import { NextResponse } from "next/server";
import { createTraceContext, forwardTraceToFutureAGIDetailed } from "@/lib/trace-ai";

export async function POST() {
  const trace = createTraceContext();
  trace.recordStaticSpan(
    "vellum.connection_check",
    "chain",
    "ok",
    {
      source: "vellum-interview-platform",
      check: "otlp-http-json",
    },
    12
  );

  const result = await forwardTraceToFutureAGIDetailed(trace.traceId, trace.spans);
  return NextResponse.json(
    {
      traceId: trace.traceId,
      ...result,
    },
    { status: result.ok ? 200 : 502 }
  );
}

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { TraceSpanRecord } from "./store";

function getEnvLocal(name: string): string {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === name) {
        return m[2].replace(/^["']|["']$/g, "").trim();
      }
    }
  } catch {
    // Fallback
  }
  return process.env[name]?.trim() ?? "";
}

export function createTraceContext() {
  const traceId = crypto.randomBytes(16).toString("hex");
  const runId = `run-${crypto.randomBytes(4).toString("hex")}`;
  const spans: TraceSpanRecord[] = [];

  async function withSpan<T>(
    name: string,
    component: string,
    attributes: Record<string, string | number | boolean | null>,
    fn: (setAttrs: (extra: Record<string, string | number | boolean | null>) => void) => Promise<T>,
    parentSpanId?: string
  ): Promise<{ result: T; span: TraceSpanRecord }> {
    const spanId = crypto.randomBytes(8).toString("hex");
    const startTimeMs = Date.now();
    const collectedAttrs = { ...attributes };

    try {
      const result = await fn((extra) => {
        Object.assign(collectedAttrs, extra);
      });
      const endTimeMs = Date.now();
      const span: TraceSpanRecord = {
        spanId,
        traceId,
        parentSpanId,
        name,
        component,
        status: "ok",
        startTimeMs,
        endTimeMs,
        durationMs: Math.max(1, endTimeMs - startTimeMs),
        attributes: collectedAttrs,
      };
      spans.push(span);
      return { result, span };
    } catch (err) {
      const endTimeMs = Date.now();
      const span: TraceSpanRecord = {
        spanId,
        traceId,
        parentSpanId,
        name,
        component,
        status: "error",
        startTimeMs,
        endTimeMs,
        durationMs: Math.max(1, endTimeMs - startTimeMs),
        attributes: collectedAttrs,
        error: err instanceof Error ? err.message : String(err),
      };
      spans.push(span);
      throw err;
    }
  }

  function recordStaticSpan(
    name: string,
    component: string,
    status: "ok" | "error" | "blocked",
    attributes: Record<string, string | number | boolean | null>,
    durationMs = 1,
    error?: string
  ): TraceSpanRecord {
    const now = Date.now();
    const span: TraceSpanRecord = {
      spanId: crypto.randomBytes(8).toString("hex"),
      traceId,
      name,
      component,
      status,
      startTimeMs: now - durationMs,
      endTimeMs: now,
      durationMs,
      attributes,
      error,
    };
    spans.push(span);
    return span;
  }

  return { traceId, runId, spans, withSpan, recordStaticSpan };
}

function toOtlpValue(val: string | number | boolean | null | undefined) {
  if (typeof val === "boolean") return { boolValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { intValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val ?? "") };
}

/**
 * Forwards spans to Future AGI's official OTLP/HTTP trace collector
 * (`https://api.futureagi.com/tracer/v1/traces`) using `X-Api-Key`, `X-Secret-Key`,
 * and `X-Project-Name` headers in standard OpenTelemetry `resourceSpans` JSON format.
 */
export async function forwardTraceToFutureAGI(
  traceId: string,
  spans: TraceSpanRecord[]
): Promise<boolean> {
  const res = await forwardTraceToFutureAGIDetailed(traceId, spans);
  return res.ok;
}

export async function forwardTraceToFutureAGIDetailed(
  traceId: string,
  spans: TraceSpanRecord[]
): Promise<{ ok: boolean; status?: number; endpoint: string; error?: string }> {
  const apiKey = getEnvLocal("FI_API_KEY");
  const secretKey = getEnvLocal("FI_SECRET_KEY");
  const projectName = getEnvLocal("FI_PROJECT_NAME") || "vellum-interview-platform";
  const endpoint =
    getEnvLocal("FI_TRACE_ENDPOINT") || "https://api.futureagi.com/tracer/v1/traces";

  if (!apiKey || !secretKey) {
    return { ok: false, endpoint, error: "FI_API_KEY or FI_SECRET_KEY missing" };
  }

  const normalizedTraceId = /^[0-9a-f]{32}$/i.test(traceId)
    ? traceId.toLowerCase()
    : crypto.createHash("md5").update(traceId).digest("hex");

  const otlpPayload = {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: "service.name", value: { stringValue: projectName } },
            { key: "project.name", value: { stringValue: projectName } },
          ],
        },
        scopeSpans: [
          {
            scope: { name: "vellum-trace-ai", version: "1.0.0" },
            spans: spans.map((s) => {
              const spanId = /^[0-9a-f]{16}$/i.test(s.spanId)
                ? s.spanId.toLowerCase()
                : crypto.createHash("md5").update(s.spanId).digest("hex").slice(0, 16);
              const parentSpanId =
                s.parentSpanId && /^[0-9a-f]{16}$/i.test(s.parentSpanId)
                  ? s.parentSpanId.toLowerCase()
                  : undefined;
              const startNano = `${BigInt(Math.round(s.startTimeMs)) * BigInt(1_000_000)}`;
              const endNano = `${BigInt(Math.round(s.endTimeMs)) * BigInt(1_000_000)}`;

              const attrs = [
                { key: "component", value: { stringValue: s.component } },
                { key: "fi.span.kind", value: { stringValue: s.component === "llm" ? "LLM" : "CHAIN" } },
                ...Object.entries(s.attributes ?? {}).map(([k, v]) => ({
                  key: k,
                  value: toOtlpValue(v),
                })),
              ];
              if (s.error) {
                attrs.push({ key: "error.message", value: { stringValue: s.error } });
              }

              return {
                traceId: normalizedTraceId,
                spanId,
                ...(parentSpanId ? { parentSpanId } : {}),
                name: s.name,
                kind: 1, // SPAN_KIND_INTERNAL
                startTimeUnixNano: startNano,
                endTimeUnixNano: endNano,
                attributes: attrs,
                status:
                  s.status === "ok"
                    ? { code: 1 } // STATUS_CODE_OK
                    : { code: 2, message: s.error || s.status }, // STATUS_CODE_ERROR
              };
            }),
          },
        ],
      },
    ],
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": apiKey,
        "X-Secret-Key": secretKey,
        "X-Project-Name": projectName,
      },
      body: JSON.stringify(otlpPayload),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        endpoint,
        error: txt.slice(0, 240) || `HTTP ${res.status}`,
      };
    }

    return { ok: true, status: res.status, endpoint };
  } catch (err) {
    return {
      ok: false,
      endpoint,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

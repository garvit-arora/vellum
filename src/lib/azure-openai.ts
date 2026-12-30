import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

export type AzureApiStyle = "chat_completions" | "responses";

export interface AzureConfig {
  endpoint: string;
  deployment: string;
  apiKey: string;
  apiVersion: string;
  apiStyle: AzureApiStyle;
}

/** Read .env.local with priority over stale OS environment variables */
function readEnvLocal(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
    }
  } catch {
    // Ignore if missing
  }
  return out;
}

function getEnvValue(name: string): string {
  const local = readEnvLocal();
  return local[name]?.trim() || process.env[name]?.trim() || "";
}

export function getAzureConfigStatus(): {
  configured: boolean;
  missing: string[];
  endpointHost: string | null;
  deployment: string | null;
  apiStyle: AzureApiStyle;
} {
  const endpoint = getEnvValue("AZURE_OPENAI_ENDPOINT");
  const deployment = getEnvValue("AZURE_OPENAI_DEPLOYMENT");
  const apiKey = getEnvValue("AZURE_OPENAI_API_KEY");
  const apiStyle =
    getEnvValue("AZURE_OPENAI_API_STYLE") === "responses"
      ? "responses"
      : "chat_completions";

  const missing: string[] = [];
  if (!endpoint) missing.push("AZURE_OPENAI_ENDPOINT");
  if (!deployment) missing.push("AZURE_OPENAI_DEPLOYMENT");
  if (!apiKey) missing.push("AZURE_OPENAI_API_KEY");

  let endpointHost: string | null = null;
  if (endpoint) {
    try {
      endpointHost = new URL(endpoint).host;
    } catch {
      endpointHost = endpoint;
    }
  }

  return {
    configured: missing.length === 0,
    missing,
    endpointHost,
    deployment: deployment || null,
    apiStyle,
  };
}

function readAzureConfig(): AzureConfig | null {
  const status = getAzureConfigStatus();
  if (!status.configured) return null;
  return {
    endpoint: getEnvValue("AZURE_OPENAI_ENDPOINT").replace(/\/+$/, ""),
    deployment: getEnvValue("AZURE_OPENAI_DEPLOYMENT"),
    apiKey: getEnvValue("AZURE_OPENAI_API_KEY"),
    apiVersion: getEnvValue("AZURE_OPENAI_API_VERSION") || "2025-01-01-preview",
    apiStyle: status.apiStyle,
  };
}

export interface AzureCallResult<T> {
  ok: boolean;
  configured: boolean;
  data?: T;
  rawText?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  model?: string;
  latencyMs: number;
  error?: string;
}

/**
 * Calls Azure OpenAI (supports both Chat Completions and Responses API styles).
 * Never fabricates responses when credentials are missing or invalid.
 */
export async function callAzureOpenAIText({
  systemPrompt,
  userPrompt,
  temperature = 0.25,
  jsonMode = false,
}: {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  jsonMode?: boolean;
}): Promise<AzureCallResult<string>> {
  const started = Date.now();
  const cfg = readAzureConfig();
  if (!cfg) {
    const status = getAzureConfigStatus();
    return {
      ok: false,
      configured: false,
      latencyMs: Date.now() - started,
      error: `Azure OpenAI not configured. Missing: ${status.missing.join(", ")}`,
    };
  }

  try {
    if (cfg.apiStyle === "responses") {
      const url = `${cfg.endpoint}/openai/responses?api-version=${encodeURIComponent(
        cfg.apiVersion
      )}`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": cfg.apiKey,
        },
        body: JSON.stringify({
          model: cfg.deployment,
          input: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          ...(jsonMode ? { text: { format: { type: "json_object" } } } : {}),
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          configured: true,
          latencyMs: Date.now() - started,
          error:
            body?.error?.message ||
            `Azure OpenAI Responses API returned HTTP ${res.status}`,
        };
      }

      const rawText: string =
        body?.output_text ??
        body?.output
          ?.flatMap((item: { content?: Array<{ text?: string }> }) =>
            (item.content ?? []).map((c) => c.text ?? "")
          )
          .join("") ??
        "";

      return {
        ok: true,
        configured: true,
        data: rawText,
        rawText,
        model: body?.model || cfg.deployment,
        usage: {
          promptTokens: body?.usage?.input_tokens,
          completionTokens: body?.usage?.output_tokens,
          totalTokens: body?.usage?.total_tokens,
        },
        latencyMs: Date.now() - started,
      };
    }

    // Support both classic *.openai.azure.com and Azure AI Foundry *.services.ai.azure.com
    const isFoundry = cfg.endpoint.includes(".services.ai.azure.com");
    const url = isFoundry
      ? `${cfg.endpoint}/openai/deployments/${encodeURIComponent(
          cfg.deployment
        )}/chat/completions?api-version=${encodeURIComponent(cfg.apiVersion)}`
      : `${cfg.endpoint}/openai/deployments/${encodeURIComponent(
          cfg.deployment
        )}/chat/completions?api-version=${encodeURIComponent(cfg.apiVersion)}`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": cfg.apiKey,
        ...(isFoundry ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.deployment,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        latencyMs: Date.now() - started,
        error:
          body?.error?.message ||
          `Azure OpenAI Chat Completions returned HTTP ${res.status}`,
      };
    }

    const rawText: string = body?.choices?.[0]?.message?.content ?? "";
    return {
      ok: true,
      configured: true,
      data: rawText,
      rawText,
      model: body?.model || cfg.deployment,
      usage: {
        promptTokens: body?.usage?.prompt_tokens,
        completionTokens: body?.usage?.completion_tokens,
        totalTokens: body?.usage?.total_tokens,
      },
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "Network error calling Azure OpenAI",
    };
  }
}

export async function callAzureOpenAIJson<T extends z.ZodTypeAny>({
  systemPrompt,
  userPrompt,
  schema,
  temperature = 0.2,
}: {
  systemPrompt: string;
  userPrompt: string;
  schema: T;
  temperature?: number;
}): Promise<AzureCallResult<z.infer<T>>> {
  const result = await callAzureOpenAIText({
    systemPrompt,
    userPrompt,
    temperature,
    jsonMode: true,
  });

  if (!result.ok || !result.rawText) {
    return {
      ...result,
      data: undefined,
    };
  }

  try {
    const parsed = JSON.parse(result.rawText);
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      return {
        ok: false,
        configured: true,
        rawText: result.rawText,
        usage: result.usage,
        model: result.model,
        latencyMs: result.latencyMs,
        error: `Schema validation failed: ${validated.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`,
      };
    }
    return {
      ok: true,
      configured: true,
      data: validated.data,
      rawText: result.rawText,
      usage: result.usage,
      model: result.model,
      latencyMs: result.latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      rawText: result.rawText,
      usage: result.usage,
      model: result.model,
      latencyMs: result.latencyMs,
      error: `Failed to parse Azure OpenAI JSON output: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}

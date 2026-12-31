import fs from "node:fs";
import path from "node:path";
import { createTraceContext, forwardTraceToFutureAGI } from "./trace-ai";

const KB_BASE_URL = "https://api.futureagi.com/model-hub/knowledge-base/";
const KB_LIST_URL = "https://api.futureagi.com/model-hub/knowledge-base/list/";
const KB_CACHE_PATH = path.join(process.cwd(), ".data", "future-agi-kb.json");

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

function readCachedKbId(): string {
  try {
    const data = JSON.parse(fs.readFileSync(KB_CACHE_PATH, "utf-8"));
    return typeof data?.kbId === "string" ? data.kbId : "";
  } catch {
    return "";
  }
}

function writeCachedKbId(kbId: string, kbName: string) {
  try {
    fs.mkdirSync(path.dirname(KB_CACHE_PATH), { recursive: true });
    fs.writeFileSync(
      KB_CACHE_PATH,
      JSON.stringify({ kbId, kbName, updatedAt: new Date().toISOString() }, null, 2),
      "utf-8"
    );
  } catch {
    // Non-fatal
  }
}

async function ensureKbId(
  apiKey: string,
  secretKey: string,
  kbName: string
): Promise<string> {
  const fromEnv = getEnvLocal("FI_KB_ID");
  if (fromEnv) return fromEnv;

  const cached = readCachedKbId();
  if (cached) return cached;

  // Always check existing KBs on Future AGI first (crucial on Render where .data/ isn't persisted)
  try {
    const listRes = await fetch(
      `${KB_LIST_URL}?search=${encodeURIComponent(kbName)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-Api-Key": apiKey,
          "X-Secret-Key": secretKey,
        },
      }
    );
    if (listRes.ok) {
      const listData = await listRes.json().catch(() => ({}));
      const rows = listData?.result?.table_data;
      if (Array.isArray(rows) && rows.length > 0) {
        const exact =
          rows.find(
            (r: { name?: string }) =>
              (r.name ?? "").toLowerCase() === kbName.toLowerCase()
          ) ?? rows[0];
        if (exact?.id) {
          writeCachedKbId(String(exact.id), String(exact.name || kbName));
          return String(exact.id);
        }
      }
    }
  } catch {
    // Fall through to creation
  }

  const res = await fetch(KB_BASE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": apiKey,
      "X-Secret-Key": secretKey,
    },
    body: JSON.stringify({ name: kbName }),
  });

  if (!res.ok) {
    throw new Error(`Failed to create Future AGI KB (HTTP ${res.status})`);
  }

  const data = await res.json().catch(() => ({}));
  const kbId =
    data?.result?.kb_id || data?.result?.id || data?.kb_id || data?.id || "";
  if (!kbId) {
    throw new Error("Future AGI KB creation response missing kb_id");
  }

  writeCachedKbId(kbId, kbName);
  return kbId;
}

export interface FutureAgiKbUploadResult {
  ok: boolean;
  kbId?: string;
  kbName: string;
  status?: number;
  error?: string;
}

/**
 * Uploads a sanitized candidate resume to the Future AGI Knowledge Base
 * matching the official futureagi Python SDK (fi/kb/client.py):
 *   1. Resolve existing KB via GET /model-hub/knowledge-base/list/?search=<name>
 *      (or create via POST /model-hub/knowledge-base/ if missing)
 *   2. Upload/append file via PATCH /model-hub/knowledge-base/
 *      with multipart fields: kb_id, name, file
 */
export async function uploadResumeToFutureAgiKB({
  candidateId,
  candidateName,
  kitId,
  sanitizedText,
  originalFileName,
}: {
  candidateId: string;
  candidateName: string;
  kitId: string;
  sanitizedText: string;
  originalFileName?: string;
}): Promise<FutureAgiKbUploadResult> {
  const apiKey = getEnvLocal("FI_API_KEY");
  const secretKey = getEnvLocal("FI_SECRET_KEY");
  const kbName = getEnvLocal("FI_KB_NAME") || "vellum-candidate-resumes";

  if (!apiKey || !secretKey) {
    return {
      ok: false,
      kbName,
      error: "FI_API_KEY or FI_SECRET_KEY missing",
    };
  }

  const safeSlug = `${candidateId}-${(candidateName || "candidate")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)}`;
  const fileName = `${safeSlug}.txt`;
  const fileContent = [
    `Candidate: ${candidateName}`,
    `Candidate ID: ${candidateId}`,
    `Interview Kit: ${kitId}`,
    originalFileName ? `Source File: ${originalFileName}` : "",
    `Uploaded: ${new Date().toISOString()}`,
    "",
    "--- Sanitized Resume Content (PII-scrubbed) ---",
    sanitizedText,
  ]
    .filter((line) => line !== "")
    .join("\n");

  try {
    const kbId = await ensureKbId(apiKey, secretKey, kbName);

    const form = new FormData();
    form.append("kb_id", kbId);
    form.append("name", kbName);
    form.append(
      "file",
      new Blob([fileContent], { type: "text/plain" }),
      fileName
    );

    const res = await fetch(KB_BASE_URL, {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "X-Api-Key": apiKey,
        "X-Secret-Key": secretKey,
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        kbId,
        kbName,
        status: res.status,
        error: errText.slice(0, 240) || `HTTP ${res.status}`,
      };
    }

    const payload = await res.json().catch(() => ({}));
    if (
      payload?.status === false ||
      (Array.isArray(payload?.result?.not_uploaded) &&
        payload.result.not_uploaded.length > 0)
    ) {
      return {
        ok: false,
        kbId,
        kbName,
        status: res.status,
        error:
          payload?.result?.last_error ||
          payload?.detail ||
          "Future AGI rejected the uploaded file.",
      };
    }

    const uploadedFileIds: string[] = Array.isArray(payload?.result?.files)
      ? payload.result.files
      : [];

    const trace = createTraceContext();
    trace.recordStaticSpan("resume.kb_upload", "chain", "ok", {
      kb_id: kbId,
      kb_name: kbName,
      candidate_id: candidateId,
      kit_id: kitId,
      file_name: fileName,
      file_count: uploadedFileIds.length,
      chars: sanitizedText.length,
    });
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);

    return { ok: true, kbId, kbName, status: res.status };
  } catch (err) {
    return {
      ok: false,
      kbName,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

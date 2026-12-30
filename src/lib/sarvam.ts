import fs from "node:fs";
import path from "node:path";

export const SARVAM_BASE_URL = "https://api.sarvam.ai";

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

export function getSarvamConfigStatus() {
  const apiKey = getEnvLocal("SARVAM_API_KEY");
  return {
    configured: apiKey.length > 0,
    sttModel: getEnvLocal("SARVAM_STT_MODEL") || "saaras:v4",
    ttsModel: getEnvLocal("SARVAM_TTS_MODEL") || "bulbul:v3",
    speaker: getEnvLocal("SARVAM_TTS_SPEAKER") || "shubh",
    languageCode: getEnvLocal("SARVAM_LANGUAGE_CODE") || "en-IN",
  };
}

export interface SarvamSttResult {
  ok: boolean;
  configured: boolean;
  transcript?: string;
  languageCode?: string;
  latencyMs: number;
  error?: string;
}

export async function transcribeWithSarvam({
  audioBlob,
  fileName = "candidate-audio.webm",
  languageCode,
}: {
  audioBlob: Blob;
  fileName?: string;
  languageCode?: string;
}): Promise<SarvamSttResult> {
  const started = Date.now();
  const cfg = getSarvamConfigStatus();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      latencyMs: Date.now() - started,
      error: "Sarvam AI not configured. Add SARVAM_API_KEY to .env.local.",
    };
  }

  try {
    const form = new FormData();
    form.append("file", audioBlob, fileName);
    form.append("model", cfg.sttModel);
    form.append("language_code", languageCode || cfg.languageCode);
    form.append("mode", "transcribe");

    const res = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
      method: "POST",
      headers: {
        "api-subscription-key": getEnvLocal("SARVAM_API_KEY"),
      },
      body: form,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        latencyMs: Date.now() - started,
        error:
          data?.error?.message ||
          data?.detail ||
          `Sarvam STT returned HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      configured: true,
      transcript: typeof data?.transcript === "string" ? data.transcript : "",
      languageCode: data?.language_code || languageCode || cfg.languageCode,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "Sarvam STT network error",
    };
  }
}

export interface SarvamTtsResult {
  ok: boolean;
  configured: boolean;
  audioBase64?: string;
  mimeType?: string;
  model?: string;
  speaker?: string;
  latencyMs: number;
  error?: string;
}

export async function synthesizeWithSarvam({
  text,
  languageCode,
  speaker,
  pace = 1.0,
}: {
  text: string;
  languageCode?: string;
  speaker?: string;
  pace?: number;
}): Promise<SarvamTtsResult> {
  const started = Date.now();
  const cfg = getSarvamConfigStatus();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      latencyMs: Date.now() - started,
      error: "Sarvam AI not configured. Add SARVAM_API_KEY to .env.local.",
    };
  }

  try {
    const requestedSpeaker = speaker || cfg.speaker;
    const callTts = (spk: string) =>
      fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": getEnvLocal("SARVAM_API_KEY"),
        },
        body: JSON.stringify({
          text: text.slice(0, 2400),
          target_language_code: languageCode || cfg.languageCode,
          speaker: spk,
          model: cfg.ttsModel,
          pace,
        }),
      });

    let usedSpeaker = requestedSpeaker;
    let res = await callTts(requestedSpeaker);
    if (!res.ok && res.status === 400 && requestedSpeaker !== cfg.speaker) {
      usedSpeaker = cfg.speaker;
      res = await callTts(cfg.speaker);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        latencyMs: Date.now() - started,
        error:
          data?.error?.message ||
          data?.detail ||
          `Sarvam TTS returned HTTP ${res.status}`,
      };
    }

    const audioBase64 = Array.isArray(data?.audios) ? data.audios[0] : undefined;
    if (!audioBase64) {
      return {
        ok: false,
        configured: true,
        latencyMs: Date.now() - started,
        error: "Sarvam TTS response did not contain audio.",
      };
    }

    return {
      ok: true,
      configured: true,
      audioBase64,
      mimeType: "audio/wav",
      model: cfg.ttsModel,
      speaker: usedSpeaker,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "Sarvam TTS network error",
    };
  }
}

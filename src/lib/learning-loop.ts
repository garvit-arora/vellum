import fs from "node:fs";
import path from "node:path";
import { getMongoDb } from "./mongodb";
import { uploadResumeToFutureAgiKB } from "./future-agi-kb";
import { createTraceContext, forwardTraceToFutureAGI } from "./trace-ai";

const LEARNING_DIR = path.join(process.cwd(), ".data");
const LEARNING_PATH = path.join(LEARNING_DIR, "learning-loop.json");

export interface LearningSignal {
  id: string;
  kind: "code_eval" | "interview_eval";
  role: string;
  kitId: string;
  questionTitle?: string;
  scoreRatio: number; // 0.0 to 1.0
  weakAreas: string[];
  note: string;
  createdAt: string;
}

function readLocalSignals(): LearningSignal[] {
  try {
    const raw = fs.readFileSync(LEARNING_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSignals(list: LearningSignal[]) {
  fs.mkdirSync(LEARNING_DIR, { recursive: true });
  fs.writeFileSync(LEARNING_PATH, JSON.stringify(list.slice(0, 500), null, 2), "utf-8");
}

export async function recordLearningSignal(
  signal: Omit<LearningSignal, "id" | "createdAt">,
  syncToFutureAgiKb = false
): Promise<LearningSignal> {
  const entry: LearningSignal = {
    ...signal,
    id: `ls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  // 1. Persist locally
  const local = readLocalSignals();
  local.unshift(entry);
  writeLocalSignals(local);

  // 2. Persist in MongoDB when configured
  const db = await getMongoDb();
  if (db) {
    void db
      .collection<LearningSignal>("learning_signals")
      .insertOne({ ...entry })
      .catch(() => {});
  }

  // 3. Emit Future AGI traceAI learning span (non-blocking)
  const trace = createTraceContext();
  trace.recordStaticSpan("question.learning_feedback", "chain", "ok", {
    kind: entry.kind,
    role: entry.role,
    kit_id: entry.kitId,
    score_ratio: entry.scoreRatio,
    weak_areas: entry.weakAreas.join(" | ").slice(0, 200),
    question_title: entry.questionTitle || "",
  });
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  // 4. Sync anonymized learning note into Future AGI Knowledge Base for continuous improvement
  if (syncToFutureAgiKb && entry.note.trim().length > 20) {
    const anonymizedText = [
      `[Self-Improving Question Signal]`,
      `Type: ${entry.kind}`,
      `Role: ${entry.role}`,
      entry.questionTitle ? `Question: ${entry.questionTitle}` : "",
      `Score Ratio: ${Math.round(entry.scoreRatio * 100)}%`,
      entry.weakAreas.length > 0 ? `Observed Gaps: ${entry.weakAreas.join("; ")}` : "",
      `Calibration Note: ${entry.note}`,
    ]
      .filter(Boolean)
      .join("\n");

    void uploadResumeToFutureAgiKB({
      candidateId: `learning-${entry.id}`,
      candidateName: `Calibration-${entry.role}`,
      kitId: entry.kitId,
      sanitizedText: anonymizedText,
      originalFileName: `calibration-${entry.id}.txt`,
    });
  }

  return entry;
}

export async function getAllLearningSignals(): Promise<LearningSignal[]> {
  const db = await getMongoDb();
  if (db) {
    try {
      const docs = await db
        .collection<LearningSignal>("learning_signals")
        .find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();
      if (docs.length > 0) return docs;
    } catch {
      // Fall back to local
    }
  }
  return readLocalSignals();
}

export async function buildAdaptiveQuestionGuidance(role: string): Promise<{
  guidanceText: string;
  signalCount: number;
  avgScorePct: number | null;
  recentTitles: string[];
}> {
  const all = await getAllLearningSignals();
  const roleKey = role.toLowerCase().trim();
  const relevant = all.filter(
    (s) =>
      s.role.toLowerCase().includes(roleKey.split(" ")[0]) ||
      roleKey.includes(s.role.toLowerCase().split(" ")[0])
  );
  const pool = relevant.length >= 2 ? relevant : all.slice(0, 12);

  if (pool.length === 0) {
    return {
      guidanceText: "",
      signalCount: 0,
      avgScorePct: null,
      recentTitles: [],
    };
  }

  const avg =
    pool.reduce((acc, s) => acc + Math.max(0, Math.min(1, s.scoreRatio)), 0) /
    pool.length;
  const avgScorePct = Math.round(avg * 100);

  const weakCounts = new Map<string, number>();
  const recentTitles: string[] = [];
  for (const s of pool) {
    if (s.questionTitle && !recentTitles.includes(s.questionTitle)) {
      recentTitles.push(s.questionTitle);
    }
    for (const w of s.weakAreas) {
      const clean = w.trim().slice(0, 80);
      if (clean) weakCounts.set(clean, (weakCounts.get(clean) ?? 0) + 1);
    }
  }
  const topGaps = Array.from(weakCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);

  const difficultyDirective =
    avgScorePct >= 78
      ? "Recent candidates solved problems easily (avg " + avgScorePct + "%). INCREASE depth by adding a tighter complexity bound and one realistic concurrency/failure edge case."
      : avgScorePct <= 35
        ? "Recent candidates struggled (avg " + avgScorePct + "%). KEEP the problem challenging yet sharper, clearer, and include two concrete walkthrough examples."
        : "Recent candidates averaged " + avgScorePct + "%. Maintain strong medium-hard calibration with unambiguous constraints.";

  const gapDirective =
    topGaps.length > 0
      ? `Observed recurring candidate gaps to probe deliberately: ${topGaps.join("; ")}.`
      : "";

  const guidanceText = [
    `[Future AGI Closed-Loop Calibration (${pool.length} prior signals)]`,
    difficultyDirective,
    gapDirective,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    guidanceText,
    signalCount: pool.length,
    avgScorePct,
    recentTitles: recentTitles.slice(0, 8),
  };
}

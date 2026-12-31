import { promises as fs } from "fs";
import path from "path";
import crypto from "node:crypto";

export type SignalCategory =
  | "Outage & Scaling"
  | "AI & Models"
  | "Product & Infra"
  | "Leadership & Updates";

export interface RealWorldSignal {
  id: string;
  fingerprint: string;
  title: string;
  url: string;
  source: string;
  author?: string;
  summary: string;
  category: SignalCategory;
  tags: string[];
  publishedAt: string;
  collectedAt: string;
  points?: number;
  usedForKitIds: string[];
}

export interface AutoSynthesizedProblem {
  id: string;
  signalId: string;
  source: string;
  track: "DSA" | "System Design" | "Hybrid";
  title: string;
  prompt: string;
  constraint: string;
  createdAt: string;
}

export interface SignalArchiveData {
  version: 1;
  lastCollectedAt: string | null;
  lastAutoSynthesizedAt?: string | null;
  autoProblems?: AutoSynthesizedProblem[];
  signals: RealWorldSignal[];
}

export const SIGNAL_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

const ARCHIVE_DIR = path.join(process.cwd(), ".data");
const ARCHIVE_PATH = path.join(ARCHIVE_DIR, "signal-archive.json");

export function computeSignalFingerprint(title: string, url: string): string {
  const norm = `${title.toLowerCase().replace(/[^a-z0-9]/g, "")}|${url
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "")}`;
  return crypto.createHash("sha256").update(norm).digest("hex").slice(0, 16);
}

async function ensureArchive(): Promise<SignalArchiveData> {
  await fs.mkdir(ARCHIVE_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(ARCHIVE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as SignalArchiveData;
    if (parsed && Array.isArray(parsed.signals)) {
      return parsed;
    }
  } catch {
    // Initialize fresh archive
  }
  const initial: SignalArchiveData = {
    version: 1,
    lastCollectedAt: null,
    signals: [],
  };
  await writeSignalArchive(initial);
  return initial;
}

export async function readSignalArchive(): Promise<SignalArchiveData> {
  return ensureArchive();
}

export async function writeSignalArchive(data: SignalArchiveData): Promise<void> {
  await fs.mkdir(ARCHIVE_DIR, { recursive: true });
  const tmpPath = `${ARCHIVE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpPath, ARCHIVE_PATH);
}

export async function mergeCollectedSignals(
  incoming: RealWorldSignal[]
): Promise<{ addedCount: number; totalCount: number; archive: SignalArchiveData }> {
  const archive = await readSignalArchive();
  const existingFingerprints = new Set(archive.signals.map((s) => s.fingerprint));
  let addedCount = 0;

  for (const item of incoming) {
    if (!existingFingerprints.has(item.fingerprint)) {
      existingFingerprints.add(item.fingerprint);
      archive.signals.unshift(item);
      addedCount++;
    }
  }

  // Keep archive capped cleanly at 250 freshest signals
  archive.signals = archive.signals
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, 250);
  archive.lastCollectedAt = new Date().toISOString();

  await writeSignalArchive(archive);
  return { addedCount, totalCount: archive.signals.length, archive };
}

export async function saveAutoSynthesizedProblems(
  problems: AutoSynthesizedProblem[]
): Promise<SignalArchiveData> {
  const archive = await readSignalArchive();
  const existing = archive.autoProblems ?? [];
  const existingIds = new Set(existing.map((p) => p.signalId));
  const fresh = problems.filter((p) => !existingIds.has(p.signalId));
  archive.autoProblems = [...fresh, ...existing].slice(0, 24);
  archive.lastAutoSynthesizedAt = new Date().toISOString();
  await writeSignalArchive(archive);
  return archive;
}

export async function markSignalsUsed(signalIds: string[], kitId: string): Promise<void> {
  const archive = await readSignalArchive();
  const idSet = new Set(signalIds);
  let changed = false;
  for (const sig of archive.signals) {
    if (idSet.has(sig.id) && !sig.usedForKitIds.includes(kitId)) {
      sig.usedForKitIds.push(kitId);
      changed = true;
    }
  }
  if (changed) {
    await writeSignalArchive(archive);
  }
}

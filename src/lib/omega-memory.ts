import crypto from "node:crypto";
import { appendOmegaEntry, readStore, type OmegaMemoryEntry } from "./store";
import type { KitCategory } from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);
}

/** Creates 3-word shingle hashes for lightweight anti-memorization checks */
export function buildShingles(text: string): string[] {
  const tokens = tokenize(text);
  const set = new Set<string>();
  for (let i = 0; i <= tokens.length - 3; i++) {
    set.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
  }
  if (set.size === 0) {
    tokens.forEach((t) => set.add(t));
  }
  return Array.from(set).slice(0, 200);
}

export function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 1000) / 1000;
}

export interface OmegaCheckResult {
  memoryId: string;
  maxSimilarity: number;
  closestMatchTitle: string | null;
  priorCountChecked: number;
  isNovel: boolean;
  shingles: string[];
}

export async function checkOmegaNovelty(
  candidateText: string,
  noveltyThreshold = 0.55
): Promise<OmegaCheckResult> {
  const store = await readStore();
  const shingles = buildShingles(candidateText);
  let maxSimilarity = 0;
  let closestMatchTitle: string | null = null;

  for (const entry of store.omegaMemory) {
    const sim = jaccardSimilarity(shingles, entry.shinglesHash);
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
      closestMatchTitle = entry.title;
    }
  }

  return {
    memoryId: `omg-${crypto.randomBytes(4).toString("hex")}`,
    maxSimilarity,
    closestMatchTitle,
    priorCountChecked: store.omegaMemory.length,
    isNovel: maxSimilarity < noveltyThreshold,
    shingles,
  };
}

export async function persistOmegaMemory({
  memoryId,
  kitId,
  title,
  role,
  category,
  promptText,
  shingles,
}: {
  memoryId: string;
  kitId: string;
  title: string;
  role: string;
  category: KitCategory;
  promptText: string;
  shingles: string[];
}): Promise<OmegaMemoryEntry> {
  const entry: OmegaMemoryEntry = {
    memoryId,
    kitId,
    title,
    role,
    category,
    promptSnippet: promptText.slice(0, 220),
    shinglesHash: shingles,
    createdAt: new Date().toISOString(),
  };

  await appendOmegaEntry(entry);

  // Optional remote sync with future-agi/omega API if configured
  const omegaUrl = process.env.OMEGA_API_URL?.trim();
  const omegaKey = process.env.OMEGA_API_KEY?.trim();
  if (omegaUrl && omegaKey) {
    try {
      await fetch(omegaUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${omegaKey}`,
        },
        body: JSON.stringify(entry),
      });
    } catch {
      // Local Omega store remains authoritative
    }
  }

  return entry;
}

import crypto from "node:crypto";
import path from "node:path";
import { FileMemoryStore } from "@future-agi/omega-memory";
import { appendOmegaEntry, readStore, type OmegaMemoryEntry } from "./store";
import type { KitCategory } from "./types";

const OMEGA_MEMORY_FILE = path.join(process.cwd(), ".data", "omega-memory.json");

let _omegaStore: FileMemoryStore | null = null;
function getOfficialOmegaStore(): FileMemoryStore {
  if (!_omegaStore) {
    _omegaStore = new FileMemoryStore(OMEGA_MEMORY_FILE);
  }
  return _omegaStore;
}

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
  engine: "@future-agi/omega-memory";
}

export async function checkOmegaNovelty(
  candidateText: string,
  noveltyThreshold = 0.55
): Promise<OmegaCheckResult> {
  const store = await readStore();
  const shingles = buildShingles(candidateText);
  let maxSimilarity = 0;
  let closestMatchTitle: string | null = null;

  // 1. Check official @future-agi/omega-memory FileMemoryStore
  let omegaCount = 0;
  try {
    const official = getOfficialOmegaStore();
    const hits = await official.search({
      text: candidateText.slice(0, 500),
      scopes: ["global"],
      limit: 10,
    });
    omegaCount = hits.length;
    for (const hit of hits) {
      const hitShingles = buildShingles(hit.record.content);
      const sim = jaccardSimilarity(shingles, hitShingles);
      if (sim > maxSimilarity) {
        maxSimilarity = sim;
        const metaTitle = hit.record.metadata?.title;
        closestMatchTitle =
          typeof metaTitle === "string"
            ? metaTitle
            : hit.record.content.slice(0, 60);
      }
    }
  } catch {
    // Fall back smoothly to local shingle index
  }

  // 2. Also cross-check local Vellum index for complete coverage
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
    priorCountChecked: Math.max(omegaCount, store.omegaMemory.length),
    isNovel: maxSimilarity < noveltyThreshold,
    shingles,
    engine: "@future-agi/omega-memory",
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
  // Persist into official @future-agi/omega-memory FileMemoryStore (hash-chained audit log)
  try {
    const official = getOfficialOmegaStore();
    await official.put(
      {
        scope: "global",
        kind: "semantic",
        content: `[${category} · ${role}] ${title}\n${promptText.slice(0, 1200)}`,
        importance: 0.9,
        tags: [category.toLowerCase().replace(/\s+/g, "-"), "interview-question", kitId],
        metadata: {
          memoryId,
          kitId,
          title,
          role,
          category,
        },
      },
      { deduplicate: true }
    );
  } catch {
    // Still persist in local store index below
  }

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
  return appendOmegaEntry(entry);
}

export async function getOmegaMemoryStatus() {
  try {
    const official = getOfficialOmegaStore();
    const records = await official.list("global");
    return {
      ok: true,
      engine: "@future-agi/omega-memory",
      storagePath: ".data/omega-memory.json",
      recordCount: records.length,
      records: records.slice(0, 50).map((r) => ({
        id: r.id,
        kind: r.kind,
        importance: r.importance,
        tags: r.tags,
        metadata: r.metadata,
        preview: r.content.slice(0, 180),
        createdAt: r.createdAt,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      engine: "@future-agi/omega-memory",
      storagePath: ".data/omega-memory.json",
      recordCount: 0,
      records: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

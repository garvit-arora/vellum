import { promises as fs } from "fs";
import path from "path";
import { getMongoDb } from "./mongodb";
import type {
  InterviewKit,
  KitCategory,
  KitSection,
  OmegaStepName,
} from "./types";
export { OMEGA_STEPS, type OmegaStepName } from "./types";

export interface SandboxTestCase {
  name: string;
  input: unknown[];
  expected: unknown;
  isEdgeCase?: boolean;
}

export interface SandboxTestResult {
  name: string;
  input: unknown[];
  expected: unknown;
  actual?: unknown;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface SandboxRunReport {
  mode: "vm" | "docker";
  passedCount: number;
  failedCount: number;
  totalCount: number;
  allPassed: boolean;
  results: SandboxTestResult[];
  executedAt: string;
}

export interface GeneratedQuestion {
  id: string;
  title: string;
  category: KitCategory;
  role: string;
  promptMarkdown: string;
  constraints: string[];
  failureModeSeeds: string[];
  functionName: string;
  starterCode: string;
  referenceSolution: string;
  testCases: SandboxTestCase[];
  rubric: {
    criterion: string;
    weight: number;
    evidenceSource: string;
  }[];
  source: "azure_openai";
  model?: string;
  createdAt: string;
}

export interface GateCheckResult {
  gate: "novelty" | "solvability" | "faithfulness" | "fairness_pii";
  status: "passed" | "blocked";
  summary: string;
  metrics: Record<string, string | number | boolean>;
  findings: string[];
}

export interface TraceSpanRecord {
  spanId: string;
  traceId: string;
  parentSpanId?: string;
  name: string;
  component: string;
  status: "ok" | "error" | "blocked";
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  attributes: Record<string, string | number | boolean | null>;
  error?: string;
}

export type PipelineExecutionStatus =
  | "running"
  | "paused"
  | "failed"
  | "completed";

export interface TraceRunRecord {
  runId: string;
  traceId: string;
  kitId: string;
  kitTitle: string;
  kind: "generation" | "sandbox_eval" | "rubric_grading";
  status: "verified" | "blocked" | "error";
  createdAt: string;
  spans: TraceSpanRecord[];
  // Track 01 durable checkpoint fields
  pipelineStatus?: PipelineExecutionStatus;
  lastCompletedStep?: number;
  stateHash?: string;
  stopRequested?: boolean;
  resumedFromStep?: number | null;
  skippedSteps?: OmegaStepName[];
  checkpointData?: Record<string, unknown>;
  inputPayload?: {
    title: string;
    role: string;
    category: KitCategory;
    jobDescription?: string;
    failureModeSeeds?: string[];
  };
  updatedAt?: string;
  sandboxReport?: SandboxRunReport;
  gates?: GateCheckResult[];
  omegaCheck?: {
    memoryId: string;
    maxSimilarity: number;
    closestMatchTitle: string | null;
    priorCountChecked: number;
    isNovel: boolean;
  };
  rubricEvaluation?: {
    criteria: {
      criterion: string;
      weight: number;
      score: number | null;
      evidenceQuote: string;
      rationale: string;
    }[];
    overallSummary: string;
    source: "azure_openai";
    evaluatedAt: string;
  };
  forwardedToFutureAGI: boolean;
}

export interface OmegaMemoryEntry {
  memoryId: string;
  kitId: string;
  title: string;
  role: string;
  category: KitCategory;
  promptSnippet: string;
  shinglesHash: string[];
  createdAt: string;
}

export interface StoredKit extends InterviewKit {
  question?: GeneratedQuestion;
  gates?: GateCheckResult[];
  sandboxReport?: SandboxRunReport;
  createdAt: string;
}

export interface VellumStoreData {
  version: 1;
  kits: StoredKit[];
  runs: TraceRunRecord[];
  omegaMemory: OmegaMemoryEntry[];
}

const STORE_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(STORE_DIR, "vellum-store.json");

const SEED_KITS: StoredKit[] = [
  {
    id: "kit-dist-scheduler",
    title: "Distributed Job Scheduler",
    role: "Senior Backend Engineer",
    category: "System Design",
    section: "last_updates" as KitSection,
    updatedLabel: "Template ready",
    owner: "Hiring Pipeline",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Split-brain leader election under network partition",
      "At-least-once delivery with non-idempotent workers",
      "Clock skew breaking delayed-queue leasing",
    ],
    description:
      "Blueprint seeded with failure-mode constraints inspired by ai-system-design-guide. Generate via Azure OpenAI and verify with Future AGI gates before publishing.",
    createdAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "kit-streaming-median",
    title: "Windowed Telemetry Aggregation",
    role: "Systems & Data Engineer",
    category: "DSA",
    section: "last_updates" as KitSection,
    updatedLabel: "Template ready",
    owner: "Hiring Pipeline",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    description:
      "Blueprint for novel algorithmic prompt generation with edge-case test synthesis and isolated sandbox verification.",
    createdAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "kit-rag-eval-gate",
    title: "Retrieval Citation Verifier",
    role: "AI Software Engineer",
    category: "Hybrid",
    section: "shared" as KitSection,
    updatedLabel: "Template ready",
    owner: "AI Platform Team",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Stale vector index returning revoked policy docs",
      "High-recall chunking diluting faithfulness checks",
    ],
    description:
      "Hybrid interview blueprint combining coding verification (Monaco) and architecture tradeoffs (Excalidraw).",
    createdAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "kit-rate-limiter",
    title: "Adaptive Multi-Tenant Limiter",
    role: "Platform Engineer",
    category: "System Design",
    section: "saved" as KitSection,
    updatedLabel: "Template ready",
    owner: "Core Infra",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Hot-key contention on Redis token bucket",
      "Noisy-neighbor burst starving control plane",
    ],
    description:
      "Saved system design blueprint seeded with multi-tenant failure modes.",
    createdAt: "2026-12-30T00:00:00.000Z",
  },
];

async function ensureStore(): Promise<VellumStoreData> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as VellumStoreData;
    if (parsed && Array.isArray(parsed.kits) && Array.isArray(parsed.runs)) {
      return parsed;
    }
  } catch {
    // Initialize fresh store
  }
  const initial: VellumStoreData = {
    version: 1,
    kits: SEED_KITS,
    runs: [],
    omegaMemory: [],
  };
  await writeStore(initial);
  return initial;
}

export async function readStore(): Promise<VellumStoreData> {
  return ensureStore();
}

export async function writeStore(data: VellumStoreData): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpPath, STORE_PATH);
}

export async function upsertKit(kit: StoredKit): Promise<StoredKit> {
  const store = await readStore();
  const idx = store.kits.findIndex((k) => k.id === kit.id);
  if (idx >= 0) {
    store.kits[idx] = kit;
  } else {
    store.kits.unshift(kit);
  }
  await writeStore(store);

  const db = await getMongoDb();
  if (db) {
    try {
      await db
        .collection<StoredKit>("omega_kits")
        .updateOne({ id: kit.id }, { $set: kit }, { upsert: true });
    } catch {
      // Fallback already persisted locally
    }
  }
  return kit;
}

export async function getKitById(id: string): Promise<StoredKit | null> {
  const db = await getMongoDb();
  if (db) {
    try {
      const doc = await db.collection<StoredKit>("omega_kits").findOne({ id });
      if (doc) return doc;
    } catch {
      // Fall back to local store
    }
  }
  const store = await readStore();
  return store.kits.find((k) => k.id === id) ?? null;
}

export async function saveRun(run: TraceRunRecord): Promise<TraceRunRecord> {
  const store = await readStore();
  const idx = store.runs.findIndex((r) => r.runId === run.runId);
  if (idx >= 0) {
    store.runs[idx] = run;
  } else {
    store.runs.unshift(run);
  }
  await writeStore(store);

  const db = await getMongoDb();
  if (db) {
    try {
      await db
        .collection<TraceRunRecord>("omega_runs")
        .updateOne({ runId: run.runId }, { $set: run }, { upsert: true });
    } catch {
      // Fallback already persisted locally
    }
  }
  return run;
}

export async function getRunById(runId: string): Promise<TraceRunRecord | null> {
  const db = await getMongoDb();
  if (db) {
    try {
      const doc = await db
        .collection<TraceRunRecord>("omega_runs")
        .findOne({ runId });
      if (doc) return doc;
    } catch {
      // Fall back to local store
    }
  }
  const store = await readStore();
  return store.runs.find((r) => r.runId === runId) ?? null;
}

export async function readStoreWithMongo(): Promise<VellumStoreData> {
  const local = await readStore();
  const db = await getMongoDb();
  if (!db) return local;
  try {
    const [mongoRuns, mongoKits] = await Promise.all([
      db
        .collection<TraceRunRecord>("omega_runs")
        .find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      db.collection<StoredKit>("omega_kits").find({}).limit(100).toArray(),
    ]);
    const runMap = new Map<string, TraceRunRecord>();
    for (const r of local.runs) runMap.set(r.runId, r);
    for (const r of mongoRuns) runMap.set(r.runId, r);
    const kitMap = new Map<string, StoredKit>();
    for (const k of local.kits) kitMap.set(k.id, k);
    for (const k of mongoKits) kitMap.set(k.id, k);
    return {
      ...local,
      runs: Array.from(runMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      kits: Array.from(kitMap.values()),
    };
  } catch {
    return local;
  }
}

export async function appendOmegaEntry(
  entry: OmegaMemoryEntry
): Promise<OmegaMemoryEntry> {
  const store = await readStore();
  store.omegaMemory.unshift(entry);
  await writeStore(store);
  return entry;
}

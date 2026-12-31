import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getMongoDb } from "./mongodb";

const WF_DIR = path.join(process.cwd(), ".data");
const WF_PATH = path.join(WF_DIR, "workflows.json");

export interface WorkflowRunLog {
  runId: string;
  at: string;
  source: string;
  checkedCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  sampleEmails: string[];
}

export interface WorkflowRecord {
  id: string;
  name: string;
  active: boolean;
  kitId: string;
  roleTitle: string;
  sourceType: "google_sheet" | "excel_csv";
  sheetUrl?: string;
  lastSyncedAt?: string;
  sentEmails: string[];
  runs: WorkflowRunLog[];
  createdAt: string;
  updatedAt: string;
}

function readLocal(): WorkflowRecord[] {
  try {
    const raw = fs.readFileSync(WF_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list: WorkflowRecord[]) {
  fs.mkdirSync(WF_DIR, { recursive: true });
  fs.writeFileSync(WF_PATH, JSON.stringify(list.slice(0, 100), null, 2), "utf-8");
}

export async function listWorkflows(): Promise<WorkflowRecord[]> {
  const db = await getMongoDb();
  if (db) {
    try {
      const docs = await db
        .collection<WorkflowRecord>("workflows")
        .find({})
        .sort({ updatedAt: -1 })
        .toArray();
      if (docs.length > 0) return docs;
    } catch {
      // Fallback
    }
  }
  return readLocal();
}

export async function getWorkflowById(id: string): Promise<WorkflowRecord | null> {
  const db = await getMongoDb();
  if (db) {
    try {
      const doc = await db.collection<WorkflowRecord>("workflows").findOne({ id });
      if (doc) return doc;
    } catch {
      // Fallback
    }
  }
  return readLocal().find((w) => w.id === id) ?? null;
}

export async function saveWorkflow(wf: WorkflowRecord): Promise<WorkflowRecord> {
  const now = new Date().toISOString();
  const next: WorkflowRecord = {
    ...wf,
    id: wf.id || `wf-${crypto.randomBytes(4).toString("hex")}`,
    updatedAt: now,
    createdAt: wf.createdAt || now,
  };

  const list = readLocal();
  const idx = list.findIndex((w) => w.id === next.id);
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  writeLocal(list);

  const db = await getMongoDb();
  if (db) {
    try {
      await db
        .collection<WorkflowRecord>("workflows")
        .updateOne({ id: next.id }, { $set: next }, { upsert: true });
    } catch {
      // Local store remains updated
    }
  }

  return next;
}

/**
 * Converts a standard Google Sheets share URL into a direct CSV export URL:
 *   https://docs.google.com/spreadsheets/d/<ID>/edit#gid=<GID>
 *   -> https://docs.google.com/spreadsheets/d/<ID>/export?format=csv&gid=<GID>
 */
export function toGoogleSheetCsvUrl(inputUrl: string): string | null {
  const trimmed = inputUrl.trim();
  if (!trimmed) return null;
  if (trimmed.includes("/export?format=csv") || trimmed.endsWith(".csv")) {
    return trimmed;
  }
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return null;
  const gidMatch = trimmed.match(/gid=([0-9]+)/);
  const gid = gidMatch ? gidMatch[1] : "0";
  return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv&gid=${gid}`;
}

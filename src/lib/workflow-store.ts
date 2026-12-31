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

export type ScheduleUnit = "hours" | "days" | "weeks" | "months";

export interface WorkflowRecord {
  id: string;
  name: string;
  active: boolean;
  kitId: string;
  roleTitle: string;
  sourceType: "google_sheet" | "excel_csv" | "vellum_form";
  sheetUrl?: string;
  formId?: string;
  scheduleValue?: number;
  scheduleUnit?: ScheduleUnit;
  nextRunAt?: string;
  lastSyncedAt?: string;
  sentEmails: string[];
  runs: WorkflowRunLog[];
  createdAt: string;
  updatedAt: string;
}

export function computeNextRunAt(
  value = 1,
  unit: ScheduleUnit = "hours",
  fromMs = Date.now()
): string {
  const safeVal = Math.max(1, Math.min(365, Math.round(value)));
  const unitMs: Record<ScheduleUnit, number> = {
    hours: 3_600_000,
    days: 86_400_000,
    weeks: 7 * 86_400_000,
    months: 30 * 86_400_000,
  };
  return new Date(fromMs + safeVal * unitMs[unit]).toISOString();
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
 * Builds candidate CSV download URLs for a Google Sheet link (handles Google Forms
 * sheets, custom tabs/gids, and share links cleanly).
 */
export function getGoogleSheetCsvUrls(inputUrl: string): string[] {
  const trimmed = inputUrl.trim();
  if (!trimmed) return [];
  if (trimmed.includes("/export?format=csv") || trimmed.includes("tqx=out:csv") || trimmed.endsWith(".csv")) {
    return [trimmed];
  }
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return [];
  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
  const gid = gidMatch ? gidMatch[1] : "";

  const urls: string[] = [];
  if (gid) {
    urls.push(`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}`);
    urls.push(`https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`);
  }
  urls.push(`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`);
  urls.push(`https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`);
  return Array.from(new Set(urls));
}

export function toGoogleSheetCsvUrl(inputUrl: string): string | null {
  const list = getGoogleSheetCsvUrls(inputUrl);
  return list[0] ?? null;
}

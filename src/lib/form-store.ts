import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getMongoDb } from "./mongodb";

const FORMS_DIR = path.join(process.cwd(), ".data");
const FORMS_PATH = path.join(FORMS_DIR, "job-forms.json");

export type FormBlockType =
  | "short_text"
  | "long_text"
  | "multiple_choice"
  | "checkboxes"
  | "dropdown"
  | "number"
  | "email"
  | "link"
  | "date"
  | "rating"
  | "heading1"
  | "heading2"
  | "text"
  | "divider";

export interface FormBlock {
  id: string;
  type: FormBlockType;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface FormSubmissionRecord {
  id: string;
  formId: string;
  name: string;
  email: string;
  linkedin?: string;
  github?: string;
  experience?: string;
  preferredDate?: string;
  answers?: Record<string, string | string[] | number>;
  inviteSent: boolean;
  submittedAt: string;
}

export interface JobFormRecord {
  id: string;
  headlinePrefix: string;
  headlineAccent: string;
  kitId: string;
  roleName: string;
  companyName: string;
  description: string;
  autoSendInvite: boolean;
  askLinkedin: boolean;
  askGithub: boolean;
  askExperience: boolean;
  askDate: boolean;
  blocks?: FormBlock[];
  submissions: FormSubmissionRecord[];
  createdAt: string;
  updatedAt: string;
}

export function defaultFormBlocks(): FormBlock[] {
  return [
    {
      id: "blk-name",
      type: "short_text",
      label: "Full name",
      placeholder: "Enter your full name",
      required: true,
    },
    {
      id: "blk-email",
      type: "email",
      label: "Email",
      placeholder: "you@example.com",
      required: true,
    },
    {
      id: "blk-linkedin",
      type: "link",
      label: "LinkedIn",
      placeholder: "linkedin.com/in/your-profile",
      required: false,
    },
    {
      id: "blk-exp",
      type: "long_text",
      label: "Tell us about a technical project you built",
      placeholder: "Architecture, scale, trade-offs, and your role...",
      required: false,
    },
    {
      id: "blk-date",
      type: "date",
      label: "Preferred interview date",
      required: false,
    },
  ];
}

function readLocal(): JobFormRecord[] {
  try {
    const raw = fs.readFileSync(FORMS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list: JobFormRecord[]) {
  fs.mkdirSync(FORMS_DIR, { recursive: true });
  fs.writeFileSync(FORMS_PATH, JSON.stringify(list.slice(0, 100), null, 2), "utf-8");
}

export async function listJobForms(): Promise<JobFormRecord[]> {
  const db = await getMongoDb();
  if (db) {
    try {
      const docs = await db
        .collection<JobFormRecord>("job_forms")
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

export async function getJobFormById(id: string): Promise<JobFormRecord | null> {
  const db = await getMongoDb();
  if (db) {
    try {
      const doc = await db.collection<JobFormRecord>("job_forms").findOne({ id });
      if (doc) return doc;
    } catch {
      // Fallback
    }
  }
  return readLocal().find((f) => f.id === id) ?? null;
}

export async function saveJobForm(form: JobFormRecord): Promise<JobFormRecord> {
  const now = new Date().toISOString();
  const next: JobFormRecord = {
    ...form,
    id: form.id || `frm-${crypto.randomBytes(4).toString("hex")}`,
    updatedAt: now,
    createdAt: form.createdAt || now,
  };

  const list = readLocal();
  const idx = list.findIndex((f) => f.id === next.id);
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  writeLocal(list);

  const db = await getMongoDb();
  if (db) {
    try {
      await db
        .collection<JobFormRecord>("job_forms")
        .updateOne({ id: next.id }, { $set: next }, { upsert: true });
    } catch {
      // Local store remains updated
    }
  }

  return next;
}

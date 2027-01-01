import { promises as fs } from "fs";
import path from "path";
import crypto from "node:crypto";

export interface CandidateProfile {
  candidateId: string;
  kitId: string;
  name: string;
  email: string;
  linkedin?: string;
  github?: string;
  about?: string;
  resumeFileName?: string;
  resumeText: string;
  resumeChunks?: string[];
  extractedSkills: string[];
  extractedHighlights: string[];
  createdAt: string;
}

export interface BehaviorEvent {
  eventId: string;
  kitId: string;
  candidateId?: string;
  type:
    | "answer"
    | "warning_fullscreen"
    | "warning_tab_switch"
    | "warning_multi_display"
    | "warning_camera_off"
    | "warning_off_screen"
    | "warning_dual_voice"
    | "warning_multi_face"
    | "warning_gaze_away"
    | "warning_copy_paste"
    | "warning_devtools"
    | "warning_virtual_device"
    | "warning_screenshare_stopped"
    | "warning_typing_anomaly"
    | "interview_terminated_warnings"
    | "interview_completed";
  detail: string;
  warningCount?: number;
  timestamp: string;
}

export interface RecruiterProfile {
  companyName: string;
  brandName?: string;
  recruiterName: string;
  recruiterEmail?: string;
  recruiterRole: string;
  teamSize: string;
  hiringFocus: string;
  fairnessAccepted: boolean;
  updatedAt: string;
}

interface PeopleStoreData {
  version: 1;
  recruiter: RecruiterProfile | null;
  candidates: CandidateProfile[];
  events: BehaviorEvent[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PEOPLE_PATH = path.join(DATA_DIR, "people-store.json");

async function ensurePeopleStore(): Promise<PeopleStoreData> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(PEOPLE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as PeopleStoreData;
    if (parsed && Array.isArray(parsed.candidates) && Array.isArray(parsed.events)) {
      return parsed;
    }
  } catch {
    // Initialize fresh
  }
  const initial: PeopleStoreData = {
    version: 1,
    recruiter: null,
    candidates: [],
    events: [],
  };
  await writePeopleStore(initial);
  return initial;
}

let _writeChain: Promise<void> = Promise.resolve();

function enqueuePeopleWrite(task: () => Promise<void>): Promise<void> {
  const next = _writeChain.then(task, task);
  _writeChain = next.catch(() => {});
  return next;
}

async function writePeopleStore(data: PeopleStoreData): Promise<void> {
  await enqueuePeopleWrite(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${PEOPLE_PATH}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");
    await fs.rename(tmp, PEOPLE_PATH);
  });
}

export async function getCandidateForSession({
  kitId,
  candidateId,
  candidateEmail,
}: {
  kitId: string;
  candidateId?: string;
  candidateEmail?: string;
}): Promise<CandidateProfile | null> {
  const store = await ensurePeopleStore();
  if (candidateId) {
    const exact = store.candidates.find((c) => c.candidateId === candidateId);
    if (exact) return exact;
  }
  if (candidateEmail) {
    const emailNorm = candidateEmail.trim().toLowerCase();
    const byEmail = store.candidates.find(
      (c) => c.kitId === kitId && c.email.trim().toLowerCase() === emailNorm
    );
    if (byEmail) return byEmail;
  }
  return store.candidates.find((c) => c.kitId === kitId) ?? null;
}

export async function saveCandidateProfile(
  profile: Omit<CandidateProfile, "candidateId" | "createdAt">
): Promise<CandidateProfile> {
  const store = await ensurePeopleStore();
  const entry: CandidateProfile = {
    ...profile,
    candidateId: `cand-${crypto.randomBytes(4).toString("hex")}`,
    createdAt: new Date().toISOString(),
  };
  store.candidates.unshift(entry);
  store.candidates = store.candidates.slice(0, 200);
  await writePeopleStore(store);
  return entry;
}

export async function getLatestCandidateForKit(
  kitId: string
): Promise<CandidateProfile | null> {
  const store = await ensurePeopleStore();
  return store.candidates.find((c) => c.kitId === kitId) ?? null;
}

export async function appendBehaviorEvent(
  ev: Omit<BehaviorEvent, "eventId" | "timestamp">
): Promise<BehaviorEvent> {
  const store = await ensurePeopleStore();
  const entry: BehaviorEvent = {
    ...ev,
    eventId: `evt-${crypto.randomBytes(4).toString("hex")}`,
    timestamp: new Date().toISOString(),
  };
  store.events.unshift(entry);
  store.events = store.events.slice(0, 1000);
  await writePeopleStore(store);
  return entry;
}

export async function saveRecruiterProfile(
  profile: Omit<RecruiterProfile, "updatedAt">
): Promise<RecruiterProfile> {
  const store = await ensurePeopleStore();
  const entry: RecruiterProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  store.recruiter = entry;
  await writePeopleStore(store);
  return entry;
}

export async function readPeopleStore(): Promise<PeopleStoreData> {
  return ensurePeopleStore();
}

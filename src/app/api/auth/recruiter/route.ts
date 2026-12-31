import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMongoDb } from "@/lib/mongodb";

const AUTH_DIR = path.join(process.cwd(), ".data");
const AUTH_PATH = path.join(AUTH_DIR, "recruiters-auth.json");

interface RecruiterAuthRecord {
  email: string;
  passwordHash: string;
  salt: string;
  name?: string;
  company?: string;
  companyWebsite?: string;
  linkedin?: string;
  onboarded: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

function readLocalStore(): RecruiterAuthRecord[] {
  try {
    const raw = fs.readFileSync(AUTH_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalStore(list: RecruiterAuthRecord[]) {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(AUTH_PATH, JSON.stringify(list, null, 2), "utf-8");
}

async function findByEmail(email: string): Promise<RecruiterAuthRecord | null> {
  const db = await getMongoDb();
  if (db) {
    const doc = await db.collection<RecruiterAuthRecord>("recruiters").findOne({ email });
    if (doc) return doc;
  }
  return readLocalStore().find((r) => r.email === email) ?? null;
}

async function upsertAccount(record: RecruiterAuthRecord): Promise<"mongodb" | "local"> {
  // Always persist locally so accounts survive transient MongoDB blips / cold starts
  const list = readLocalStore();
  const idx = list.findIndex((r) => r.email === record.email);
  if (idx >= 0) list[idx] = record;
  else list.push(record);
  writeLocalStore(list);

  const db = await getMongoDb();
  if (db) {
    await db
      .collection<RecruiterAuthRecord>("recruiters")
      .updateOne({ email: record.email }, { $set: record }, { upsert: true });
    return "mongodb";
  }
  return "local";
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const computed = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

const AuthSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("check"),
    email: z.string().email().max(160),
  }),
  z.object({
    action: z.literal("register"),
    email: z.string().email().max(160),
    password: z.string().min(6, "Password must be at least 6 characters.").max(128),
  }),
  z.object({
    action: z.literal("login"),
    email: z.string().email().max(160),
    password: z.string().min(1, "Password is required.").max(128),
  }),
  z.object({
    action: z.literal("mark_onboarded"),
    email: z.string().email().max(160),
    name: z.string().max(120).optional(),
    company: z.string().max(140).optional(),
    companyWebsite: z.string().max(240).optional(),
    linkedin: z.string().max(240).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = AuthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Invalid auth request." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await findByEmail(email);

  if (parsed.data.action === "check") {
    return NextResponse.json({
      ok: true,
      exists: Boolean(existing),
      onboarded: existing?.onboarded ?? false,
      name: existing?.name ?? null,
    });
  }

  if (parsed.data.action === "register") {
    if (existing) {
      return NextResponse.json(
        { ok: false, error: "This work email is already registered. Please sign in." },
        { status: 409 }
      );
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const storage = await upsertAccount({
      email,
      salt,
      passwordHash: hashPassword(parsed.data.password, salt),
      onboarded: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    });
    return NextResponse.json({
      ok: true,
      email,
      onboarded: false,
      storage,
    });
  }

  if (parsed.data.action === "login") {
    if (!existing) {
      return NextResponse.json(
        { ok: false, error: "No account found for this email." },
        { status: 404 }
      );
    }
    if (!verifyPassword(parsed.data.password, existing.salt, existing.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: "Incorrect password. Please try again." },
        { status: 401 }
      );
    }
    const storage = await upsertAccount({
      ...existing,
      lastLoginAt: new Date().toISOString(),
    });
    return NextResponse.json({
      ok: true,
      email: existing.email,
      name: existing.name ?? null,
      company: existing.company ?? null,
      companyWebsite: existing.companyWebsite ?? null,
      linkedin: existing.linkedin ?? null,
      onboarded: existing.onboarded,
      storage,
    });
  }

  // mark_onboarded
  if (existing) {
    await upsertAccount({
      ...existing,
      onboarded: true,
      name: parsed.data.name || existing.name,
      company: parsed.data.company || existing.company,
      companyWebsite: parsed.data.companyWebsite || existing.companyWebsite,
      linkedin: parsed.data.linkedin || existing.linkedin,
      lastLoginAt: new Date().toISOString(),
    });
  }
  return NextResponse.json({ ok: true, onboarded: true });
}

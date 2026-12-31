import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const AUTH_DIR = path.join(process.cwd(), ".data");
const AUTH_PATH = path.join(AUTH_DIR, "recruiters-auth.json");

interface RecruiterAuthRecord {
  email: string;
  passwordHash: string;
  salt: string;
  name?: string;
  onboarded: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

function readAuthStore(): RecruiterAuthRecord[] {
  try {
    const raw = fs.readFileSync(AUTH_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAuthStore(list: RecruiterAuthRecord[]) {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(AUTH_PATH, JSON.stringify(list, null, 2), "utf-8");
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
  const list = readAuthStore();
  const idx = list.findIndex((r) => r.email === email);

  if (parsed.data.action === "check") {
    return NextResponse.json({
      ok: true,
      exists: idx >= 0,
      onboarded: idx >= 0 ? list[idx].onboarded : false,
      name: idx >= 0 ? list[idx].name ?? null : null,
    });
  }

  if (parsed.data.action === "register") {
    if (idx >= 0) {
      return NextResponse.json(
        { ok: false, error: "This work email is already registered. Please sign in." },
        { status: 409 }
      );
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const record: RecruiterAuthRecord = {
      email,
      salt,
      passwordHash: hashPassword(parsed.data.password, salt),
      onboarded: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    list.push(record);
    writeAuthStore(list);
    return NextResponse.json({
      ok: true,
      email,
      onboarded: false,
    });
  }

  if (parsed.data.action === "login") {
    if (idx < 0) {
      return NextResponse.json(
        { ok: false, error: "No account found for this email." },
        { status: 404 }
      );
    }
    const rec = list[idx];
    if (!verifyPassword(parsed.data.password, rec.salt, rec.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: "Incorrect password. Please try again." },
        { status: 401 }
      );
    }
    list[idx] = { ...rec, lastLoginAt: new Date().toISOString() };
    writeAuthStore(list);
    return NextResponse.json({
      ok: true,
      email: rec.email,
      name: rec.name ?? null,
      onboarded: rec.onboarded,
    });
  }

  // mark_onboarded
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      onboarded: true,
      name: parsed.data.name || list[idx].name,
      lastLoginAt: new Date().toISOString(),
    };
    writeAuthStore(list);
  }
  return NextResponse.json({ ok: true, onboarded: true });
}

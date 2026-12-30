import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getKitById } from "@/lib/store";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";

const TOKENS_DIR = path.join(process.cwd(), ".data");
const TOKENS_PATH = path.join(TOKENS_DIR, "invite-tokens.json");

export interface InviteTokenRecord {
  token: string;
  kitId: string;
  candidateName: string;
  candidateEmail: string;
  round: number;
  createdAt: string;
  expired?: boolean;
  endedAt?: string;
  endReason?: string;
}

function getEnvValue(name: string): string {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === name) {
        return m[2].replace(/^["']|["']$/g, "").trim();
      }
    }
  } catch {
    // Fallback to process.env
  }
  return process.env[name]?.trim() ?? "";
}

function saveInviteToken(record: InviteTokenRecord) {
  fs.mkdirSync(TOKENS_DIR, { recursive: true });
  let list: InviteTokenRecord[] = [];
  try {
    list = JSON.parse(fs.readFileSync(TOKENS_PATH, "utf-8"));
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  list.unshift(record);
  list = list.slice(0, 500);
  fs.writeFileSync(TOKENS_PATH, JSON.stringify(list, null, 2), "utf-8");
}

const InviteSchema = z.object({
  kitId: z.string().min(1),
  candidateName: z.string().min(1).max(120),
  candidateEmail: z.string().email().max(160),
  round: z.number().int().min(1).max(4).optional(),
  origin: z.string().url().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Please provide a valid candidate name and email." },
      { status: 400 }
    );
  }

  const { kitId, candidateName, candidateEmail, round = 1 } = parsed.data;
  const origin =
    parsed.data.origin ||
    req.headers.get("origin") ||
    "http://localhost:3000";

  const storedKit = await getKitById(kitId);
  const bankKit = EXPANDED_ROLE_KITS.find((k) => k.id === kitId);
  const kitTitle = storedKit?.title || bankKit?.title || "Technical Interview";
  const kitRole = storedKit?.role || bankKit?.role || "Software Engineer";

  // Unique token bound strictly to this candidate's email + kitId + round
  const token = `tok-${crypto.randomBytes(12).toString("hex")}`;
  saveInviteToken({
    token,
    kitId,
    candidateName: candidateName.trim(),
    candidateEmail: candidateEmail.trim().toLowerCase(),
    round,
    createdAt: new Date().toISOString(),
  });

  const inviteUrl = `${origin.replace(/\/+$/, "")}/room/${encodeURIComponent(
    kitId
  )}/prep?token=${encodeURIComponent(token)}`;

  const resendKey = getEnvValue("RESEND_API_KEY");
  const fromEmail =
    getEnvValue("RESEND_FROM_EMAIL") || "onboarding@resend.dev";

  if (!resendKey) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        token,
        inviteUrl,
        error:
          "RESEND_API_KEY is not set in .env.local yet. Unique link generated — copy it below.",
      },
      { status: 503 }
    );
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px; color: #191919; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px;">
      <p style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #2383e2; font-weight: 600; margin: 0 0 8px;">Round ${round} Invitation</p>
      <h1 style="font-size: 24px; line-height: 1.3; margin: 0 0 12px;">You have been accepted for Round ${round}</h1>
      <p style="font-size: 15px; line-height: 1.6; color: #4b5563; margin: 0 0 20px;">
        Hi ${candidateName},<br/><br/>
        Congratulations! You have been selected for <strong>Round ${round}</strong> of the <strong>${kitRole}</strong> track (<strong>${kitTitle}</strong>). This invite link is uniquely bound to <strong>${candidateEmail}</strong>.
      </p>
      <a href="${inviteUrl}" style="display: inline-block; background: #2383e2; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 15px;">
        Join Interview Call →
      </a>
      <p style="font-size: 12px; color: #9ca3af; margin-top: 28px; word-break: break-all;">
        Unique link: ${inviteUrl}
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [candidateEmail],
        subject: `Accepted for Round ${round}: ${kitRole} — ${kitTitle}`,
        html,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          configured: true,
          token,
          inviteUrl,
          error: data?.message || `Resend returned HTTP ${res.status}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      token,
      emailId: data?.id ?? null,
      inviteUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        token,
        inviteUrl,
        error: err instanceof Error ? err.message : "Network error sending email",
      },
      { status: 502 }
    );
  }
}

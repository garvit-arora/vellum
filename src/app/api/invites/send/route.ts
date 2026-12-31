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

  const safeName = candidateName.replace(/[<>]/g, "");
  const safeEmail = candidateEmail.replace(/[<>]/g, "");
  const safeRole = kitRole.replace(/[<>]/g, "");
  const safeTitle = kitTitle.replace(/[<>]/g, "");

  const html = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Round ${round} Interview Invitation</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f4f4f5; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Arial, sans-serif; color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f5; padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px; background-color:#ffffff; border:1px solid #e5e7eb; border-radius:20px; overflow:hidden;">
            <!-- Header -->
            <tr>
              <td style="padding:28px 36px 20px; border-bottom:1px solid #f3f4f6;">
                <span style="display:inline-block; background-color:#111827; color:#ffffff; font-size:11px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; padding:5px 12px; border-radius:999px;">
                  Round ${round} Invitation
                </span>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:32px 36px 28px;">
                <h1 style="margin:0 0 12px; font-size:26px; line-height:1.25; font-weight:700; letter-spacing:-0.02em; color:#111827;">
                  You&rsquo;ve been invited to Round ${round}
                </h1>
                <p style="margin:0 0 22px; font-size:15px; line-height:1.65; color:#4b5563;">
                  Hi ${safeName},<br /><br />
                  Congratulations! You&rsquo;ve been shortlisted for the <strong>${safeRole}</strong> interview (<strong>${safeTitle}</strong>). This is a live, voice-first technical interview with up to four short rounds (max 8 minutes each).
                </p>

                <!-- Role Summary Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:12px; margin-bottom:24px;">
                  <tr>
                    <td style="padding:14px 18px; font-size:13px; line-height:1.6; color:#374151;">
                      <strong style="color:#111827;">Role:</strong> ${safeRole}<br />
                      <strong style="color:#111827;">Track:</strong> ${safeTitle}<br />
                      <strong style="color:#111827;">Assigned Email:</strong> ${safeEmail}
                    </td>
                  </tr>
                </table>

                <!-- Primary CTA -->
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:28px;">
                  <tr>
                    <td align="center" style="border-radius:999px; background-color:#111827;">
                      <a href="${inviteUrl}" style="display:inline-block; padding:14px 30px; font-size:15px; font-weight:600; color:#ffffff; text-decoration:none; border-radius:999px;">
                        Join Round ${round} Interview &rarr;
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- 5 Mandatory Rules -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fafafa; border:1px solid #e5e7eb; border-radius:14px;">
                  <tr>
                    <td style="padding:20px 22px;">
                      <p style="margin:0 0 12px; font-size:12px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#111827;">
                        Important Interview Rules
                      </p>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13.5px; line-height:1.55; color:#374151;">
                        <tr>
                          <td valign="top" style="width:22px; padding-bottom:8px; font-weight:700; color:#111827;">1.</td>
                          <td style="padding-bottom:8px;"><strong>Use a laptop or desktop</strong> with Chrome or Edge. Mobile phones and tablets are not supported.</td>
                        </tr>
                        <tr>
                          <td valign="top" style="width:22px; padding-bottom:8px; font-weight:700; color:#111827;">2.</td>
                          <td style="padding-bottom:8px;"><strong>Camera, microphone &amp; Entire Screen required.</strong> Choose <em>Entire Screen</em> when prompted (tabs or single windows are rejected).</td>
                        </tr>
                        <tr>
                          <td valign="top" style="width:22px; padding-bottom:8px; font-weight:700; color:#111827;">3.</td>
                          <td style="padding-bottom:8px;"><strong>Stay in fullscreen mode.</strong> Exiting fullscreen, switching tabs, or using multiple displays triggers warnings (auto-closes at 10 warnings).</td>
                        </tr>
                        <tr>
                          <td valign="top" style="width:22px; padding-bottom:8px; font-weight:700; color:#111827;">4.</td>
                          <td style="padding-bottom:8px;"><strong>No cheating or external help.</strong> Work independently, keep your eyes on the screen, and avoid phones or second devices.</td>
                        </tr>
                        <tr>
                          <td valign="top" style="width:22px; font-weight:700; color:#111827;">5.</td>
                          <td><strong>One-time personal link.</strong> This link is bound to your email only and permanently expires once the session ends or the window is closed.</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:20px 36px 28px; border-top:1px solid #f3f4f6; font-size:12px; line-height:1.6; color:#9ca3af;">
                If the button doesn&rsquo;t open, paste this link into your laptop browser:<br />
                <a href="${inviteUrl}" style="color:#4b5563; word-break:break-all;">${inviteUrl}</a>
                <p style="margin:14px 0 0; font-size:11px; color:#9ca3af;">
                  Fair hiring notice: Evaluation is strictly evidence-based with zero demographic scoring.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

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

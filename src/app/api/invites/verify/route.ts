import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import type { InviteTokenRecord } from "../send/route";

const TOKENS_PATH = path.join(process.cwd(), ".data", "invite-tokens.json");

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "Missing invite token" }, { status: 400 });
  }

  try {
    const raw = fs.readFileSync(TOKENS_PATH, "utf-8");
    const list = JSON.parse(raw) as InviteTokenRecord[];
    const match = list.find((r) => r.token === token);
    if (!match) {
      return NextResponse.json(
        { ok: false, expired: true, error: "Invalid or expired invite link" },
        { status: 404 }
      );
    }
    if (match.expired) {
      return NextResponse.json(
        {
          ok: false,
          expired: true,
          endedAt: match.endedAt,
          error: "This interview is already done and this link has expired.",
        },
        { status: 410 }
      );
    }
    return NextResponse.json({
      ok: true,
      invite: {
        kitId: match.kitId,
        candidateName: match.candidateName,
        candidateEmail: match.candidateEmail,
        round: match.round,
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Invite token not found" }, { status: 404 });
  }
}

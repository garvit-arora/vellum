import { NextRequest, NextResponse } from "next/server";
import { findInviteRecord } from "@/lib/invite-store";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Missing invite token" },
      { status: 400 }
    );
  }

  const match = await findInviteRecord(token);
  if (!match) {
    return NextResponse.json(
      { ok: false, expired: false, error: "Invalid invite link" },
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
}

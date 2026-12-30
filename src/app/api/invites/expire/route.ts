import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { InviteTokenRecord } from "../send/route";

const TOKENS_DIR = path.join(process.cwd(), ".data");
const TOKENS_PATH = path.join(TOKENS_DIR, "invite-tokens.json");

const ExpireSchema = z.object({
  token: z.string().min(1).optional(),
  kitId: z.string().min(1).optional(),
  reason: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = ExpireSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.token && !parsed.data.kitId)) {
    return NextResponse.json(
      { ok: false, error: "Provide token or kitId to expire." },
      { status: 400 }
    );
  }

  try {
    fs.mkdirSync(TOKENS_DIR, { recursive: true });
    let list: InviteTokenRecord[] = [];
    try {
      list = JSON.parse(fs.readFileSync(TOKENS_PATH, "utf-8"));
      if (!Array.isArray(list)) list = [];
    } catch {
      list = [];
    }

    const now = new Date().toISOString();
    let updatedCount = 0;

    list = list.map((rec) => {
      const matchToken = parsed.data.token && rec.token === parsed.data.token;
      if (matchToken) {
        updatedCount++;
        return {
          ...rec,
          expired: true,
          endedAt: now,
          endReason: parsed.data.reason || "interview_ended",
        };
      }
      return rec;
    });

    if (updatedCount > 0) {
      fs.writeFileSync(TOKENS_PATH, JSON.stringify(list, null, 2), "utf-8");
    }

    return NextResponse.json({
      ok: true,
      expired: updatedCount > 0,
      updatedCount,
      endedAt: now,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to expire token",
      },
      { status: 500 }
    );
  }
}

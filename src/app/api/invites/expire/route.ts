import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { expireInviteRecord } from "@/lib/invite-store";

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

  const result = await expireInviteRecord(parsed.data);
  return NextResponse.json({
    ok: true,
    ...result,
  });
}

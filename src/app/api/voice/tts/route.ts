import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { synthesizeWithSarvam } from "@/lib/sarvam";

const TtsSchema = z.object({
  text: z.string().min(1).max(2400),
  languageCode: z.string().optional(),
  speaker: z.string().optional(),
  pace: z.number().min(0.5).max(2.0).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = TtsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid TTS payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const result = await synthesizeWithSarvam(parsed.data);
  if (!result.ok) {
    return NextResponse.json(result, {
      status: result.configured ? 502 : 503,
    });
  }

  return NextResponse.json(result);
}

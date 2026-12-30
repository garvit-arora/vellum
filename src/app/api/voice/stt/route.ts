import { NextRequest, NextResponse } from "next/server";
import { transcribeWithSarvam } from "@/lib/sarvam";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const languageCode = formData.get("languageCode");

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json(
        { ok: false, error: "Audio file is required." },
        { status: 400 }
      );
    }

    const result = await transcribeWithSarvam({
      audioBlob: file,
      fileName: file instanceof File && file.name ? file.name : "recording.webm",
      languageCode:
        typeof languageCode === "string" && languageCode.trim()
          ? languageCode.trim()
          : undefined,
    });

    if (!result.ok) {
      return NextResponse.json(result, {
        status: result.configured ? 502 : 503,
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Invalid multipart request",
      },
      { status: 400 }
    );
  }
}

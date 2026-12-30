import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runHybridRagSearch } from "@/lib/hybrid-rag";

const RagQuerySchema = z.object({
  query: z.string().min(2).max(500),
  topK: z.number().min(1).max(12).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RagQuerySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid RAG query", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const result = await runHybridRagSearch({
    query: parsed.data.query,
    topK: parsed.data.topK ?? 5,
  });

  return NextResponse.json({
    ok: true,
    algorithm: "BM25 + CharNgram-TFIDF-Cosine + ReciprocalRankFusion(k=60)",
    ...result,
  });
}

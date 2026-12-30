import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractText } from "unpdf";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { saveCandidateProfile } from "@/lib/candidate-store";
import { runHybridRagSearch } from "@/lib/hybrid-rag";
import { uploadResumeToFutureAgiKB } from "@/lib/future-agi-kb";

const SKILL_REGEX =
  /\b(react|next\.?js|typescript|javascript|node\.?js|python|go|golang|rust|java|c\+\+|sql|postgres|postgresql|mysql|mongodb|redis|kafka|rabbitmq|docker|kubernetes|aws|azure|gcp|graphql|grpc|rest|llm|rag|pytorch|tensorflow|openai|langchain|distributed|microservices|ci\/cd|terraform|linux|fastapi|django|flask|tailwind|prisma|supabase|firebase)\b/gi;

const AiResumeSchema = z.object({
  skills: z.array(z.string()).max(25),
  highlights: z.array(z.string()).max(8),
});

function chunkText(text: string, chunkSize = 360, overlap = 60): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let i = 0;
  while (i < clean.length && chunks.length < 40) {
    chunks.push(clean.slice(i, i + chunkSize).trim());
    if (i + chunkSize >= clean.length) break;
    i += chunkSize - overlap;
  }
  return chunks;
}

export async function POST(req: NextRequest) {
  let kitId = "";
  let name = "";
  let email = "";
  let linkedin = "";
  let github = "";
  let about = "";
  let resumeFileName = "";
  let resumeText = "";

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    kitId = String(form.get("kitId") ?? "").trim();
    name = String(form.get("name") ?? "").trim();
    email = String(form.get("email") ?? "").trim();
    linkedin = String(form.get("linkedin") ?? "").trim();
    github = String(form.get("github") ?? "").trim();
    about = String(form.get("about") ?? "").trim();
    resumeText = String(form.get("resumeText") ?? "").trim();

    const file = form.get("file");
    if (file instanceof Blob && file.size > 0) {
      resumeFileName =
        file instanceof File && file.name ? file.name : "resume.pdf";
      const lower = resumeFileName.toLowerCase();
      if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractText(bytes, { mergePages: true });
        const pdfText = Array.isArray(extracted.text)
          ? extracted.text.join("\n")
          : String(extracted.text ?? "");
        resumeText = `${pdfText}\n${resumeText}`.trim();
      } else {
        const plain = await file.text();
        resumeText = `${plain}\n${resumeText}`.trim();
      }
    }
  } else {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { ok: false, error: "Invalid request body" },
        { status: 400 }
      );
    }
    kitId = String(body.kitId ?? "").trim();
    name = String(body.name ?? "").trim();
    email = String(body.email ?? "").trim();
    linkedin = String(body.linkedin ?? "").trim();
    github = String(body.github ?? "").trim();
    about = String(body.about ?? "").trim();
    resumeFileName = String(body.resumeFileName ?? "").trim();
    resumeText = String(body.resumeText ?? "").trim();
  }

  if (!kitId || !name || !email) {
    return NextResponse.json(
      { ok: false, error: "Name, email, and kitId are required." },
      { status: 400 }
    );
  }

  // Strip raw PDF artifacts if any & scrub demographic PII before indexing
  const rawCombined = (resumeText || about).slice(0, 24000);
  const sanitized = rawCombined
    .replace(
      /\b(age|years old|date of birth|dob|gender|male|female|marital status)\b[^.,;\n]*/gi,
      "[redacted]"
    )
    .replace(/\s+/g, " ")
    .trim();

  const resumeChunks = chunkText(sanitized);

  // Extract structured skills & project highlights using Azure AI Foundry
  let extractedSkills = Array.from(
    new Set((sanitized.match(SKILL_REGEX) ?? []).map((s) => s.toLowerCase()))
  ).slice(0, 18);
  let highlights = sanitized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 220)
    .slice(0, 6);

  if (sanitized.length >= 40) {
    const aiRes = await callAzureOpenAIJson({
      systemPrompt: [
        "Extract technical skills and concrete project/experience highlights from this candidate resume text.",
        "NEVER include age, gender, college name, GPA, or demographic info.",
        'Return strict JSON: { "skills": string[], "highlights": string[] }',
      ].join("\n"),
      userPrompt: sanitized.slice(0, 6000),
      schema: AiResumeSchema,
    });
    if (aiRes.ok && aiRes.data) {
      if (aiRes.data.skills.length > 0) extractedSkills = aiRes.data.skills;
      if (aiRes.data.highlights.length > 0) highlights = aiRes.data.highlights;
    }
  }

  const profile = await saveCandidateProfile({
    kitId,
    name,
    email,
    linkedin: linkedin || undefined,
    github: github || undefined,
    about: about || undefined,
    resumeFileName: resumeFileName || undefined,
    resumeText: sanitized,
    resumeChunks,
    extractedSkills,
    extractedHighlights: highlights,
  });

  // Immediately verify Hybrid RAG retrieval against the newly indexed resume chunks
  const ragMatches = await runHybridRagSearch({
    query: `${extractedSkills.join(" ")} ${highlights.slice(0, 2).join(" ")}`,
    topK: 4,
  });

  // Upload sanitized resume to Future AGI Knowledge Base (and log a traceAI span)
  const kbUpload =
    sanitized.length >= 20
      ? await uploadResumeToFutureAgiKB({
          candidateId: profile.candidateId,
          candidateName: profile.name,
          kitId,
          sanitizedText: sanitized,
          originalFileName: resumeFileName || undefined,
        })
      : { ok: false, kbName: "vellum-candidate-resumes", error: "Resume text too short" };

  return NextResponse.json({
    ok: true,
    chunkCount: resumeChunks.length,
    futureAgiKb: kbUpload,
    profile: {
      candidateId: profile.candidateId,
      name: profile.name,
      extractedSkills: profile.extractedSkills,
      extractedHighlights: profile.extractedHighlights,
      resumeFileName: profile.resumeFileName,
      textPreview: profile.resumeText.slice(0, 280),
    },
    ragMatches: ragMatches.hits.map((h) => ({
      title: h.doc.title,
      source: h.doc.source,
      rrfScore: h.rrfScore,
    })),
  });
}

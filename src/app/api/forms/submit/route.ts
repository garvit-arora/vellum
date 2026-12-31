import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobFormById, saveJobForm } from "@/lib/form-store";
import { uploadResumeToFutureAgiKB } from "@/lib/future-agi-kb";
import { saveCandidateProfile } from "@/lib/candidate-store";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const SubmitSchema = z.object({
  formId: z.string().min(1),
  name: z.string().min(1).max(120),
  email: z.string().email().max(160),
  linkedin: z.string().max(200).optional(),
  github: z.string().max(200).optional(),
  experience: z.string().max(3000).optional(),
  preferredDate: z.string().max(60).optional(),
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string()), z.number()])).optional(),
  origin: z.string().optional(),
});

const PrepQuestionsSchema = z.object({
  skills: z.array(z.string()).max(15),
  questions: z.array(z.string()).max(4),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Please complete required fields." },
      { status: 400 }
    );
  }

  const form = await getJobFormById(parsed.data.formId);
  if (!form) {
    return NextResponse.json({ ok: false, error: "Job posting form not found." }, { status: 404 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const name = parsed.data.name.trim();
  const customLines = parsed.data.answers
    ? Object.entries(parsed.data.answers)
        .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : String(v).trim().length > 0))
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
    : [];
  const detailsText = [
    parsed.data.experience ? `Experience & Projects: ${parsed.data.experience}` : "",
    parsed.data.linkedin ? `LinkedIn: ${parsed.data.linkedin}` : "",
    parsed.data.github ? `GitHub: ${parsed.data.github}` : "",
    parsed.data.preferredDate ? `Preferred Interview Date: ${parsed.data.preferredDate}` : "",
    ...customLines,
  ]
    .filter(Boolean)
    .join("\n");

  // 1. Store scrubbed relevant details in Future AGI Knowledge Base
  if (detailsText.length >= 10) {
    const slug = `apply-${crypto.createHash("sha1").update(email).digest("hex").slice(0, 8)}`;
    void uploadResumeToFutureAgiKB({
      candidateId: slug,
      candidateName: name,
      kitId: form.kitId,
      sanitizedText: detailsText,
      originalFileName: `${slug}-application.txt`,
    });
  }

  // 2. Pre-generate 3 tailored interview questions for this candidate
  const prepRes = await callAzureOpenAIJson({
    schema: PrepQuestionsSchema,
    systemPrompt: [
      `Extract technical skills and prepare 3 sharp, fair interview questions tailored to this candidate for the role "${form.roleName}".`,
      "NEVER include age, gender, college name, GPA, or demographic info.",
      'Return strict JSON: { "skills": string[], "questions": string[] }',
    ].join("\n"),
    userPrompt: detailsText || `Role: ${form.roleName}`,
  }).catch(() => null);

  await saveCandidateProfile({
    kitId: form.kitId,
    name,
    email,
    linkedin: parsed.data.linkedin,
    github: parsed.data.github,
    about: parsed.data.experience?.slice(0, 600),
    resumeText: detailsText,
    resumeChunks: detailsText ? detailsText.match(/.{1,360}/g) ?? [] : [],
    extractedSkills: prepRes?.ok && prepRes.data ? prepRes.data.skills : [],
    extractedHighlights: prepRes?.ok && prepRes.data ? prepRes.data.questions : [],
  }).catch(() => {});

  // 3. Automatically send Round 1 invite email with unique one-time link
  let inviteSent = false;
  const origin =
    parsed.data.origin || req.headers.get("origin") || "http://localhost:3000";
  if (form.autoSendInvite) {
    try {
      const sendRes = await fetch(`${origin.replace(/\/+$/, "")}/api/invites/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: form.kitId,
          candidateName: name,
          candidateEmail: email,
          round: 1,
          origin,
        }),
      });
      inviteSent = sendRes.ok;
    } catch {
      inviteSent = false;
    }
  }

  const submission = {
    id: `sub-${crypto.randomBytes(4).toString("hex")}`,
    formId: form.id,
    name,
    email,
    linkedin: parsed.data.linkedin,
    github: parsed.data.github,
    experience: parsed.data.experience,
    preferredDate: parsed.data.preferredDate,
    answers: parsed.data.answers,
    inviteSent,
    submittedAt: new Date().toISOString(),
  };

  await saveJobForm({
    ...form,
    submissions: [submission, ...(form.submissions ?? [])].slice(0, 200),
  });

  const trace = createTraceContext();
  trace.recordStaticSpan("job_form.submission", "chain", "ok", {
    form_id: form.id,
    kit_id: form.kitId,
    role: form.roleName,
    invite_sent: inviteSent,
  });
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  return NextResponse.json({
    ok: true,
    inviteSent,
    submission,
  });
}

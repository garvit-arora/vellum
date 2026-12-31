import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getJobFormById,
  listJobForms,
  saveJobForm,
  type JobFormRecord,
} from "@/lib/form-store";

const CreateFormSchema = z.object({
  id: z.string().optional(),
  headlinePrefix: z.string().min(1).max(160),
  headlineAccent: z.string().min(1).max(100),
  kitId: z.string().min(1),
  roleName: z.string().min(1).max(120),
  companyName: z.string().max(120).optional(),
  description: z.string().max(800).optional(),
  autoSendInvite: z.boolean().optional(),
  askLinkedin: z.boolean().optional(),
  askGithub: z.boolean().optional(),
  askExperience: z.boolean().optional(),
  askDate: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (id) {
    const form = await getJobFormById(id);
    if (!form) {
      return NextResponse.json({ ok: false, error: "Form not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, form });
  }
  const forms = await listJobForms();
  return NextResponse.json({ ok: true, forms });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Invalid form data." },
      { status: 400 }
    );
  }

  const existing = parsed.data.id ? await getJobFormById(parsed.data.id) : null;
  const now = new Date().toISOString();
  const record: JobFormRecord = {
    id: existing?.id || `frm-${crypto.randomBytes(4).toString("hex")}`,
    headlinePrefix: parsed.data.headlinePrefix.trim(),
    headlineAccent: parsed.data.headlineAccent.trim(),
    kitId: parsed.data.kitId,
    roleName: parsed.data.roleName.trim(),
    companyName: parsed.data.companyName?.trim() || "Hiring Team",
    description: parsed.data.description?.trim() || "",
    autoSendInvite: parsed.data.autoSendInvite ?? true,
    askLinkedin: parsed.data.askLinkedin ?? true,
    askGithub: parsed.data.askGithub ?? true,
    askExperience: parsed.data.askExperience ?? true,
    askDate: parsed.data.askDate ?? true,
    submissions: existing?.submissions ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const saved = await saveJobForm(record);
  return NextResponse.json({ ok: true, form: saved });
}

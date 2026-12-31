import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  computeNextRunAt,
  listWorkflows,
  saveWorkflow,
  type WorkflowRecord,
} from "@/lib/workflow-store";

const SaveSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(120),
  active: z.boolean().optional(),
  kitId: z.string().min(1),
  roleTitle: z.string().min(1),
  sourceType: z.enum(["google_sheet", "excel_csv", "vellum_form"]),
  sheetUrl: z.string().max(600).optional(),
  formId: z.string().max(120).optional(),
  scheduleValue: z.number().int().min(1).max(365).optional(),
  scheduleUnit: z.enum(["hours", "days", "weeks", "months"]).optional(),
});

export async function GET() {
  const workflows = await listWorkflows();
  return NextResponse.json({ ok: true, workflows });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Invalid workflow payload." },
      { status: 400 }
    );
  }

  const existing = parsed.data.id
    ? (await listWorkflows()).find((w) => w.id === parsed.data.id)
    : undefined;

  const now = new Date().toISOString();
  const scheduleValue = parsed.data.scheduleValue ?? existing?.scheduleValue ?? 1;
  const scheduleUnit = parsed.data.scheduleUnit ?? existing?.scheduleUnit ?? "hours";
  const isActive = parsed.data.active ?? existing?.active ?? false;

  const record: WorkflowRecord = {
    id: existing?.id || `wf-${crypto.randomBytes(4).toString("hex")}`,
    name: parsed.data.name.trim(),
    active: isActive,
    kitId: parsed.data.kitId,
    roleTitle: parsed.data.roleTitle,
    sourceType: parsed.data.sourceType,
    sheetUrl: parsed.data.sheetUrl?.trim() || "",
    formId: parsed.data.formId?.trim() || "",
    scheduleValue,
    scheduleUnit,
    nextRunAt: isActive ? computeNextRunAt(scheduleValue, scheduleUnit) : undefined,
    lastSyncedAt: existing?.lastSyncedAt,
    sentEmails: existing?.sentEmails ?? [],
    runs: existing?.runs ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const saved = await saveWorkflow(record);
  return NextResponse.json({ ok: true, workflow: saved });
}

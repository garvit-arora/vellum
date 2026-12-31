import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { z } from "zod";
import {
  getWorkflowById,
  saveWorkflow,
  toGoogleSheetCsvUrl,
} from "@/lib/workflow-store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

const RunSchema = z.object({
  workflowId: z.string().min(1),
  sheetUrl: z.string().optional(),
  origin: z.string().optional(),
  rows: z
    .array(
      z.object({
        name: z.string(),
        email: z.string().email(),
      })
    )
    .optional(),
});

function inferName(email: string): string {
  const local = email.split("@")[0] ?? "Candidate";
  return (
    local
      .replace(/[._+-]+/g, " ")
      .replace(/\d+/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ") || "Candidate"
  );
}

function extractNameEmailFromCsv(csvText: string): Array<{ name: string; email: string }> {
  const wb = XLSX.read(csvText, { type: "string" });
  const sheet = wb.SheetNames[0];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheet], {
    defval: "",
  });

  const seen = new Set<string>();
  const out: Array<{ name: string; email: string }> = [];
  for (const row of rows) {
    let email = "";
    let name = "";
    let first = "";
    let last = "";
    for (const [k, v] of Object.entries(row)) {
      const key = k.toLowerCase().trim();
      const val = String(v ?? "").trim();
      if (!val) continue;
      if (!email && (key.includes("email") || key.includes("mail"))) {
        const m = val.match(EMAIL_REGEX);
        if (m?.[0]) email = m[0].toLowerCase();
      } else if (key.includes("first") && key.includes("name")) {
        first = val;
      } else if (key.includes("last") && key.includes("name")) {
        last = val;
      } else if (!name && (key.includes("name") || key.includes("candidate"))) {
        name = val;
      }
    }
    if (!email) {
      for (const [, v] of Object.entries(row)) {
        const m = String(v ?? "").match(EMAIL_REGEX);
        if (m?.[0]) {
          email = m[0].toLowerCase();
          break;
        }
      }
    }
    if (!email || seen.has(email)) continue;
    seen.add(email);
    const fullName = name || `${first} ${last}`.trim() || inferName(email);
    out.push({ name: fullName.slice(0, 120), email });
  }
  return out;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid workflow execution request." },
      { status: 400 }
    );
  }

  const wf = await getWorkflowById(parsed.data.workflowId);
  if (!wf) {
    return NextResponse.json(
      { ok: false, error: "Workflow not found." },
      { status: 404 }
    );
  }

  const origin =
    parsed.data.origin ||
    req.headers.get("origin") ||
    "http://localhost:3000";

  let candidates: Array<{ name: string; email: string }> = [];
  let sourceLabel = wf.sourceType === "google_sheet" ? "Google Sheet" : "Excel / CSV";

  if (parsed.data.rows && parsed.data.rows.length > 0) {
    candidates = parsed.data.rows.map((r) => ({
      name: r.name.trim() || inferName(r.email),
      email: r.email.trim().toLowerCase(),
    }));
  } else {
    const rawUrl = parsed.data.sheetUrl || wf.sheetUrl || "";
    const csvUrl = toGoogleSheetCsvUrl(rawUrl);
    if (!csvUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Provide a valid public Google Sheet URL (Share -> Anyone with link can view) or upload an Excel/CSV file.",
        },
        { status: 400 }
      );
    }
    try {
      const fetchRes = await fetch(csvUrl, { cache: "no-store" });
      if (!fetchRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: `Could not read Google Sheet (HTTP ${fetchRes.status}). Make sure link sharing is set to "Anyone with the link can view".`,
          },
          { status: 502 }
        );
      }
      const csvText = await fetchRes.text();
      candidates = extractNameEmailFromCsv(csvText);
      sourceLabel = "Google Sheet (Live CSV)";
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to fetch Google Sheet.",
        },
        { status: 502 }
      );
    }
  }

  const alreadySent = new Set(wf.sentEmails.map((e) => e.toLowerCase()));
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const newlySent: string[] = [];

  for (const c of candidates) {
    if (alreadySent.has(c.email)) {
      skippedCount++;
      continue;
    }
    try {
      const sendRes = await fetch(`${origin.replace(/\/+$/, "")}/api/invites/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: wf.kitId,
          candidateName: c.name,
          candidateEmail: c.email,
          round: 1,
          origin,
        }),
      });
      if (sendRes.ok) {
        sentCount++;
        alreadySent.add(c.email);
        newlySent.push(c.email);
      } else {
        failedCount++;
      }
    } catch {
      failedCount++;
    }
  }

  const runLog = {
    runId: `wfr-${crypto.randomBytes(3).toString("hex")}`,
    at: new Date().toISOString(),
    source: sourceLabel,
    checkedCount: candidates.length,
    sentCount,
    skippedCount,
    failedCount,
    sampleEmails: newlySent.slice(0, 5),
  };

  const updated = await saveWorkflow({
    ...wf,
    sheetUrl: parsed.data.sheetUrl || wf.sheetUrl,
    lastSyncedAt: runLog.at,
    sentEmails: Array.from(alreadySent),
    runs: [runLog, ...(wf.runs ?? [])].slice(0, 20),
  });

  // Forward workflow execution span to Future AGI traceAI
  const trace = createTraceContext();
  trace.recordStaticSpan("workflow.auto_invite", "chain", "ok", {
    workflow_id: wf.id,
    kit_id: wf.kitId,
    role: wf.roleTitle,
    source: sourceLabel,
    checked_count: candidates.length,
    sent_count: sentCount,
    skipped_count: skippedCount,
    failed_count: failedCount,
  });
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  return NextResponse.json({
    ok: true,
    workflow: updated,
    run: runLog,
  });
}

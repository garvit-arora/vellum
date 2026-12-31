"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Filter,
  Loader2,
  Mail,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Upload,
  Workflow,
} from "lucide-react";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import type { ScheduleUnit, WorkflowRecord } from "@/lib/workflow-store";
import type { JobFormRecord } from "@/lib/form-types";
import { cn } from "@/lib/utils";

type SelectedNode = "trigger" | "filter" | "role" | "send";

export default function WorkflowsPage() {
  const router = useRouter();
  const [authOk, setAuthOk] = useState(false);
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [name, setName] = useState("Auto Round 1 Invite Pipeline");
  const [kitId, setKitId] = useState(EXPANDED_ROLE_KITS[0].id);
  const [sourceType, setSourceType] = useState<
    "google_sheet" | "excel_csv" | "vellum_form"
  >("vellum_form");
  const [sheetUrl, setSheetUrl] = useState("");
  const [forms, setForms] = useState<JobFormRecord[]>([]);
  const [formId, setFormId] = useState("");
  const [formMenuOpen, setFormMenuOpen] = useState(false);
  const formMenuRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);
  const [scheduleValue, setScheduleValue] = useState<number>(1);
  const [scheduleUnit, setScheduleUnit] = useState<ScheduleUnit>("hours");
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const unitMenuRef = useRef<HTMLDivElement | null>(null);
  const [selectedNode, setSelectedNode] = useState<SelectedNode>("trigger");
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!unitMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (unitMenuRef.current && !unitMenuRef.current.contains(e.target as Node)) {
        setUnitMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [unitMenuOpen]);

  useEffect(() => {
    if (!roleMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [roleMenuOpen]);

  useEffect(() => {
    if (!formMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (formMenuRef.current && !formMenuRef.current.contains(e.target as Node)) {
        setFormMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [formMenuOpen]);

  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedRows, setUploadedRows] = useState<
    Array<{ name: string; email: string }>
  >([]);
  const [parsingFile, setParsingFile] = useState(false);

  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runningNodeIdx, setRunningNodeIdx] = useState<number>(-1);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const autoPollRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
    const email = window.localStorage.getItem("vellum_recruiter_email") || "";
    if (!done || !email) {
      router.replace("/?login=1");
      return;
    }
    setAuthOk(true);
  }, [router]);

  const loadWorkflows = useCallback(async () => {
    try {
      const res = await fetch("/api/workflows");
      if (!res.ok) return;
      const data = await res.json();
      const list: WorkflowRecord[] = Array.isArray(data.workflows)
        ? data.workflows
        : [];
      setWorkflows(list);
      if (list.length > 0 && !activeId) {
        const first = list[0];
        setActiveId(first.id);
        setName(first.name);
        setKitId(first.kitId);
        setSourceType(first.sourceType);
        setSheetUrl(first.sheetUrl || "");
        setFormId(first.formId || "");
        setActive(first.active);
        setScheduleValue(first.scheduleValue ?? 1);
        setScheduleUnit(first.scheduleUnit ?? "hours");
      }
    } catch {
      // Keep current state
    }
  }, [activeId]);

  useEffect(() => {
    if (authOk) {
      void loadWorkflows();
      void fetch("/api/forms")
        .then((r) => r.json())
        .then((d) => {
          const list: JobFormRecord[] = Array.isArray(d.forms) ? d.forms : [];
          setForms(list);
          setFormId((prev) => prev || list[0]?.id || "");
        })
        .catch(() => {});
    }
  }, [authOk, loadWorkflows]);

  const selectedForm = useMemo(
    () => forms.find((f) => f.id === formId) ?? null,
    [forms, formId]
  );

  const activeWorkflow = useMemo(
    () => workflows.find((w) => w.id === activeId) ?? null,
    [workflows, activeId]
  );

  const selectedKit = useMemo(
    () => EXPANDED_ROLE_KITS.find((k) => k.id === kitId) ?? EXPANDED_ROLE_KITS[0],
    [kitId]
  );

  const selectWorkflow = (wf: WorkflowRecord) => {
    setActiveId(wf.id);
    setName(wf.name);
    setKitId(wf.kitId);
    setSourceType(wf.sourceType);
    setSheetUrl(wf.sheetUrl || "");
    setFormId(wf.formId || "");
    setActive(wf.active);
    setScheduleValue(wf.scheduleValue ?? 1);
    setScheduleUnit(wf.scheduleUnit ?? "hours");
    setBanner(null);
  };

  const handleNewWorkflow = () => {
    setActiveId(null);
    setName("New Auto-Invite Workflow");
    setKitId(EXPANDED_ROLE_KITS[0].id);
    setSourceType("vellum_form");
    setSheetUrl("");
    setFormId(forms[0]?.id || "");
    setActive(false);
    setUploadedRows([]);
    setUploadedFileName("");
    setBanner(null);
    setSelectedNode("trigger");
  };

  const handleSave = useCallback(
    async (overrideActive?: boolean): Promise<WorkflowRecord | null> => {
      setSaving(true);
      setBanner(null);
      try {
        const res = await fetch("/api/workflows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: activeId || undefined,
            name: name.trim() || "Auto Invite Workflow",
            active: overrideActive ?? active,
            kitId,
            roleTitle: `${selectedKit.role} · ${selectedKit.title}`,
            sourceType,
            sheetUrl: sheetUrl.trim(),
            formId: formId || undefined,
            scheduleValue,
            scheduleUnit,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.workflow) {
          setBanner({ ok: false, text: data.error || "Could not save workflow." });
          return null;
        }
        const saved: WorkflowRecord = data.workflow;
        setActiveId(saved.id);
        setActive(saved.active);
        setWorkflows((prev) => {
          const exists = prev.some((w) => w.id === saved.id);
          return exists
            ? prev.map((w) => (w.id === saved.id ? saved : w))
            : [saved, ...prev];
        });
        setBanner({ ok: true, text: "Workflow saved." });
        return saved;
      } catch {
        setBanner({ ok: false, text: "Network error saving workflow." });
        return null;
      } finally {
        setSaving(false);
      }
    },
    [activeId, name, active, kitId, selectedKit, sourceType, sheetUrl, formId, scheduleValue, scheduleUnit]
  );

  const handleUploadSheet = async (file: File | null) => {
    if (!file) return;
    setParsingFile(true);
    setUploadedFileName(file.name);
    setBanner(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/invites/bulk-parse", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUploadedRows([]);
        setBanner({ ok: false, text: data.error || "Failed to parse file." });
        return;
      }
      setUploadedRows(data.candidates);
      setSourceType("excel_csv");
      setBanner({
        ok: true,
        text: `Loaded ${data.count} unique candidate${data.count === 1 ? "" : "s"} (name & email only). Click Execute Workflow to send invites.`,
      });
    } catch {
      setBanner({ ok: false, text: "Error uploading sheet." });
    } finally {
      setParsingFile(false);
    }
  };

  const handleExecute = useCallback(async () => {
    setRunning(true);
    setBanner(null);
    setRunningNodeIdx(0);

    let wfId = activeId;
    if (!wfId) {
      const saved = await handleSave();
      if (!saved) {
        setRunning(false);
        setRunningNodeIdx(-1);
        return;
      }
      wfId = saved.id;
    }

    // Animate step pulse across the 4 n8n nodes
    const t1 = window.setTimeout(() => setRunningNodeIdx(1), 300);
    const t2 = window.setTimeout(() => setRunningNodeIdx(2), 650);
    const t3 = window.setTimeout(() => setRunningNodeIdx(3), 950);

    try {
      const res = await fetch("/api/workflows/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId: wfId,
          sheetUrl: sourceType === "google_sheet" ? sheetUrl.trim() : undefined,
          formId: sourceType === "vellum_form" ? formId : undefined,
          origin: window.location.origin,
          rows: sourceType === "excel_csv" && uploadedRows.length > 0 ? uploadedRows : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ ok: false, text: data.error || "Workflow execution failed." });
        return;
      }
      const updated: WorkflowRecord = data.workflow;
      setWorkflows((prev) =>
        prev.some((w) => w.id === updated.id)
          ? prev.map((w) => (w.id === updated.id ? updated : w))
          : [updated, ...prev]
      );
      setBanner({
        ok: true,
        text: `Executed: checked ${data.run.checkedCount} · sent ${data.run.sentCount} new · skipped ${data.run.skippedCount} already invited${data.run.failedCount ? ` · ${data.run.failedCount} failed` : ""}.`,
      });
    } catch {
      setBanner({ ok: false, text: "Network error running workflow." });
    } finally {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      setRunning(false);
      setRunningNodeIdx(-1);
    }
  }, [activeId, handleSave, sourceType, sheetUrl, formId, uploadedRows]);

  // Auto-run based on configured periodic schedule (hours / days / weeks / months)
  useEffect(() => {
    if (autoPollRef.current) {
      window.clearInterval(autoPollRef.current);
      autoPollRef.current = null;
    }
    if (
      active &&
      activeId &&
      ((sourceType === "google_sheet" && sheetUrl.trim()) ||
        (sourceType === "vellum_form" && formId))
    ) {
      const unitMs: Record<ScheduleUnit, number> = {
        hours: 3_600_000,
        days: 86_400_000,
        weeks: 7 * 86_400_000,
        months: 30 * 86_400_000,
      };
      // Clamp interval to safe JS setInterval max (2^31 - 1 ms)
      const ms = Math.min(2_147_483_647, Math.max(60_000, scheduleValue * unitMs[scheduleUnit]));
      autoPollRef.current = window.setInterval(() => {
        void handleExecute();
      }, ms);
    }
    return () => {
      if (autoPollRef.current) window.clearInterval(autoPollRef.current);
    };
  }, [active, sourceType, sheetUrl, formId, activeId, scheduleValue, scheduleUnit, handleExecute]);

  if (!authOk) return null;

  const nodes: Array<{
    id: SelectedNode;
    step: string;
    title: string;
    subtitle: string;
    badge: string;
    icon: typeof FileSpreadsheet;
  }> = [
    {
      id: "trigger",
      step: "01",
      title:
        sourceType === "vellum_form"
          ? "Vellum Form Trigger"
          : sourceType === "google_sheet"
            ? "Google Sheet Trigger"
            : "Excel / CSV Upload",
      subtitle:
        sourceType === "vellum_form"
          ? selectedForm
            ? `${selectedForm.headlinePrefix || selectedForm.roleName} (${selectedForm.submissions.length})`
            : "Select a job form"
          : sourceType === "google_sheet"
            ? sheetUrl
              ? "Live CSV linked"
              : "Paste public sheet URL"
            : uploadedFileName || "Upload spreadsheet",
      badge: "TRIGGER",
      icon: FileSpreadsheet,
    },
    {
      id: "filter",
      step: "02",
      title: "Trim & Deduplicate",
      subtitle: "Keep Name & Email only",
      badge: "TRANSFORM",
      icon: Filter,
    },
    {
      id: "role",
      step: "03",
      title: selectedKit.role,
      subtitle: selectedKit.title,
      badge: "ROLE & TOKEN",
      icon: ShieldCheck,
    },
    {
      id: "send",
      step: "04",
      title: "Send Round 1 Email",
      subtitle: "Resend · 5 Rules · Unique link",
      badge: "ACTION",
      icon: Mail,
    },
  ];

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#FFFFFF] text-[#111827]">
      {/* n8n-style Top Toolbar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <span className="h-5 w-px bg-[#E5E7EB]" />
          <Workflow className="h-4 w-4 shrink-0 text-[#111827]" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 max-w-xs truncate rounded-md bg-transparent px-1.5 py-1 text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB] focus:bg-[#F9FAFB] focus:outline-none"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {/* Active Auto-Sync Switch */}
          <button
            type="button"
            onClick={() => {
              const next = !active;
              setActive(next);
              void handleSave(next);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
          >
            <span
              className={cn(
                "relative inline-flex h-4 w-7 items-center rounded-full transition-colors",
                active ? "bg-[#059669]" : "bg-[#D1D5DB]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3 w-3 rounded-full bg-white transition-transform",
                  active ? "translate-x-3.5" : "translate-x-0.5"
                )}
              />
            </span>
            <span>{active ? "Active" : "Inactive"}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Save</span>
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleExecute()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{running ? "Executing..." : "Execute Workflow"}</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar: Saved Workflows */}
        <aside className="hidden w-56 shrink-0 flex-col border-r border-[#E5E7EB] bg-white p-3 md:flex">
          <button
            type="button"
            onClick={handleNewWorkflow}
            className="mb-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D1D5DB] text-xs font-medium text-[#111827] hover:border-[#111827] hover:bg-[#F9FAFB]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Workflow</span>
          </button>

          <p className="px-2 pb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
            Saved Workflows
          </p>
          <div className="flex-1 space-y-1 overflow-y-auto">
            {workflows.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[#9CA3AF]">
                No saved workflows yet. Configure and click Save.
              </p>
            ) : (
              workflows.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => selectWorkflow(wf)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    wf.id === activeId
                      ? "bg-[#F3F4F6] font-medium text-[#111827]"
                      : "text-[#4B5563] hover:bg-[#F9FAFB]"
                  )}
                >
                  <span className="truncate">{wf.name}</span>
                  <span
                    className={cn(
                      "ml-2 h-2 w-2 shrink-0 rounded-full",
                      wf.active ? "bg-[#059669]" : "bg-[#D1D5DB]"
                    )}
                  />
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Center n8n Dot-Grid Visual Canvas */}
        <main
          className="relative flex flex-1 flex-col items-center justify-center overflow-auto p-6"
          style={{
            backgroundColor: "#F8F8FA",
            backgroundImage:
              "radial-gradient(#D4D4D8 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          {banner && (
            <div
              className={cn(
                "mb-6 max-w-xl rounded-full border px-4 py-2 text-xs font-medium shadow-sm",
                banner.ok
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              )}
            >
              {banner.text}
            </div>
          )}

          {/* Horizontal Connected Node Graph */}
          <div className="flex flex-col items-center gap-4 xl:flex-row xl:gap-0">
            {nodes.map((node, idx) => {
              const Icon = node.icon;
              const isSelected = selectedNode === node.id;
              const isPulsing = running && runningNodeIdx === idx;
              return (
                <div key={node.id} className="flex flex-col items-center xl:flex-row">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    onClick={() => setSelectedNode(node.id)}
                    className={cn(
                      "relative w-60 rounded-2xl border bg-white p-4 text-left shadow-sm transition-all",
                      isSelected
                        ? "border-[#111827] ring-2 ring-[#111827]/10"
                        : "border-[#E5E7EB] hover:border-[#9CA3AF]",
                      isPulsing && "border-[#059669] ring-4 ring-[#059669]/20"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#111827]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-[10px] font-semibold tracking-wider text-[#9CA3AF]">
                        {node.step} · {node.badge}
                      </span>
                    </div>
                    <h3 className="mt-3 truncate text-sm font-semibold text-[#111827]">
                      {node.title}
                    </h3>
                    <p
                      title={node.subtitle}
                      className="mt-0.5 truncate text-xs text-[#6B7280]"
                    >
                      {node.subtitle}
                    </p>

                    {/* Input & Output connection ports */}
                    {idx > 0 && (
                      <span className="hidden h-3 w-3 rounded-full border-2 border-[#111827] bg-white xl:absolute xl:-left-1.5 xl:top-1/2 xl:block xl:-translate-y-1/2" />
                    )}
                    {idx < nodes.length - 1 && (
                      <span className="hidden h-3 w-3 rounded-full border-2 border-[#111827] bg-white xl:absolute xl:-right-1.5 xl:top-1/2 xl:block xl:-translate-y-1/2" />
                    )}
                  </motion.button>

                  {/* Connector wire */}
                  {idx < nodes.length - 1 && (
                    <div className="flex h-6 w-px items-center justify-center bg-[#9CA3AF] xl:h-px xl:w-10">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full transition-colors",
                          isPulsing ? "animate-ping bg-[#059669]" : "bg-[#111827]"
                        )}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-8 text-xs text-[#6B7280]">
            Click any node to configure · Runs every {scheduleValue} {scheduleUnit} when Active.
          </p>
        </main>

        {/* Right Node Inspector Drawer */}
        <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-[#E5E7EB] bg-white p-5 lg:flex">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Node Inspector
          </p>

          {selectedNode === "trigger" && (
            <div className="mt-3 space-y-4">
              <h2 className="font-display text-base font-semibold">
                Form Response Trigger
              </h2>
              <div className="flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-1 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setSourceType("vellum_form")}
                  className={cn(
                    "flex-1 rounded-md py-1.5",
                    sourceType === "vellum_form"
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280]"
                  )}
                >
                  Job Form
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType("google_sheet")}
                  className={cn(
                    "flex-1 rounded-md py-1.5",
                    sourceType === "google_sheet"
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280]"
                  )}
                >
                  Google Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType("excel_csv")}
                  className={cn(
                    "flex-1 rounded-md py-1.5",
                    sourceType === "excel_csv"
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280]"
                  )}
                >
                  Excel / CSV
                </button>
              </div>

              {sourceType === "vellum_form" ? (
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Select a Vellum Job Form
                  </label>
                  <div ref={formMenuRef} className="relative mt-1.5">
                    <button
                      type="button"
                      onClick={() => setFormMenuOpen((o) => !o)}
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-[#D1D5DB] bg-[#FAFAFA] px-3 text-left text-xs text-[#111827] hover:bg-white"
                    >
                      <span className="truncate">
                        {selectedForm
                          ? selectedForm.headlinePrefix || selectedForm.roleName
                          : forms.length === 0
                            ? "No forms created yet"
                            : "Choose a form..."}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                    </button>
                    {formMenuOpen && (
                      <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#E5E7EB] bg-white p-1 shadow-lg">
                        {forms.length === 0 ? (
                          <Link
                            href="/forms"
                            className="block rounded-md px-3 py-2 text-xs font-medium text-[#2563EB] hover:bg-[#F3F4F6]"
                          >
                            + Create your first form
                          </Link>
                        ) : (
                          forms.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setFormId(f.id);
                                setFormMenuOpen(false);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs hover:bg-[#F3F4F6]",
                                f.id === formId
                                  ? "bg-[#F3F4F6] font-semibold text-[#111827]"
                                  : "text-[#374151]"
                              )}
                            >
                              <span className="truncate">
                                {f.headlinePrefix || f.roleName}
                              </span>
                              <span className="ml-2 shrink-0 text-[10px] text-[#9CA3AF]">
                                {f.submissions.length}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#6B7280]">
                    Pulls submissions directly from your selected Vellum Form.
                    Every new applicant gets a Round 1 invite automatically.
                  </p>
                </div>
              ) : sourceType === "google_sheet" ? (
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Public Google Sheet URL
                  </label>
                  <input
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#D1D5DB] bg-[#FAFAFA] px-3 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-2 text-[11px] leading-relaxed text-[#6B7280]">
                    Set Sheet sharing to <strong>Anyone with the link can view</strong>.
                    Every new row with a Name &amp; Email gets an automatic Round 1 invite.
                  </p>
                </div>
              ) : (
                <label className="flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-4 py-6 text-center hover:border-[#111827]">
                  {parsingFile ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#111827]" />
                  ) : (
                    <Upload className="h-5 w-5 text-[#6B7280]" />
                  )}
                  <p
                    title={uploadedFileName || undefined}
                    className="mt-2 w-full max-w-full truncate whitespace-nowrap text-xs font-medium text-[#111827]"
                  >
                    {uploadedFileName || "Upload .xlsx, .xls, or .csv"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                    {uploadedRows.length > 0
                      ? `${uploadedRows.length} rows ready`
                      : "Trims extra columns automatically"}
                  </p>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) =>
                      void handleUploadSheet(e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              )}

              {/* Periodic Run Schedule */}
              <div className="border-t border-[#F3F4F6] pt-4">
                <label className="block text-xs font-medium text-[#374151]">
                  Run periodically every
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={scheduleValue}
                    onChange={(e) =>
                      setScheduleValue(
                        Math.max(1, Math.min(365, Number(e.target.value) || 1))
                      )
                    }
                    className="h-10 w-20 rounded-lg border border-[#D1D5DB] bg-white px-3 text-center text-xs font-medium text-[#111827] focus:border-[#111827] focus:outline-none"
                  />
                  <div className="relative flex-1" ref={unitMenuRef}>
                    <button
                      type="button"
                      onClick={() => setUnitMenuOpen((o) => !o)}
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium capitalize text-[#111827] hover:border-[#111827]"
                    >
                      <span>{scheduleUnit}</span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 text-[#6B7280] transition-transform",
                          unitMenuOpen && "rotate-180"
                        )}
                      />
                    </button>
                    <AnimatePresence>
                      {unitMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.14 }}
                          className="absolute left-0 right-0 top-11 z-50 rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xl"
                        >
                          {(["hours", "days", "weeks", "months"] as ScheduleUnit[]).map(
                            (u) => (
                              <button
                                key={u}
                                type="button"
                                onClick={() => {
                                  setScheduleUnit(u);
                                  setUnitMenuOpen(false);
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs capitalize transition-colors",
                                  scheduleUnit === u
                                    ? "bg-[#F3F4F6] font-medium text-[#111827]"
                                    : "text-[#374151] hover:bg-[#F9FAFB]"
                                )}
                              >
                                <span>{u}</span>
                                {scheduleUnit === u && (
                                  <Check className="h-3.5 w-3.5 text-[#111827]" />
                                )}
                              </button>
                            )
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
                {activeWorkflow?.nextRunAt && active && (
                  <p className="mt-2 font-mono text-[10.5px] text-[#6B7280]">
                    Next run: {new Date(activeWorkflow.nextRunAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          )}

          {selectedNode === "filter" && (
            <div className="mt-3 space-y-3">
              <h2 className="font-display text-base font-semibold">
                Trim &amp; Deduplicate
              </h2>
              <p className="text-xs leading-relaxed text-[#4B5563]">
                Automatically extracts only <strong>Name</strong> and{" "}
                <strong>Email</strong> columns. All extra form columns (phone,
                college, age, GPA, notes) are discarded before sending.
              </p>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs text-[#374151]">
                <p className="flex items-center gap-1.5 font-medium text-[#111827]">
                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                  <span>Already sent emails: {activeWorkflow?.sentEmails.length ?? 0}</span>
                </p>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Previously invited emails are skipped automatically on every run.
                </p>
              </div>
            </div>
          )}

          {selectedNode === "role" && (
            <div className="mt-3 space-y-3">
              <h2 className="font-display text-base font-semibold">
                Assign Interview Role
              </h2>
              <label className="block text-xs font-medium text-[#374151]">
                Target Role
              </label>
              <div className="relative" ref={roleMenuRef}>
                <button
                  type="button"
                  onClick={() => setRoleMenuOpen((o) => !o)}
                  className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#D1D5DB] bg-white px-3 text-left text-xs font-medium text-[#111827] transition-colors hover:border-[#111827]"
                >
                  <span className="truncate">{selectedKit.role}</span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-[#6B7280] transition-transform",
                      roleMenuOpen && "rotate-180"
                    )}
                  />
                </button>
                <AnimatePresence>
                  {roleMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 right-0 top-11 z-50 max-h-60 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xl"
                    >
                      {EXPANDED_ROLE_KITS.map((k) => {
                        const isSelected = k.id === kitId;
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => {
                              setKitId(k.id);
                              setRoleMenuOpen(false);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                              isSelected
                                ? "bg-[#F3F4F6] font-medium text-[#111827]"
                                : "text-[#374151] hover:bg-[#F9FAFB]"
                            )}
                          >
                            <span className="truncate">{k.role}</span>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#111827]" />
                            )}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <p className="text-[11px] leading-relaxed text-[#6B7280]">
                Each candidate receives a unique, email-bound one-time Round 1 token
                for this role that expires automatically once completed or closed.
              </p>
            </div>
          )}

          {selectedNode === "send" && (
            <div className="mt-3 space-y-3">
              <h2 className="font-display text-base font-semibold">
                Send Round 1 Email
              </h2>
              <p className="text-xs leading-relaxed text-[#4B5563]">
                Sends Vellum&apos;s styled Round 1 invitation via Resend with the
                candidate&apos;s unique link and all 5 mandatory interview rules.
              </p>
            </div>
          )}

          {/* Recent Executions */}
          <div className="mt-8 border-t border-[#E5E7EB] pt-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Recent Runs
            </p>
            <div className="mt-2.5 space-y-2">
              {activeWorkflow && activeWorkflow.runs.length > 0 ? (
                activeWorkflow.runs.slice(0, 6).map((r) => (
                  <div
                    key={r.runId}
                    className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-2.5 text-[11px]"
                  >
                    <p className="font-medium text-[#111827]">
                      Sent {r.sentCount} · Skipped {r.skippedCount}
                      {r.failedCount ? ` · Failed ${r.failedCount}` : ""}
                    </p>
                    <p className="mt-0.5 text-[#6B7280]">
                      {r.source} · {new Date(r.at).toLocaleTimeString()}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#9CA3AF]">No executions yet.</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

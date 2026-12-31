"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  Code2,
  Copy,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutGrid,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Brain,
  LogOut,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import { VellumMark } from "@/components/monochrome-glyphs";
import { FlowButton } from "@/components/ui/flow-button";
import {
  BLUR_FADE_TRANSITION,
  BLUR_FADE_VARIANTS,
} from "@/components/motion-primitives";
import {
  OMEGA_STEPS,
  PHASE1_SHELL_KITS,
  type InterviewKit,
  type KitCategory,
} from "@/lib/types";
import type { TraceRunRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

function categoryBadgeStyle(category: KitCategory) {
  if (category === "DSA") {
    return {
      bg: "bg-[#EFF6FF]",
      text: "text-[#2563EB]",
      border: "border-[#BFDBFE]",
      icon: Code2,
    };
  }
  if (category === "System Design") {
    return {
      bg: "bg-[#ECFDF5]",
      text: "text-[#0D9488]",
      border: "border-[#99F6E4]",
      icon: GitBranch,
    };
  }
  return {
    bg: "bg-[#F9FAFB]",
    text: "text-[#111827]",
    border: "border-[#E5E7EB]",
    icon: Layers,
  };
}

export function DashboardShell() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [recruiterName, setRecruiterName] = useState("Recruiter");
  const [recruiterCompany, setRecruiterCompany] = useState("");
  const [kits, setKits] = useState<InterviewKit[]>(PHASE1_SHELL_KITS);

  // Protect dashboard: only accessible after work-email login & 1-time onboarding completion
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
      const email = window.localStorage.getItem("vellum_recruiter_email") || "";
      if (!done || !email) {
        router.replace("/?login=1");
        return;
      }
      const savedName = window.localStorage.getItem("vellum_recruiter_name") || "";
      const savedCompany =
        window.localStorage.getItem("vellum_recruiter_company") || "";
      const domain = email.split("@")[1]?.split(".")[0] || "";
      const fallbackCompany = domain
        ? domain.charAt(0).toUpperCase() + domain.slice(1)
        : "Workspace";
      setRecruiterName(savedName.trim() || email.split("@")[0] || "Recruiter");
      setRecruiterCompany(savedCompany.trim() || fallbackCompany);
      setAuthChecked(true);
    } catch {
      router.replace("/?login=1");
    }
  }, [router]);
  const [runs, setRuns] = useState<TraceRunRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    KitCategory | "All" | "AI" | "Backend" | "Internships"
  >("All");
  const [commandOpen, setCommandOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftRole, setDraftRole] = useState("");
  const [draftCategory, setDraftCategory] = useState<KitCategory>("System Design");
  const [draftJD, setDraftJD] = useState("");
  const [draftSeeds, setDraftSeeds] = useState("");
  const [pauseAfterTwo, setPauseAfterTwo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [copiedKitId, setCopiedKitId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Send Round 1 Candidate Invite Modal (Resend email)
  const [inviteKit, setInviteKit] = useState<InterviewKit | null>(null);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteSending, setInviteSending] = useState(false);
  const [inviteMode, setInviteMode] = useState<"single" | "bulk">("single");
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkCandidates, setBulkCandidates] = useState<
    Array<{ name: string; email: string }>
  >([]);
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkSummary, setBulkSummary] = useState<{
    sent: number;
    failed: number;
    total: number;
  } | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<{
    ok: boolean;
    message: string;
    url?: string;
  } | null>(null);

  const openInviteModal = (kit: InterviewKit) => {
    setInviteKit(kit);
    setInviteMode("single");
    setInviteName("");
    setInviteEmail("");
    setInviteFeedback(null);
    setCopiedKitId(null);
    setBulkCandidates([]);
    setBulkFileName("");
    setBulkSummary(null);
  };

  const handleBulkFileUpload = async (file: File | null) => {
    if (!file) return;
    setBulkParsing(true);
    setInviteFeedback(null);
    setBulkSummary(null);
    setBulkFileName(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/invites/bulk-parse", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBulkCandidates([]);
        setInviteFeedback({
          ok: false,
          message: data.error || "Could not extract candidates from file.",
        });
        return;
      }
      setBulkCandidates(data.candidates);
      setInviteFeedback({
        ok: true,
        message: `Extracted ${data.count} unique candidate${data.count === 1 ? "" : "s"} (name & email only; extra columns discarded).`,
      });
    } catch {
      setInviteFeedback({
        ok: false,
        message: "Connection error parsing candidate file.",
      });
    } finally {
      setBulkParsing(false);
    }
  };

  const handleSendBulkInvites = async () => {
    if (!inviteKit || bulkCandidates.length === 0) return;
    setInviteSending(true);
    setInviteFeedback(null);
    let sent = 0;
    let failed = 0;
    const total = bulkCandidates.length;
    setBulkSummary({ sent: 0, failed: 0, total });

    for (const c of bulkCandidates) {
      try {
        const res = await fetch("/api/invites/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kitId: inviteKit.id,
            candidateName: c.name,
            candidateEmail: c.email,
            round: 1,
            origin: window.location.origin,
          }),
        });
        if (res.ok) sent++;
        else failed++;
      } catch {
        failed++;
      }
      setBulkSummary({ sent, failed, total });
    }

    setInviteSending(false);
    setInviteFeedback({
      ok: sent > 0 && failed === 0,
      message: `Sent ${sent}/${total} unique Round 1 invite emails${failed > 0 ? ` (${failed} failed)` : ""}.`,
    });
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteKit || !inviteName.trim() || !inviteEmail.trim()) return;
    setInviteSending(true);
    setInviteFeedback(null);
    try {
      const res = await fetch("/api/invites/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: inviteKit.id,
          candidateName: inviteName.trim(),
          candidateEmail: inviteEmail.trim(),
          round: 1,
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.inviteUrl) {
          try {
            await navigator.clipboard.writeText(data.inviteUrl);
            setCopiedKitId(inviteKit.id);
          } catch {
            // Clipboard blocked; manual copy button still available
          }
        }
        setInviteFeedback({
          ok: true,
          message: `Round 1 invite sent to ${inviteEmail.trim()} & link copied!`,
          url: data.inviteUrl,
        });
      } else {
        setInviteFeedback({
          ok: false,
          message: data.error || "Could not send email.",
          url: data.inviteUrl,
        });
      }
    } catch {
      setInviteFeedback({
        ok: false,
        message: "Connection error sending invite.",
      });
    } finally {
      setInviteSending(false);
    }
  };

  const loadData = async () => {
    try {
      const [kitsRes, runsRes] = await Promise.all([
        fetch("/api/kits"),
        fetch("/api/runs"),
      ]);
      if (kitsRes.ok) {
        const data = await kitsRes.json();
        if (Array.isArray(data.kits) && data.kits.length > 0) {
          setKits(data.kits);
        }
      }
      if (runsRes.ok) {
        const data = await runsRes.json();
        if (Array.isArray(data.runs)) {
          setRuns(data.runs);
        }
      }
    } catch {
      // Keep current state on network failure
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const copyInviteLink = async (kitId: string) => {
    const url = `${window.location.origin}/room/${kitId}/prep`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore if clipboard blocked
    }
    setCopiedKitId(kitId);
    window.setTimeout(() => {
      setCopiedKitId((prev) => (prev === kitId ? null : prev));
    }, 1800);
  };

  const filteredKits = useMemo(() => {
    return kits.filter((kit) => {
      const hay = `${kit.title} ${kit.role} ${kit.description}`.toLowerCase();
      const matchesCategory =
        categoryFilter === "All"
          ? true
          : categoryFilter === "AI"
            ? /\b(ai|ml|llm|rag|inference|data|search|voice|eval)\b/.test(hay)
            : categoryFilter === "Backend"
              ? /\b(backend|platform|infra|sre|security|database|api|edge|build|resilience|cloud)\b/.test(hay)
              : categoryFilter === "Internships"
                ? /\bintern\b/.test(hay)
                : kit.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        kit.title.toLowerCase().includes(q) ||
        kit.role.toLowerCase().includes(q) ||
        kit.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [kits, searchQuery, categoryFilter]);

  const [dismissedRunId, setDismissedRunId] = useState<string | null>(null);

  const activeRun = useMemo(() => {
    const candidate =
      runs.find((r) => r.pipelineStatus === "paused" || r.pipelineStatus === "running") ??
      runs[0] ??
      null;
    if (!candidate || candidate.runId === dismissedRunId) return null;
    return candidate;
  }, [runs, dismissedRunId]);

  const handleStartDurableRun = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draftTitle.trim() || !draftRole.trim()) {
      setModalError("Kit title and target role are required.");
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await fetch("/api/runs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle.trim(),
          role: draftRole.trim(),
          category: draftCategory,
          jobDescription: draftJD.trim() || undefined,
          failureModeSeeds: draftSeeds
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          ...(pauseAfterTwo ? { pauseAfterStep: 2 } : {}),
        }),
      });
      const data = await res.json();
      if (data.run) {
        await loadData();
        setModalOpen(false);
        router.push(`/runs/${data.run.runId}`);
      } else {
        setModalError(data.error || "Failed to start checkpointed run.");
      }
    } catch {
      setModalError("Network error starting Omega pipeline.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStopRun = async (runId: string) => {
    setActionBusy(true);
    try {
      await fetch(`/api/runs/${runId}/stop`, { method: "POST" });
      await loadData();
    } finally {
      setActionBusy(false);
    }
  };

  const handleResumeRun = async (runId: string) => {
    setActionBusy(true);
    try {
      await fetch(`/api/runs/${runId}/resume`, { method: "POST" });
      await loadData();
    } finally {
      setActionBusy(false);
    }
  };

  if (!authChecked) {
    return null;
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FFFFFF] text-[#111827]">
      {/* Fixed Clean Light Sidebar — pinned in place while only cards scroll */}
      <aside className="flex h-screen w-[248px] shrink-0 flex-col justify-between border-r border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-4 max-md:hidden">
        <div>
          {/* Brand Header */}
          <div className="flex items-center gap-2.5 px-2 pb-4">
            <img
              src="/vellum.png"
              alt="Vellum"
              className="h-8 w-8 shrink-0 rounded-lg object-contain"
            />
            <div>
              <p className="font-display text-[15px] font-semibold leading-tight text-[#111827]">
                Vellum
              </p>
              <p className="text-[11px] text-[#6B7280]">Recruiter Console</p>
            </div>
          </div>

          {/* Search Box */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="mb-4 flex h-9 w-full items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-[13px] text-[#6B7280] transition-colors hover:border-[#D1D5DB] hover:bg-white"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </span>
            <kbd className="rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#6B7280]">
              ⌘K
            </kbd>
          </button>

          {/* Primary Nav */}
          <nav className="space-y-0.5" aria-label="Sidebar">
            <button
              type="button"
              onClick={() => setCategoryFilter("All")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "All"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
              <span>Interview Kits</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("DSA")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "DSA"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <Code2 className="h-4 w-4" />
              <span>DSA Bank</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("System Design")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "System Design"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <GitBranch className="h-4 w-4" />
              <span>System Design</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("AI")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "AI"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <Brain className="h-4 w-4" />
              <span>AI &amp; ML Roles</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("Backend")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "Backend"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <Layers className="h-4 w-4" />
              <span>Backend &amp; Infra</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("Internships")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                categoryFilter === "Internships"
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <GraduationCap className="h-4 w-4" />
              <span>Internships</span>
            </button>

            <Link
              href="/vellum-ai"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Brain className="h-4 w-4" />
              <span>Vellum AI</span>
            </Link>

            <Link
              href="/reports"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <BarChart3 className="h-4 w-4" />
              <span>Reports</span>
            </Link>

            <Link
              href="/forms"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <FileText className="h-4 w-4" />
              <span>Job Forms</span>
            </Link>

            <Link
              href="/workflows"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Workflow className="h-4 w-4" />
              <span>Workflows</span>
            </Link>

            <Link
              href="/signals"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Radio className="h-4 w-4" />
              <span>Signal Radar</span>
            </Link>

            <Link
              href="/runs/latest"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Activity className="h-4 w-4" />
              <span>Traces &amp; Evals</span>
            </Link>

            <Link
              href="/policy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <BookOpen className="h-4 w-4" />
              <span>Fairness Policy</span>
            </Link>
          </nav>
        </div>

        {/* Bottom Primary CTA + Recruiter Identity */}
        <div className="space-y-3 pt-4">
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setModalOpen(true);
            }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] text-[13.5px] font-medium text-white transition-colors hover:bg-[#27272A]"
          >
            <Plus className="h-4 w-4" />
            <span>New Interview Kit</span>
          </button>

          <Link
            href="/profile"
            className="flex min-w-0 items-center gap-2.5 rounded-xl border-t border-[#F3F4F6] px-1.5 pb-1 pt-3 transition-colors hover:bg-[#F9FAFB]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111827] text-xs font-semibold uppercase text-white">
              {recruiterName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join("") || "R"}
            </span>
            <div className="min-w-0 flex-1">
              <p
                title={recruiterName}
                className="truncate whitespace-nowrap text-[13px] font-medium text-[#111827]"
              >
                {recruiterName}
              </p>
              <p
                title={recruiterCompany}
                className="truncate whitespace-nowrap text-[11px] text-[#6B7280]"
              >
                {recruiterCompany}
              </p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Light Workspace — independent scroll container */}
      <main className="h-screen flex-1 overflow-y-auto bg-[#FFFFFF] px-6 py-9 sm:px-10">
        <div className="mx-auto max-w-[1160px]">
          {/* Heading */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827]">
                Interview Kits
              </h1>
              <p className="mt-1.5 text-[15px] text-[#6B7280]">
                Generate verified prompts, check fairness gates, and share a
                clean meeting link with candidates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#111827] px-4 text-sm font-medium text-white transition-colors hover:bg-[#27272A] md:hidden"
            >
              <Plus className="h-4 w-4" />
              <span>New Kit</span>
            </button>
          </div>

          {/* Making New Question Status Bar (plain-English for recruiters) */}
          {activeRun && (
            <motion.section
              initial={{ opacity: 0, filter: "blur(6px)", y: 6 }}
              animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
              transition={BLUR_FADE_TRANSITION}
              className="mt-7 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#111827]">
                      {activeRun.pipelineStatus === "completed"
                        ? "New question ready"
                        : activeRun.pipelineStatus === "paused" ||
                            activeRun.pipelineStatus === "failed"
                          ? "Paused making new question"
                          : "Making new question..."}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        activeRun.pipelineStatus === "completed"
                          ? "bg-[#ECFDF5] text-[#047857]"
                          : "border border-[#E5E7EB] bg-white text-[#4B5563]"
                      )}
                    >
                      {activeRun.pipelineStatus === "completed"
                        ? "Ready"
                        : activeRun.pipelineStatus === "paused" ||
                            activeRun.pipelineStatus === "failed"
                          ? "Paused"
                          : "In progress"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-[#6B7280]">
                    {activeRun.kitTitle}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeRun.pipelineStatus !== "completed" && (
                    <button
                      type="button"
                      disabled={actionBusy || activeRun.pipelineStatus === "paused"}
                      onClick={() => handleStopRun(activeRun.runId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </button>
                  )}
                  {(activeRun.pipelineStatus === "paused" ||
                    activeRun.pipelineStatus === "failed") && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleResumeRun(activeRun.runId)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
                    >
                      {actionBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>Continue Making</span>
                    </button>
                  )}
                  <Link
                    href={`/runs/${activeRun.runId}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
                  >
                    <span>Open Question</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    title="Close"
                    aria-label="Close question progress bar"
                    onClick={() => setDismissedRunId(activeRun.runId)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {OMEGA_STEPS.map((step, i) => {
                  const idx = i + 1;
                  const done = (activeRun.lastCompletedStep ?? 0) >= idx;
                  const friendlyLabels: Record<string, string> = {
                    parse_role: "Reading role",
                    synthesize_problem: "Writing question",
                    build_artifacts: "Answer guide",
                    verify_solvability: "Quality check",
                    publish_kit: "Ready to use",
                  };
                  return (
                    <div
                      key={step}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-xs transition-colors",
                        done
                          ? "border-[#111827] bg-white text-[#111827]"
                          : "border-[#E5E7EB] bg-white/60 text-[#9CA3AF]"
                      )}
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span>Step {idx}</span>
                        <span>{done ? "Done" : "Waiting"}</span>
                      </div>
                      <p className="mt-0.5 truncate font-medium">
                        {friendlyLabels[step] ?? step}
                      </p>
                    </div>
                  );
                })}
              </div>
            </motion.section>
          )}

          {/* Filter Pills */}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            {(
              [
                { id: "All", label: "All" },
                { id: "DSA", label: "DSA" },
                { id: "System Design", label: "System Design" },
                { id: "AI", label: "AI & ML" },
                { id: "Backend", label: "Backend & Infra" },
              ] as const
            ).map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-[13px] font-medium transition-all",
                    active
                      ? "border-[#111827] bg-[#111827] text-white"
                      : "border-[#E5E7EB] bg-white text-[#374151] hover:border-[#111827] hover:bg-[#F9FAFB]"
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Clean Light Kit Cards Grid */}
          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredKits.map((kit, idx) => {
              const bgPalette = [
                "f4f4f5",
                "f1f5f9",
                "f5f5f4",
                "fef3c7",
                "e0f2fe",
                "ecfdf5",
                "fee2e2",
                "e5e7eb",
              ];
              const avatarBg = bgPalette[idx % bgPalette.length];
              const avatarUrl = `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(
                kit.id
              )}&backgroundColor=${avatarBg}`;
              return (
                <motion.article
                  key={kit.id}
                  initial={{ opacity: 0, filter: "blur(6px)", y: 10 }}
                  animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(idx * 0.04, 0.24),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#111827] hover:shadow-[0_12px_30px_-12px_rgba(17,24,39,0.12)]"
                >
                  <div>
                    {/* Unique per-role avatar + Role title */}
                    <div className="flex items-start gap-3.5">
                      <img
                        src={avatarUrl}
                        alt={kit.role}
                        width={42}
                        height={42}
                        loading="lazy"
                        className="h-10.5 w-10.5 shrink-0 rounded-xl border border-[#E5E7EB] object-cover"
                      />
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold leading-snug text-[#111827]">
                          {kit.role}
                        </h3>
                        <p className="mt-0.5 text-[13px] text-[#6B7280]">
                          {kit.title} · {kit.category}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3.5 line-clamp-2 text-[13px] leading-relaxed text-[#4B5563]">
                      {kit.description}
                    </p>
                  </div>

                  {/* FlowButton Invite Candidate trigger (opens Name + Email / Bulk modal) */}
                  <FlowButton
                    text="Invite Candidate"
                    onClick={() => openInviteModal(kit)}
                    className="mt-5 h-10 w-full"
                  />
                </motion.article>
              );
            })}
          </div>
        </div>
      </main>

      {/* ⌘K Search Modal */}
      <AnimatePresence>
        {commandOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/30 px-4 pt-24 backdrop-blur-sm"
            onClick={() => setCommandOpen(false)}
          >
            <motion.div
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            >
              <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <Search className="h-5 w-5 text-[#6B7280]" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search roles, interview kits..."
                  className="w-full bg-transparent text-base text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCommandOpen(false)}
                  className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2.5">
                {filteredKits.map((kit) => (
                  <button
                    key={kit.id}
                    type="button"
                    onClick={() => {
                      void copyInviteLink(kit.id);
                      setCommandOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-[15px] text-[#111827] hover:bg-[#F3F4F6]"
                  >
                    <span>
                      <span className="font-medium">{kit.role}</span>{" "}
                      <span className="text-sm text-[#6B7280]">· {kit.title}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-[#111827]">
                      Copy link
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Send Round 1 Candidate Invite Modal (Resend Email) */}
      <AnimatePresence>
        {inviteKit && (
          <motion.div
            key="invite-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/45 px-4 backdrop-blur-sm"
            onClick={() => setInviteKit(null)}
          >
            <motion.form
              onSubmit={handleSendInvite}
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_28px_70px_-15px_rgba(17,24,39,0.35)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2383E2]">
                    Round 1 Invitation
                  </span>
                  <h2 className="mt-2 font-display text-xl font-semibold text-[#111827]">
                    Invite Candidate
                  </h2>
                  <p className="mt-0.5 text-sm text-[#6B7280]">
                    {inviteKit.title} · {inviteKit.role}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteKit(null)}
                  className="rounded-lg p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setInviteMode("single");
                    setInviteFeedback(null);
                  }}
                  className={cn(
                    "flex-1 rounded-lg py-1.5 transition-colors",
                    inviteMode === "single"
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280] hover:text-[#111827]"
                  )}
                >
                  Single Invite
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInviteMode("bulk");
                    setInviteFeedback(null);
                  }}
                  className={cn(
                    "flex-1 rounded-lg py-1.5 transition-colors",
                    inviteMode === "bulk"
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280] hover:text-[#111827]"
                  )}
                >
                  Bulk Upload (Excel / PDF)
                </button>
              </div>

              <div className="mt-4 space-y-3.5">
                {inviteMode === "single" ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#374151]">
                        Candidate Name *
                      </label>
                      <input
                        autoFocus
                        required
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="e.g. Aarav Mehta"
                        className="mt-1 h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#374151]">
                        Candidate Email *
                      </label>
                      <input
                        required
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="aarav@example.com"
                        className="mt-1 h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <label className="flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-4 py-6 text-center transition-colors hover:border-[#111827]">
                      {bulkParsing ? (
                        <Loader2 className="h-5 w-5 animate-spin text-[#111827]" />
                      ) : (
                        <Upload className="h-5 w-5 text-[#6B7280]" />
                      )}
                      <p
                        title={bulkFileName || undefined}
                        className="mt-2 w-full max-w-full truncate whitespace-nowrap text-xs font-medium text-[#111827]"
                      >
                        {bulkFileName || "Upload Excel (.xlsx/.xls), CSV, or PDF"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                        Extracts only Name &amp; Email. Extra fields are ignored.
                      </p>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv,.pdf,.txt"
                        className="hidden"
                        onChange={(e) =>
                          void handleBulkFileUpload(e.target.files?.[0] ?? null)
                        }
                      />
                    </label>

                    {bulkCandidates.length > 0 && (
                      <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
                        {bulkCandidates.map((c, idx) => (
                          <div
                            key={c.email}
                            className="flex items-center justify-between border-b border-[#F3F4F6] px-3 py-2 text-xs last:border-b-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#111827]">
                                {c.name}
                              </p>
                              <p className="truncate text-[11px] text-[#6B7280]">
                                {c.email}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setBulkCandidates((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="ml-2 rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {bulkSummary && (
                      <p className="font-mono text-[11px] text-[#6B7280]">
                        Progress: {bulkSummary.sent}/{bulkSummary.total} sent
                        {bulkSummary.failed > 0 ? ` · ${bulkSummary.failed} failed` : ""}
                      </p>
                    )}
                  </>
                )}

                {inviteFeedback && (
                  <div
                    className={cn(
                      "rounded-xl border px-3.5 py-3 text-xs leading-relaxed",
                      inviteFeedback.ok
                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                        : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                    )}
                  >
                    <p className="font-medium">{inviteFeedback.message}</p>
                    {inviteFeedback.url && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            inviteFeedback.url!
                          );
                          setCopiedKitId(inviteKit.id);
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 font-semibold underline"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>
                          {copiedKitId === inviteKit.id
                            ? "Link copied!"
                            : "Copy interview call link"}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void copyInviteLink(inviteKit.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>
                    {copiedKitId === inviteKit.id ? "Copied!" : "Copy link"}
                  </span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInviteKit(null)}
                    className="rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                  >
                    Close
                  </button>
                  {inviteMode === "single" ? (
                    <button
                      type="submit"
                      disabled={inviteSending}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-60"
                    >
                      {inviteSending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Send Invite Mail</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={inviteSending || bulkParsing || bulkCandidates.length === 0}
                      onClick={() => void handleSendBulkInvites()}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50"
                    >
                      {inviteSending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {inviteSending
                          ? "Sending..."
                          : `Send Bulk Invites (${bulkCandidates.length})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Start Durable Checkpointed Run Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 px-4 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          >
            <motion.form
              onSubmit={handleStartDurableRun}
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#111827]">
                    Start Checkpointed Omega Run
                  </h2>
                  <p className="mt-1 text-sm text-[#6B7280]">
                    Runs all 5 persisted checkpoints: parse_role →
                    synthesize_problem → build_artifacts → verify_solvability →
                    publish_kit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-[#9CA3AF] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#374151]">
                      Kit Title
                    </label>
                    <input
                      required
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="e.g. Idempotent Webhook Engine"
                      className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151]">
                      Target Role
                    </label>
                    <input
                      required
                      value={draftRole}
                      onChange={(e) => setDraftRole(e.target.value)}
                      placeholder="e.g. Staff Backend Engineer"
                      className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Track
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-2">
                    {(["DSA", "System Design", "Hybrid"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDraftCategory(cat)}
                        className={cn(
                          "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                          draftCategory === cat
                            ? "border-[#111827] bg-[#111827] text-white"
                            : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]"
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Job Description (PII automatically stripped)
                  </label>
                  <textarea
                    rows={3}
                    value={draftJD}
                    onChange={(e) => setDraftJD(e.target.value)}
                    placeholder="Paste role responsibilities, scale targets, or technical requirements..."
                    className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Failure-Mode Seeds (optional, one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={draftSeeds}
                    onChange={(e) => setDraftSeeds(e.target.value)}
                    placeholder="Split-brain failover&#10;Out-of-order event replay"
                    className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 text-xs text-[#374151]">
                  <input
                    type="checkbox"
                    checked={pauseAfterTwo}
                    onChange={(e) => setPauseAfterTwo(e.target.checked)}
                    className="h-4 w-4 accent-[#111827]"
                  />
                  <span>
                    Pause after problem generation so you can review or resume anytime
                  </span>
                </label>

                {modalError && (
                  <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                    {modalError}
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E5E7EB] px-4 py-2 text-sm font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-sm font-medium text-white hover:bg-[#27272A] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Run Checkpointed Pipeline</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

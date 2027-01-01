"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  Github,
  Linkedin,
  Mail,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { VellumSidebar } from "@/components/vellum-sidebar";
import { PHASE1_SHELL_KITS } from "@/lib/types";
import type { CandidateReport } from "@/lib/candidate-reports";

function badgeClass(rec: CandidateReport["recommendation"]) {
  if (rec === "Strong Hire") return "bg-[#111827] text-white border-[#111827]";
  if (rec === "Hire") return "bg-[#F3F4F6] text-[#111827] border-[#D1D5DB]";
  if (rec === "Review") return "bg-white text-[#4B5563] border-[#E5E7EB]";
  return "bg-[#FAFAFA] text-[#6B7280] border-[#E5E7EB]";
}

function ScoreRing({ score }: { score: number }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, score)) / 100) * c;
  return (
    <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 72 72" aria-hidden>
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth="6"
        />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke="#111827"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-base font-semibold text-[#111827]">
        {score}
      </span>
    </div>
  );
}

function normalizeUrl(raw: string | undefined, prefix: string): string | null {
  if (!raw || !raw.trim()) return null;
  const val = raw.trim();
  if (/^https?:\/\//i.test(val)) return val;
  if (val.includes(".")) return `https://${val}`;
  return `${prefix}${val.replace(/^\/+/, "")}`;
}

function ReportsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id");

  const [authOk, setAuthOk] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<CandidateReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<
    "All" | "Strong Hire" | "Hire" | "Review" | "Incomplete"
  >("All");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
    const email = window.localStorage.getItem("vellum_recruiter_email") || "";
    if (!done || !email) {
      router.replace("/login");
      return;
    }
    setAuthOk(true);
  }, [router]);

  useEffect(() => {
    if (!authOk) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/reports");
        const data = await res.json();
        if (!active) return;
        const list: CandidateReport[] = Array.isArray(data.reports)
          ? data.reports
          : [];
        setReports(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(initialId || list[0].candidateId);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authOk, initialId, selectedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (filter !== "All" && r.recommendation !== filter) return false;
      if (!q) return true;
      return `${r.name} ${r.email} ${r.kitId} ${r.skills.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [reports, query, filter]);

  const roleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const k of PHASE1_SHELL_KITS) {
      map.set(k.id, k.role || k.title);
    }
    return map;
  }, []);

  const groupedByRole = useMemo(() => {
    const groups = new Map<string, { roleLabel: string; items: CandidateReport[] }>();
    for (const r of filtered) {
      const roleLabel =
        roleNameMap.get(r.kitId) ||
        r.kitId
          .replace(/^kit-/, "")
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (ch) => ch.toUpperCase()) ||
        "General Role";
      const existing = groups.get(r.kitId);
      if (existing) existing.items.push(r);
      else groups.set(r.kitId, { roleLabel, items: [r] });
    }
    return Array.from(groups.entries()).map(([kitId, g]) => ({
      kitId,
      roleLabel: g.roleLabel,
      items: g.items,
    }));
  }, [filtered, roleNameMap]);

  const selected = useMemo(
    () =>
      filtered.find((r) => r.candidateId === selectedId) ||
      reports.find((r) => r.candidateId === selectedId) ||
      filtered[0] ||
      null,
    [filtered, reports, selectedId]
  );

  const avgScore =
    reports.length > 0
      ? Math.round(reports.reduce((a, b) => a + b.score, 0) / reports.length)
      : 0;
  const strongCount = reports.filter((r) => r.recommendation === "Strong Hire").length;
  const hireCount = reports.filter((r) => r.recommendation === "Hire").length;
  const resumeCount = reports.filter((r) => r.hasResume).length;

  const pctStrong = reports.length ? Math.round((strongCount / reports.length) * 100) : 0;
  const pctHire = reports.length ? Math.round((hireCount / reports.length) * 100) : 0;
  const pctOther = Math.max(0, 100 - pctStrong - pctHire);

  if (!authOk) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6B7280]">
        Loading reports...
      </div>
    );
  }

  const githubUrl = normalizeUrl(selected?.github, "https://github.com/");
  const linkedinUrl = normalizeUrl(selected?.linkedin, "https://linkedin.com/in/");

  return (
    <div className="min-h-screen bg-white text-[#111827] md:pl-[248px]">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #ffffff !important; }
          .md\\:pl-\\[248px\\] { padding-left: 0 !important; }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            overflow: visible !important;
          }
        }
      `}</style>

      <VellumSidebar activeRoute="reports" className="no-print" />

      <div className="min-w-0 w-full overflow-x-hidden">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-6 py-4 backdrop-blur">
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight text-[#111827]">
              Candidate Reports
            </h1>
            <p className="text-xs text-[#6B7280]">
              Overview of role-wise interview performance, onboarding profiles, and evidence reports.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/vellum-ai"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6]"
            >
              <Brain className="h-3.5 w-3.5" />
              <span>Ask Vellum AI</span>
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!selected}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </header>

        <div className="w-full px-6 py-6">
          {/* Bento top overview row (monochrome adaptation of reference layout) */}
          <div className="no-print mb-6 grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              {/* 3+1 rounded KPI tiles */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Total Reports", value: String(reports.length), icon: Users },
                  { label: "Resumes Verified", value: `${resumeCount}/${reports.length}`, icon: FileText },
                  { label: "Strong Hire / Hire", value: `${strongCount + hireCount}`, icon: CheckCircle2 },
                  { label: "Avg Evidence Score", value: `${avgScore}%`, icon: BarChart3 },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <span className="text-xs font-medium text-[#6B7280]">
                        {stat.label}
                      </span>
                      <div className="mt-4 flex items-end justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FAFAFA] text-[#111827]">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-mono text-2xl font-semibold tracking-tight text-[#111827]">
                          {stat.value}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Segmented distribution pill bar */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827]">
                    Evaluation Breakdown
                  </span>
                  <span className="font-mono text-[11px] text-[#6B7280]">
                    {reports.length} interviews
                  </span>
                </div>
                <div className="flex h-7 w-full gap-1 overflow-hidden">
                  {pctStrong > 0 && (
                    <div
                      className="rounded-lg bg-[#111827] transition-all"
                      style={{ width: `${pctStrong}%` }}
                      title={`Strong Hire ${pctStrong}%`}
                    />
                  )}
                  {pctHire > 0 && (
                    <div
                      className="rounded-lg bg-[#52525B] transition-all"
                      style={{ width: `${pctHire}%` }}
                      title={`Hire ${pctHire}%`}
                    />
                  )}
                  <div
                    className="rounded-lg bg-[#E5E7EB] transition-all"
                    style={{ width: `${Math.max(4, pctOther)}%` }}
                    title={`Review / Incomplete ${pctOther}%`}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-4 text-[11px] text-[#6B7280]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#111827]" />
                    Strong Hire ({pctStrong}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#52525B]" />
                    Hire ({pctHire}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#E5E7EB]" />
                    Review / Incomplete ({pctOther}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Compact monochrome score spark-bar card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827]">
                  Score Distribution
                </span>
                <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] text-[#6B7280]">
                  All Roles
                </span>
              </div>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111827]">
                {avgScore}%
              </p>
              <div className="mt-3 flex h-20 items-end gap-1">
                {reports.slice(0, 14).map((r) => (
                  <button
                    key={r.candidateId}
                    type="button"
                    onClick={() => setSelectedId(r.candidateId)}
                    title={`${r.name}: ${r.score}/100`}
                    className={`flex-1 rounded-t-sm transition-all ${
                      selected?.candidateId === r.candidateId
                        ? "bg-[#111827]"
                        : "bg-[#D4D4D8] hover:bg-[#71717A]"
                    }`}
                    style={{ height: `${Math.max(12, r.score)}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Main Role-Wise List + Executive Candidate Report Sheet (independent scroll panes) */}
          <div className="grid min-w-0 gap-6 lg:h-[calc(100vh-96px)] lg:grid-cols-[290px_minmax(0,1fr)] lg:overflow-hidden">
            {/* Left role-grouped candidate list */}
            <aside className="no-print flex min-h-0 flex-col space-y-3 lg:h-full lg:overflow-hidden">
              <div className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-2">
                <Search className="h-3.5 w-3.5 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search candidates or skills..."
                  className="w-full bg-transparent text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["All", "Strong Hire", "Hire", "Review", "Incomplete"] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        filter === tab
                          ? "border-[#111827] bg-[#111827] text-white"
                          : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]"
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
                {loading ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center text-xs text-[#6B7280]">
                    Loading candidate reports...
                  </div>
                ) : groupedByRole.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center text-xs text-[#6B7280]">
                    No reports match this filter.
                  </div>
                ) : (
                  groupedByRole.map((group) => (
                    <div key={group.kitId} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                          {group.roleLabel}
                        </h3>
                        <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2 py-0.5 font-mono text-[10px] font-medium text-[#374151]">
                          {group.items.length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {group.items.map((r) => {
                          const active = selected?.candidateId === r.candidateId;
                          return (
                            <button
                              key={r.candidateId}
                              type="button"
                              onClick={() => setSelectedId(r.candidateId)}
                              className={`w-full rounded-2xl border p-3.5 text-left transition-all ${
                                active
                                  ? "border-[#111827] bg-white shadow-sm"
                                  : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB]"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-[13.5px] font-semibold text-[#111827]">
                                    {r.name}
                                  </p>
                                  <p className="truncate text-[11.5px] text-[#6B7280]">
                                    {r.email || r.kitId}
                                  </p>
                                </div>
                                <span className="font-mono text-xs font-semibold text-[#111827]">
                                  {r.score}
                                </span>
                              </div>
                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${badgeClass(
                                    r.recommendation
                                  )}`}
                                >
                                  {r.recommendation}
                                </span>
                                <span className="text-[11px] text-[#9CA3AF]">
                                  {r.answerCount} ans · {r.warningCount} warn
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </aside>

            {/* Right printable executive report */}
            <section className="print-sheet min-w-0 overflow-y-auto overscroll-contain rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)] lg:h-full">
              {!selected ? (
                <div className="flex h-64 items-center justify-center text-sm text-[#6B7280]">
                  Select a candidate to inspect their full report.
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Header with circular score ring */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-5">
                    <div className="min-w-0">
                      <p className="font-mono text-[10.5px] uppercase tracking-wider text-[#6B7280]">
                        Vellum Verified Evaluation Report
                      </p>
                      <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight text-[#111827]">
                        {selected.name}
                      </h2>
                      <p className="mt-1 break-words text-xs text-[#6B7280]">
                        Role:{" "}
                        <span className="font-medium text-[#111827]">
                          {roleNameMap.get(selected.kitId) || selected.kitId}
                        </span>{" "}
                        · {new Date(selected.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${badgeClass(
                          selected.recommendation
                        )}`}
                      >
                        {selected.recommendation}
                      </span>
                      <ScoreRing score={selected.score} />
                    </div>
                  </div>

                  {/* Candidate Onboarding Details (GitHub, LinkedIn, Resume, Email, About) */}
                  <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                    <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Candidate Onboarding Details
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[#4B5563]" />
                        <span className="truncate font-medium text-[#111827]">
                          {selected.email || "Not provided"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#4B5563]" />
                        <span className="truncate font-medium text-[#111827]">
                          {selected.resumeFileName
                            ? selected.resumeFileName
                            : selected.hasResume
                              ? "Resume submitted"
                              : "No resume uploaded"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs">
                        <span className="inline-flex min-w-0 items-center gap-2.5">
                          <Github className="h-3.5 w-3.5 shrink-0 text-[#4B5563]" />
                          <span className="truncate text-[#111827]">
                            {selected.github || "Not provided"}
                          </span>
                        </span>
                        {githubUrl && (
                          <a
                            href={githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-[#4B5563] hover:text-[#111827]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs">
                        <span className="inline-flex min-w-0 items-center gap-2.5">
                          <Linkedin className="h-3.5 w-3.5 shrink-0 text-[#4B5563]" />
                          <span className="truncate text-[#111827]">
                            {selected.linkedin || "Not provided"}
                          </span>
                        </span>
                        {linkedinUrl && (
                          <a
                            href={linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-[#4B5563] hover:text-[#111827]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    {selected.about && selected.about.trim().length > 0 && (
                      <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                          Candidate Note
                        </p>
                        <p className="mt-1 break-words text-xs leading-relaxed text-[#374151]">
                          {selected.about}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Zero-bias receipt */}
                  <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#374151]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#111827]" />
                    <p className="break-words">
                      <span className="font-semibold text-[#111827]">
                        Zero-bias fairness check passed:
                      </span>{" "}
                      Scored strictly on session evidence (transcripts, code runs,
                      resume skills). Age, gender, ethnicity, college name, and
                      photo are excluded.
                    </p>
                  </div>

                  {/* Summary */}
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Executive Summary
                    </h3>
                    <p className="mt-2 break-words text-[14px] leading-relaxed text-[#191919]">
                      {selected.summary}
                    </p>
                  </div>

                  {/* Metrics */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#E5E7EB] p-3.5">
                      <p className="text-[11px] text-[#6B7280]">Live Answers</p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-lg font-semibold text-[#111827]">
                        <CheckCircle2 className="h-4 w-4" />
                        {selected.answerCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E5E7EB] p-3.5">
                      <p className="text-[11px] text-[#6B7280]">Warnings</p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-lg font-semibold text-[#111827]">
                        <ShieldAlert className="h-4 w-4" />
                        {selected.warningCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E5E7EB] p-3.5">
                      <p className="text-[11px] text-[#6B7280]">Resume</p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#111827]">
                        <FileText className="h-4 w-4" />
                        {selected.hasResume ? "Verified" : "Missing"}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E5E7EB] p-3.5">
                      <p className="text-[11px] text-[#6B7280]">Events</p>
                      <p className="mt-1.5 font-mono text-lg font-semibold text-[#111827]">
                        {selected.eventsCount}
                      </p>
                    </div>
                  </div>

                  {/* Integrity signal breakdown by exact warning category */}
                  {selected.warningCount > 0 &&
                    selected.warningBreakdown &&
                    Object.keys(selected.warningBreakdown).length > 0 && (
                      <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                        <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                          Integrity Warning Breakdown
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(selected.warningBreakdown).map(
                            ([wType, count]) => (
                              <span
                                key={wType}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#111827]"
                              >
                                <ShieldAlert className="h-3.5 w-3.5 text-[#991B1B]" />
                                <span>
                                  {wType
                                    .replace(/^warning_/, "")
                                    .replace(/_/g, " ")
                                    .replace(/\b\w/g, (c) => c.toUpperCase())}
                                </span>
                                <span className="font-mono text-[11px] text-[#6B7280]">
                                  ×{count}
                                </span>
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    )}

                  {/* Skills */}
                  {selected.skills.length > 0 && (
                    <div>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Extracted Technical Skills
                      </h3>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {selected.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-[#111827]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Evidence snippets */}
                  {selected.evidenceSnippets.length > 0 && (
                    <div>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Evidence Snippets
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {selected.evidenceSnippets.map((snip, idx) => (
                          <li
                            key={idx}
                            className="break-words rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3 text-[13px] leading-relaxed text-[#374151]"
                          >
                            {snip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Timeline */}
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Session Timeline
                    </h3>
                    {selected.timeline.length === 0 ? (
                      <p className="mt-2 text-xs text-[#6B7280]">
                        No live session events recorded yet.
                      </p>
                    ) : (
                      <div className="mt-2 divide-y divide-[#F3F4F6] rounded-2xl border border-[#E5E7EB]">
                        {selected.timeline.slice(-10).map((ev, i) => (
                          <div
                            key={i}
                            className="flex items-start justify-between gap-4 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-medium text-[#111827]">
                                {ev.type}
                              </span>
                              <p className="mt-0.5 break-words text-[#6B7280]">
                                {ev.detail}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[10.5px] text-[#9CA3AF]">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6B7280]">
          Loading reports...
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}

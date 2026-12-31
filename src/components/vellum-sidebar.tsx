"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Brain,
  Code2,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutGrid,
  Plus,
  Radio,
  Search,
  Workflow,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface VellumSidebarProps {
  activeRoute: "vellum-ai" | "reports";
  className?: string;
}

export function VellumSidebar({ activeRoute, className }: VellumSidebarProps) {
  const router = useRouter();
  const [recruiterName, setRecruiterName] = useState("Recruiter");
  const [recruiterCompany, setRecruiterCompany] = useState("Workspace");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const email = window.localStorage.getItem("vellum_recruiter_email") || "";
    const savedName = window.localStorage.getItem("vellum_recruiter_name") || "";
    const savedCompany =
      window.localStorage.getItem("vellum_recruiter_company") || "";
    const domain = email.split("@")[1]?.split(".")[0] || "";
    const fallbackCompany = domain
      ? domain.charAt(0).toUpperCase() + domain.slice(1)
      : "Workspace";
    setRecruiterName(savedName.trim() || email.split("@")[0] || "Recruiter");
    setRecruiterCompany(savedCompany.trim() || fallbackCompany);
  }, []);

  const initials =
    recruiterName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "R";

  const goDashboard = () => router.push("/dashboard");

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-30 flex h-screen w-[248px] shrink-0 flex-col justify-between border-r border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-4 max-md:hidden",
        className
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Brand Header — exact match to DashboardShell */}
        <Link href="/dashboard" className="flex items-center gap-2.5 px-2 pb-4">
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
        </Link>

        {/* Search Box */}
        <button
          type="button"
          onClick={goDashboard}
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

        {/* Primary Nav — exact match to DashboardShell */}
        <nav className="space-y-0.5" aria-label="Sidebar">
          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Interview Kits</span>
          </Link>

          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <Code2 className="h-4 w-4" />
            <span>DSA Bank</span>
          </Link>

          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <GitBranch className="h-4 w-4" />
            <span>System Design</span>
          </Link>

          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <Brain className="h-4 w-4" />
            <span>AI &amp; ML Roles</span>
          </Link>

          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <Layers className="h-4 w-4" />
            <span>Backend &amp; Infra</span>
          </Link>

          <Link
            href="/dashboard"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <GraduationCap className="h-4 w-4" />
            <span>Internships</span>
          </Link>

          <Link
            href="/vellum-ai"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
              activeRoute === "vellum-ai"
                ? "bg-[#F3F4F6] text-[#111827]"
                : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            )}
          >
            <Brain className="h-4 w-4" />
            <span>Vellum AI</span>
          </Link>

          <Link
            href="/reports"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
              activeRoute === "reports"
                ? "bg-[#F3F4F6] text-[#111827]"
                : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            )}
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
          onClick={goDashboard}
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
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[#111827]">
              {recruiterName}
            </p>
            <p className="truncate text-[11px] text-[#6B7280]">
              {recruiterCompany}
            </p>
          </div>
        </Link>
      </div>
    </aside>
  );
}

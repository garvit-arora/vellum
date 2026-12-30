"use client";

import Link from "next/link";
import { ArrowLeft, Check, Eye, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { VellumMark } from "@/components/monochrome-glyphs";

const POLICIES = [
  {
    icon: UserCheck,
    title: "Zero Demographic Scoring",
    body: "No age, gender, ethnicity, college name, alma mater prestige, GPA, or photo/appearance signals are ever fed to the interview rubric or ranking engine.",
  },
  {
    icon: ShieldCheck,
    title: "Evidence-Linked Grading Only",
    body: "Every rubric score requires a verbatim quote from the candidate transcript, sandbox test output, or whiteboard architecture summary. Missing evidence produces null — never fabricated scores.",
  },
  {
    icon: Eye,
    title: "Fair Proctoring & 10-Warning Rule",
    body: "Fullscreen exit, tab switching, multiple display detection, camera occlusion, and off-screen absence each trigger a clear logged warning. Reaching 10 warnings closes the session automatically.",
  },
  {
    icon: Lock,
    title: "Resume Sanitization & Memory Hygiene",
    body: "Uploaded resumes are scrubbed of demographic markers before Hybrid RAG indexing. Omega Memory tracks technical prompt novelty so candidates never receive stale memorized questions.",
  },
];

export default function FairnessPolicyPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-6 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] hover:text-[#111827]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Kits</span>
          </Link>
          <span className="h-4 w-px bg-[#E5E7EB]" />
          <div className="flex items-center gap-2">
            <VellumMark className="h-4 w-4 text-[#6D28D9]" />
            <span className="font-display text-sm font-semibold">
              Fairness & Proctoring Policy
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="font-mono text-xs uppercase tracking-wider text-[#6D28D9]">
          Non-Negotiable Hiring Guardrails
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
          How Vellum Protects Fairness & Integrity
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] text-[#6B7280]">
          Every interview kit, resume parse, live voice turn, and rubric score
          runs under enforceable technical and fairness gates before reaching a
          recruiter.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {POLICIES.map((p) => {
            const Icon = p.icon;
            return (
              <section
                key={p.title}
                className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-6"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-4 font-display text-lg font-semibold text-[#111827]">
                  {p.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  {p.body}
                </p>
              </section>
            );
          })}
        </div>

        <section className="mt-8 rounded-2xl border border-[#E5E7EB] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#111827]">
            Prohibited Signals Checklist
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-sm text-[#374151]">
            {[
              "Age / date of birth",
              "Gender or pronoun inference",
              "College pedigree / tier weighting",
              "Facial expression or photo scoring",
              "Race, ethnicity, or religion",
              "Marital status or nationality",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#059669]" />
                <span>{item} (blocked)</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

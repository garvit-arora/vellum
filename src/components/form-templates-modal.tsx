"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import type { FormBlock } from "@/lib/form-types";
import { cn } from "@/lib/utils";

export interface FormTemplate {
  id: string;
  name: string;
  category: string;
  theme: "light" | "dark" | "blue" | "emerald";
  blocks: FormBlock[];
}

export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "tpl-backend",
    name: "Senior Backend Application",
    category: "Engineering",
    theme: "light",
    blocks: [
      { id: "t-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "t-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "t-3", type: "link", label: "LinkedIn", placeholder: "linkedin.com/in/your-profile" },
      { id: "t-4", type: "rating", label: "How confident are you with distributed systems?" },
      { id: "t-5", type: "long_text", label: "Describe a production outage or scaling bottleneck you solved", placeholder: "Context, root cause, fix, metrics..." },
      { id: "t-6", type: "date", label: "Preferred interview date" },
    ],
  },
  {
    id: "tpl-ai-ml",
    name: "AI & ML Engineer Intake",
    category: "AI & Data",
    theme: "blue",
    blocks: [
      { id: "a-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "a-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "a-3", type: "link", label: "GitHub", placeholder: "github.com/username" },
      { id: "a-4", type: "checkboxes", label: "Which stacks have you shipped?", options: ["PyTorch / Transformers", "RAG / Vector DBs", "Pandas / Data Pipelines", "LLM Evals & Observability"] },
      { id: "a-5", type: "long_text", label: "Share one AI system you built end to end", placeholder: "Architecture, latency, eval approach..." },
      { id: "a-6", type: "date", label: "Preferred interview date" },
    ],
  },
  {
    id: "tpl-frontend",
    name: "Staff Frontend Application",
    category: "Product",
    theme: "light",
    blocks: [
      { id: "f-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "f-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "f-3", type: "link", label: "Portfolio or GitHub", placeholder: "https://..." },
      { id: "f-4", type: "dropdown", label: "Years of frontend experience", options: ["1–2 years", "3–5 years", "5–8 years", "8+ years"] },
      { id: "f-5", type: "long_text", label: "Link a UI or interaction you're proud of and explain why", placeholder: "Performance, motion, accessibility..." },
    ],
  },
  {
    id: "tpl-intern",
    name: "Intern & Early Career Form",
    category: "Campus",
    theme: "emerald",
    blocks: [
      { id: "i-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "i-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "i-3", type: "link", label: "GitHub", placeholder: "github.com/username" },
      { id: "i-4", type: "multiple_choice", label: "Preferred engineering track", options: ["Backend / Distributed Systems", "Frontend / Full-Stack", "AI / Machine Learning"] },
      { id: "i-5", type: "long_text", label: "What's the coolest project you've built recently?", placeholder: "Keep it brief and specific..." },
    ],
  },
  {
    id: "tpl-architect",
    name: "System Architect Intake",
    category: "Leadership",
    theme: "dark",
    blocks: [
      { id: "s-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "s-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "s-3", type: "link", label: "LinkedIn", placeholder: "linkedin.com/in/your-profile" },
      { id: "s-4", type: "long_text", label: "Walk through a high-stakes architectural trade-off you owned", placeholder: "Options, decision, long-term impact..." },
      { id: "s-5", type: "date", label: "Preferred interview date" },
    ],
  },
  {
    id: "tpl-referral",
    name: "Quick Candidate Referral",
    category: "Internal",
    theme: "light",
    blocks: [
      { id: "r-1", type: "short_text", label: "Candidate full name", placeholder: "Name", required: true },
      { id: "r-2", type: "email", label: "Candidate email", placeholder: "candidate@example.com", required: true },
      { id: "r-3", type: "dropdown", label: "Recommended role", options: ["Senior Backend Engineer", "AI Software Engineer", "Staff Frontend Engineer", "SRE / Platform"] },
      { id: "r-4", type: "long_text", label: "Why do you recommend this candidate?", placeholder: "Strengths and work context..." },
    ],
  },
  {
    id: "tpl-feedback",
    name: "Candidate Experience Survey",
    category: "Feedback",
    theme: "light",
    blocks: [
      { id: "fb-1", type: "short_text", label: "Your name (optional)", placeholder: "Name" },
      { id: "fb-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "fb-3", type: "rating", label: "How clear were the interview questions?" },
      { id: "fb-4", type: "rating", label: "How smooth was the voice & coding experience?" },
      { id: "fb-5", type: "long_text", label: "Anything we can improve?", placeholder: "Share honest feedback..." },
    ],
  },
  {
    id: "tpl-design-eng",
    name: "Design Engineer Application",
    category: "Design",
    theme: "blue",
    blocks: [
      { id: "d-1", type: "short_text", label: "Full name", placeholder: "Your full name", required: true },
      { id: "d-2", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      { id: "d-3", type: "link", label: "Portfolio / Dribbble / GitHub", placeholder: "https://..." },
      { id: "d-4", type: "checkboxes", label: "Tools you love", options: ["Figma", "Framer Motion", "Tailwind CSS", "Three.js / WebGL"] },
      { id: "d-5", type: "date", label: "Preferred interview date" },
    ],
  },
];

export function FormTemplatesModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (tpl: FormTemplate) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = FORM_TEMPLATES.filter((t) => {
    const q = query.trim().toLowerCase();
    return (
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/45 px-4 py-8 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Choose a template
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Start quickly and customize every block in the editor.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1.5 sm:flex">
                  <Search className="h-3.5 w-3.5 text-[#9CA3AF]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search templates..."
                    className="w-40 bg-transparent text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto bg-[#FAFAFA] p-6 sm:grid-cols-2 lg:grid-cols-4">
              {filtered.map((tpl) => {
                const isDark = tpl.theme === "dark";
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onSelect(tpl)}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white text-left transition-all hover:-translate-y-0.5 hover:border-[#111827] hover:shadow-md"
                  >
                    {/* Mini visual form card preview */}
                    <div
                      className={cn(
                        "flex h-36 flex-col justify-between p-4",
                        tpl.theme === "dark"
                          ? "bg-[#111827]"
                          : tpl.theme === "blue"
                            ? "bg-[#EFF6FF]"
                            : tpl.theme === "emerald"
                              ? "bg-[#ECFDF5]"
                              : "bg-[#F9FAFB]"
                      )}
                    >
                      <div className="space-y-1.5">
                        <div
                          className={cn(
                            "h-2.5 w-3/4 rounded-full",
                            isDark ? "bg-white/80" : "bg-[#111827]/80"
                          )}
                        />
                        <div
                          className={cn(
                            "h-1.5 w-1/2 rounded-full",
                            isDark ? "bg-white/25" : "bg-[#9CA3AF]/45"
                          )}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div
                          className={cn(
                            "h-5 w-full rounded border",
                            isDark
                              ? "border-white/20 bg-white/10"
                              : "border-[#E5E7EB] bg-white"
                          )}
                        />
                        <div
                          className={cn(
                            "h-5 w-full rounded border",
                            isDark
                              ? "border-white/20 bg-white/10"
                              : "border-[#E5E7EB] bg-white"
                          )}
                        />
                        <div
                          className={cn(
                            "h-4 w-12 rounded",
                            isDark ? "bg-[#2563EB]" : "bg-[#111827]"
                          )}
                        />
                      </div>
                    </div>

                    <div className="p-3.5">
                      <p className="truncate text-[13px] font-semibold text-[#111827]">
                        {tpl.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6B7280]">
                        {tpl.category} · {tpl.blocks.length} blocks
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

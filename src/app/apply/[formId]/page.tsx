"use client";

import { use, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Loader2, Star } from "lucide-react";
import type { FormBlock, JobFormRecord } from "@/lib/form-store";
import { cn } from "@/lib/utils";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function formatDateLabel(d: Date): string {
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}

export default function ApplyJobFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = use(params);
  const [form, setForm] = useState<JobFormRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Dynamic block answers keyed by block.id
  const [answers, setAnswers] = useState<Record<string, string | string[] | number>>({});
  const [openDateBlockId, setOpenDateBlockId] = useState<string | null>(null);

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ inviteSent: boolean; email: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/forms?id=${encodeURIComponent(formId)}`)
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        const d = await r.json();
        if (d?.form) setForm(d.form);
        else setNotFound(true);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [formId]);

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevDays = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{ day: number; inMonth: boolean; date: Date }> = [];
    for (let i = offset - 1; i >= 0; i--) {
      cells.push({ day: prevDays - i, inMonth: false, date: new Date(viewYear, viewMonth - 1, prevDays - i) });
    }
    for (let d = 1; d <= days; d++) {
      cells.push({ day: d, inMonth: true, date: new Date(viewYear, viewMonth, d) });
    }
    while (cells.length < 42) {
      const next = cells.length - offset - days + 1;
      cells.push({ day: next, inMonth: false, date: new Date(viewYear, viewMonth + 1, next) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const blocks: FormBlock[] = useMemo(() => {
    if (!form) return [];
    if (form.blocks && form.blocks.length > 0) return form.blocks;
    // Legacy forms without blocks fallback
    return [
      { id: "blk-name", type: "short_text", label: "Full name", placeholder: "Your name", required: true },
      { id: "blk-email", type: "email", label: "Email", placeholder: "you@example.com", required: true },
      ...(form.askLinkedin ? [{ id: "blk-li", type: "link" as const, label: "LinkedIn", placeholder: "linkedin.com/in/your-profile" }] : []),
      ...(form.askGithub ? [{ id: "blk-gh", type: "link" as const, label: "GitHub", placeholder: "github.com/username" }] : []),
      ...(form.askExperience ? [{ id: "blk-exp", type: "long_text" as const, label: "Experience & Projects", placeholder: "What have you built?" }] : []),
      ...(form.askDate ? [{ id: "blk-date", type: "date" as const, label: "Preferred interview date" }] : []),
    ];
  }, [form]);

  const setVal = (id: string, val: string | string[] | number) => {
    setAnswers((prev) => ({ ...prev, [id]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    // Smartly resolve name, email, linkedin, github, date & labeled answers
    let resolvedName = "";
    let resolvedEmail = "";
    let resolvedLinkedin = "";
    let resolvedGithub = "";
    let resolvedDate = "";
    const labeledAnswers: Record<string, string | string[] | number> = {};

    for (const b of blocks) {
      if (b.type === "heading1" || b.type === "heading2" || b.type === "text" || b.type === "divider") {
        continue;
      }
      const v = answers[b.id];
      const strVal = Array.isArray(v) ? v.join(", ") : String(v ?? "").trim();
      if (b.required && !strVal) {
        setError(`Please fill out "${b.label}".`);
        return;
      }
      const lower = b.label.toLowerCase();
      if (!resolvedEmail && (b.type === "email" || lower.includes("email"))) {
        resolvedEmail = strVal;
      } else if (!resolvedName && lower.includes("name")) {
        resolvedName = strVal;
      } else if (!resolvedLinkedin && lower.includes("linkedin")) {
        resolvedLinkedin = strVal;
      } else if (!resolvedGithub && lower.includes("github")) {
        resolvedGithub = strVal;
      } else if (!resolvedDate && b.type === "date") {
        resolvedDate = strVal;
      }
      if (strVal) labeledAnswers[b.label || b.id] = v ?? "";
    }

    if (!resolvedEmail) {
      setError("Please provide an email address.");
      return;
    }
    if (!resolvedName) {
      resolvedName = resolvedEmail.split("@")[0] || "Candidate";
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formId: form.id,
          name: resolvedName,
          email: resolvedEmail,
          linkedin: resolvedLinkedin || undefined,
          github: resolvedGithub || undefined,
          preferredDate: resolvedDate || undefined,
          answers: labeledAnswers,
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not submit form.");
        return;
      }
      setSubmitted({
        inviteSent: Boolean(data.inviteSent),
        email: resolvedEmail,
        name: resolvedName,
      });
    } catch {
      setError("Network error submitting form.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
      </div>
    );
  }

  if (notFound || !form) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111827]">
          Form not found
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          This application link may be invalid or removed.
        </p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
          <Check className="h-6 w-6" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-[#111827]">
          Submitted
        </h1>
        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#6B7280]">
          {submitted.inviteSent
            ? `Thanks, ${submitted.name}! Your unique Round 1 interview link has been emailed to ${submitted.email}.`
            : `Thanks, ${submitted.name}! Your application has been recorded.`}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white px-6 py-16 text-[#111827] sm:py-24">
      <form onSubmit={handleSubmit} className="mx-auto max-w-[660px] space-y-6">
        <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[#111827] sm:text-[42px]">
          {form.headlinePrefix}{" "}
          {form.headlineAccent && (
            <span className="text-[#2563EB]">{form.headlineAccent}</span>
          )}
        </h1>

        <div className="space-y-6 pt-2">
          {blocks.map((block) => {
            if (block.type === "divider") {
              return <div key={block.id} className="h-px w-full bg-[#E5E7EB]" />;
            }
            if (block.type === "heading1") {
              return (
                <h2 key={block.id} className="pt-2 font-display text-2xl font-bold text-[#111827]">
                  {block.label}
                </h2>
              );
            }
            if (block.type === "heading2") {
              return (
                <h3 key={block.id} className="pt-1 font-display text-lg font-semibold text-[#111827]">
                  {block.label}
                </h3>
              );
            }
            if (block.type === "text") {
              return (
                <p key={block.id} className="text-sm leading-relaxed text-[#6B7280]">
                  {block.label}
                </p>
              );
            }

            const val = answers[block.id];

            return (
              <div key={block.id} className="space-y-2">
                <label className="block text-[15px] font-medium text-[#111827]">
                  {block.label}
                  {block.required && <span className="ml-1 text-[#DC2626]">*</span>}
                </label>

                {(block.type === "short_text" ||
                  block.type === "email" ||
                  block.type === "link" ||
                  block.type === "number") && (
                  <input
                    type={
                      block.type === "email"
                        ? "email"
                        : block.type === "number"
                          ? "number"
                          : "text"
                    }
                    required={block.required}
                    value={String(val ?? "")}
                    onChange={(e) => setVal(block.id, e.target.value)}
                    placeholder={block.placeholder}
                    className="h-11 w-full max-w-md rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15"
                  />
                )}

                {block.type === "long_text" && (
                  <textarea
                    rows={3}
                    required={block.required}
                    value={String(val ?? "")}
                    onChange={(e) => setVal(block.id, e.target.value)}
                    placeholder={block.placeholder}
                    className="w-full max-w-md rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15"
                  />
                )}

                {block.type === "multiple_choice" && (
                  <div className="space-y-2">
                    {(block.options ?? []).map((opt) => (
                      <label
                        key={opt}
                        className="flex cursor-pointer items-center gap-2.5 text-sm text-[#374151]"
                      >
                        <input
                          type="radio"
                          name={block.id}
                          checked={val === opt}
                          onChange={() => setVal(block.id, opt)}
                          className="h-4 w-4 accent-[#111827]"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {block.type === "checkboxes" && (
                  <div className="space-y-2">
                    {(block.options ?? []).map((opt) => {
                      const arr = Array.isArray(val) ? val : [];
                      const checked = arr.includes(opt);
                      return (
                        <label
                          key={opt}
                          className="flex cursor-pointer items-center gap-2.5 text-sm text-[#374151]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setVal(
                                block.id,
                                checked
                                  ? arr.filter((x) => x !== opt)
                                  : [...arr, opt]
                              )
                            }
                            className="h-4 w-4 accent-[#111827]"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {block.type === "dropdown" && (
                  <select
                    value={String(val ?? "")}
                    onChange={(e) => setVal(block.id, e.target.value)}
                    className="h-11 w-full max-w-md rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#111827] focus:border-[#2563EB]"
                  >
                    <option value="">Select an option</option>
                    {(block.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}

                {block.type === "rating" && (
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setVal(block.id, n)}
                        className="p-0.5"
                      >
                        <Star
                          className={cn(
                            "h-6 w-6 transition-colors",
                            Number(val ?? 0) >= n
                              ? "fill-[#FBBF24] text-[#FBBF24]"
                              : "text-[#D1D5DB]"
                          )}
                        />
                      </button>
                    ))}
                  </div>
                )}

                {block.type === "date" && (
                  <div className="max-w-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenDateBlockId((curr) =>
                          curr === block.id ? null : block.id
                        )
                      }
                      className="flex h-11 w-full items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm text-[#111827] hover:border-[#2563EB]"
                    >
                      <span className={val ? "text-[#111827]" : "text-[#9CA3AF]"}>
                        {val ? String(val) : "Pick a date"}
                      </span>
                    </button>
                    {openDateBlockId === block.id && (
                      <div className="mt-2 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xl">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">
                            {MONTHS[viewMonth]} {viewYear}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (viewMonth === 0) {
                                  setViewMonth(11);
                                  setViewYear((y) => y - 1);
                                } else setViewMonth((m) => m - 1);
                              }}
                              className="rounded p-1 hover:bg-[#F3F4F6]"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (viewMonth === 11) {
                                  setViewMonth(0);
                                  setViewYear((y) => y + 1);
                                } else setViewMonth((m) => m + 1);
                              }}
                              className="rounded p-1 hover:bg-[#F3F4F6]"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-7 text-center text-[10px] font-medium text-[#9CA3AF]">
                          {WEEKDAYS.map((w) => (
                            <span key={w}>{w}</span>
                          ))}
                        </div>
                        <div className="mt-1 grid grid-cols-7 gap-0.5 text-center">
                          {calendarCells.map((cell, ci) => {
                            const label = formatDateLabel(cell.date);
                            const selected = val === label;
                            return (
                              <button
                                key={ci}
                                type="button"
                                onClick={() => {
                                  setVal(block.id, label);
                                  setOpenDateBlockId(null);
                                }}
                                className={cn(
                                  "mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-xs",
                                  selected
                                    ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
                                    : cell.inMonth
                                      ? "text-[#111827] hover:bg-[#F3F4F6]"
                                      : "text-[#D1D5DB]"
                                )}
                              >
                                {cell.day}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && <p className="text-xs text-[#DC2626]">{error}</p>}

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111111] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Submit</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}

"use client";

import { use, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { JobFormRecord } from "@/lib/form-store";
import { cn } from "@/lib/utils";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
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

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [experience, setExperience] = useState("");

  // Interactive calendar state matching reference UI
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ inviteSent: boolean } | null>(null);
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
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{ day: number; inMonth: boolean; date: Date }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      cells.push({
        day: d,
        inMonth: false,
        date: new Date(viewYear, viewMonth - 1, d),
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        inMonth: true,
        date: new Date(viewYear, viewMonth, d),
      });
    }
    while (cells.length < 42) {
      const nextDay = cells.length - startOffset - daysInMonth + 1;
      cells.push({
        day: nextDay,
        inMonth: false,
        date: new Date(viewYear, viewMonth + 1, nextDay),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !name.trim() || !email.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formId: form.id,
          name: name.trim(),
          email: email.trim(),
          linkedin: linkedin.trim()
            ? `https://linkedin.com/in/${linkedin.trim()}`
            : undefined,
          github: github.trim()
            ? `https://github.com/${github.trim()}`
            : undefined,
          experience: experience.trim() || undefined,
          preferredDate: form.askDate ? formatDateLabel(selectedDate) : undefined,
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not submit application.");
        return;
      }
      setSubmitted({ inviteSent: Boolean(data.inviteSent) });
    } catch {
      setError("Network error submitting your application.");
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
          Job form not found
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          This application link may be invalid or no longer active.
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
          Application received
        </h1>
        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#6B7280]">
          {submitted.inviteSent
            ? `Thanks, ${name}! We've sent your unique Round 1 interview link to ${email}. Please check your inbox and use a laptop to join.`
            : `Thanks, ${name}! Your application for ${form.roleName} has been submitted to ${form.companyName}.`}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-16 text-[#111827] sm:py-24">
      <div className="mx-auto max-w-4xl">
        {/* Ditto reference editorial headline with crisp blue highlight */}
        <h1 className="max-w-2xl font-display text-3xl font-bold leading-[1.18] tracking-tight text-[#111827] sm:text-[42px]">
          {form.headlinePrefix}{" "}
          <span className="text-[#2563EB]">{form.headlineAccent}</span>
        </h1>
        {form.description && (
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#6B7280]">
            {form.description}
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          className={cn(
            "mt-12 grid grid-cols-1 gap-10",
            form.askDate ? "md:grid-cols-2 md:gap-14" : "max-w-md"
          )}
        >
          {/* Left column: Your details */}
          <div>
            <h2 className="text-lg font-semibold text-[#111827]">Your details</h2>
            <div className="mt-4 space-y-3">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15"
              />

              {form.askLinkedin && (
                <div className="flex h-11 w-full overflow-hidden rounded-lg border border-[#D1D5DB] bg-white focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-[#2563EB]/15">
                  <span className="flex shrink-0 select-none items-center border-r border-[#F3F4F6] bg-[#FAFAFA] px-3 text-xs text-[#6B7280]">
                    linkedin.com/in/
                  </span>
                  <input
                    value={linkedin}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const m = raw.match(/linkedin\.com\/in\/([^/?#]+)/i);
                      setLinkedin(
                        m
                          ? m[1]
                          : raw
                              .replace(/^https?:\/\/(www\.)?/i, "")
                              .replace(/^linkedin\.com\/in\//i, "")
                              .replace(/^\/+/, "")
                      );
                    }}
                    placeholder="your-profile"
                    className="min-w-0 flex-1 bg-transparent px-3 text-sm text-[#111827] placeholder-[#9CA3AF]"
                  />
                </div>
              )}

              {form.askGithub && (
                <div className="flex h-11 w-full overflow-hidden rounded-lg border border-[#D1D5DB] bg-white focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-[#2563EB]/15">
                  <span className="flex shrink-0 select-none items-center border-r border-[#F3F4F6] bg-[#FAFAFA] px-3 text-xs text-[#6B7280]">
                    github.com/
                  </span>
                  <input
                    value={github}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const m = raw.match(/github\.com\/([^/?#]+)/i);
                      setGithub(
                        m
                          ? m[1]
                          : raw
                              .replace(/^https?:\/\/(www\.)?/i, "")
                              .replace(/^github\.com\//i, "")
                              .replace(/^\/+/, "")
                      );
                    }}
                    placeholder="your-username"
                    className="min-w-0 flex-1 bg-transparent px-3 text-sm text-[#111827] placeholder-[#9CA3AF]"
                  />
                </div>
              )}

              {form.askExperience && (
                <textarea
                  rows={3}
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="Key projects, tech stack, or highlights..."
                  className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15"
                />
              )}
            </div>

            {error && <p className="mt-3 text-xs text-[#DC2626]">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-lg bg-[#2563EB] px-6 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.45)] transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Submit application</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right column: Pick a date (exact reference calendar UI!) */}
          {form.askDate && (
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">Pick a date</h2>
              <div className="mt-4 h-11 w-full rounded-lg border-2 border-[#2563EB]/70 bg-white px-3.5 text-sm leading-[40px] text-[#111827] shadow-[0_0_0_3px_rgba(37,99,235,0.12)]">
                {formatDateLabel(selectedDate)}
              </div>

              <div className="mt-2 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-[0_18px_45px_-20px_rgba(17,24,39,0.2)]">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-[#111827]">
                    {MONTHS[viewMonth]}{" "}
                    <span className="ml-1 font-normal text-[#6B7280]">
                      {viewYear}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={prevMonth}
                      className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={nextMonth}
                      className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-y-2 text-center text-xs font-medium text-[#9CA3AF]">
                  {WEEKDAYS.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="mt-2 grid grid-cols-7 gap-1 text-center text-sm">
                  {calendarCells.map((cell, idx) => {
                    const isSelected =
                      cell.date.getFullYear() === selectedDate.getFullYear() &&
                      cell.date.getMonth() === selectedDate.getMonth() &&
                      cell.date.getDate() === selectedDate.getDate();
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedDate(cell.date);
                          setViewMonth(cell.date.getMonth());
                          setViewYear(cell.date.getFullYear());
                        }}
                        className={cn(
                          "mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-sm transition-colors",
                          isSelected
                            ? "bg-[#EFF6FF] font-semibold text-[#2563EB] ring-1 ring-[#2563EB]/30"
                            : cell.inMonth
                              ? "text-[#111827] hover:bg-[#F3F4F6]"
                              : "text-[#D1D5DB] hover:bg-[#F9FAFB]"
                        )}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

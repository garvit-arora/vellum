"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
} from "lucide-react";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import type { JobFormRecord } from "@/lib/form-store";
import { cn } from "@/lib/utils";

export default function JobFormsBuilderPage() {
  const router = useRouter();
  const [authOk, setAuthOk] = useState(false);
  const [forms, setForms] = useState<JobFormRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [headlinePrefix, setHeadlinePrefix] = useState(
    "Let's schedule an interview to learn more about"
  );
  const [headlineAccent, setHeadlineAccent] = useState("your experience.");
  const [kitId, setKitId] = useState(EXPANDED_ROLE_KITS[0].id);
  const [description, setDescription] = useState(
    "Share your technical highlights below and pick a preferred date. You'll receive your Round 1 link immediately."
  );
  const [askLinkedin, setAskLinkedin] = useState(true);
  const [askGithub, setAskGithub] = useState(true);
  const [askExperience, setAskExperience] = useState(true);
  const [askDate, setAskDate] = useState(true);
  const [autoSendInvite, setAutoSendInvite] = useState(true);

  const [roleOpen, setRoleOpen] = useState(false);
  const roleRef = useRef<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  useEffect(() => {
    if (!roleOpen) return;
    const onClick = (e: MouseEvent) => {
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setRoleOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [roleOpen]);

  const loadForms = useCallback(async () => {
    try {
      const res = await fetch("/api/forms");
      if (!res.ok) return;
      const d = await res.json();
      const list: JobFormRecord[] = Array.isArray(d.forms) ? d.forms : [];
      setForms(list);
      if (list.length > 0 && !activeId) {
        const f = list[0];
        setActiveId(f.id);
        setHeadlinePrefix(f.headlinePrefix);
        setHeadlineAccent(f.headlineAccent);
        setKitId(f.kitId);
        setDescription(f.description);
        setAskLinkedin(f.askLinkedin);
        setAskGithub(f.askGithub);
        setAskExperience(f.askExperience);
        setAskDate(f.askDate);
        setAutoSendInvite(f.autoSendInvite);
      }
    } catch {
      // Ignore
    }
  }, [activeId]);

  useEffect(() => {
    if (authOk) void loadForms();
  }, [authOk, loadForms]);

  const selectedKit = useMemo(
    () => EXPANDED_ROLE_KITS.find((k) => k.id === kitId) ?? EXPANDED_ROLE_KITS[0],
    [kitId]
  );

  const activeForm = useMemo(
    () => forms.find((f) => f.id === activeId) ?? null,
    [forms, activeId]
  );

  const handleNewForm = () => {
    setActiveId(null);
    setHeadlinePrefix("Let's schedule an interview to learn more about");
    setHeadlineAccent("your experience.");
    setKitId(EXPANDED_ROLE_KITS[0].id);
    setDescription(
      "Share your technical highlights below and pick a preferred date."
    );
    setNotice(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const companyName =
        typeof window !== "undefined"
          ? window.localStorage.getItem("vellum_recruiter_company") || "Hiring Team"
          : "Hiring Team";
      const res = await fetch("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeId || undefined,
          headlinePrefix,
          headlineAccent,
          kitId,
          roleName: selectedKit.role,
          companyName,
          description,
          autoSendInvite,
          askLinkedin,
          askGithub,
          askExperience,
          askDate,
        }),
      });
      const data = await res.json();
      if (res.ok && data.form) {
        const saved: JobFormRecord = data.form;
        setActiveId(saved.id);
        setForms((prev) =>
          prev.some((f) => f.id === saved.id)
            ? prev.map((f) => (f.id === saved.id ? saved : f))
            : [saved, ...prev]
        );
        setNotice("Form published! Share the public link below.");
      }
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (id: string) => {
    const url = `${window.location.origin}/apply/${id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 2000);
  };

  if (!authOk) return null;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-white text-[#111827]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span className="h-5 w-px bg-[#E5E7EB]" />
          <FileText className="h-4 w-4 text-[#111827]" />
          <span className="text-sm font-semibold">Job Posting Forms</span>
        </div>

        <div className="flex items-center gap-2">
          {activeForm && (
            <>
              <button
                type="button"
                onClick={() => void copyLink(activeForm.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedId === activeForm.id ? "Copied!" : "Copy link"}</span>
              </button>
              <Link
                href={`/apply/${activeForm.id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Preview</span>
              </Link>
            </>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{activeId ? "Save changes" : "Publish form"}</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Saved forms list */}
        <aside className="hidden w-56 shrink-0 flex-col border-r border-[#E5E7EB] bg-white p-3 md:flex">
          <button
            type="button"
            onClick={handleNewForm}
            className="mb-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D1D5DB] text-xs font-medium text-[#111827] hover:border-[#111827]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Form</span>
          </button>
          <div className="flex-1 space-y-1 overflow-y-auto">
            {forms.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setActiveId(f.id);
                  setHeadlinePrefix(f.headlinePrefix);
                  setHeadlineAccent(f.headlineAccent);
                  setKitId(f.kitId);
                  setDescription(f.description);
                  setAskLinkedin(f.askLinkedin);
                  setAskGithub(f.askGithub);
                  setAskExperience(f.askExperience);
                  setAskDate(f.askDate);
                  setAutoSendInvite(f.autoSendInvite);
                }}
                className={cn(
                  "flex w-full flex-col rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  f.id === activeId
                    ? "bg-[#EFF6FF] text-[#1D4ED8]"
                    : "text-[#4B5563] hover:bg-[#F9FAFB]"
                )}
              >
                <span className="truncate font-medium">{f.roleName}</span>
                <span className="text-[11px] text-[#9CA3AF]">
                  {f.submissions.length} submissions
                </span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main split builder + live preview */}
        <main className="flex-1 overflow-y-auto bg-[#FAFAFA] p-6 sm:p-10">
          <div className="mx-auto max-w-5xl space-y-6">
            {notice && (
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs font-medium text-[#1D4ED8]">
                {notice}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Settings */}
              <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-5">
                <h2 className="font-display text-base font-semibold">
                  Form Settings
                </h2>

                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Target Role
                  </label>
                  <div className="relative mt-1" ref={roleRef}>
                    <button
                      type="button"
                      onClick={() => setRoleOpen((o) => !o)}
                      className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#D1D5DB] bg-white px-3 text-left text-xs font-medium text-[#111827] hover:border-[#2563EB]"
                    >
                      <span className="truncate">{selectedKit.role}</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                    </button>
                    <AnimatePresence>
                      {roleOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          className="absolute left-0 right-0 top-11 z-50 max-h-56 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xl"
                        >
                          {EXPANDED_ROLE_KITS.map((k) => (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() => {
                                setKitId(k.id);
                                setRoleOpen(false);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-[#374151] hover:bg-[#F3F4F6]"
                            >
                              <span className="truncate">{k.role}</span>
                              {k.id === kitId && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                              )}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Headline
                  </label>
                  <input
                    value={headlinePrefix}
                    onChange={(e) => setHeadlinePrefix(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D1D5DB] px-3 text-xs focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Highlighted blue phrase
                  </label>
                  <input
                    value={headlineAccent}
                    onChange={(e) => setHeadlineAccent(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D1D5DB] px-3 text-xs text-[#2563EB] focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-2 border-t border-[#F3F4F6] pt-3 text-xs text-[#374151]">
                  {[
                    ["Include LinkedIn field", askLinkedin, setAskLinkedin],
                    ["Include GitHub field", askGithub, setAskGithub],
                    ["Include Projects / Experience", askExperience, setAskExperience],
                    ["Include Calendar Date Picker", askDate, setAskDate],
                    ["Auto-send Round 1 invite email", autoSendInvite, setAutoSendInvite],
                  ].map(([label, val, setter]) => (
                    <label
                      key={label as string}
                      className="flex cursor-pointer items-center gap-2.5"
                    >
                      <input
                        type="checkbox"
                        checked={val as boolean}
                        onChange={(e) =>
                          (setter as (b: boolean) => void)(e.target.checked)
                        }
                        className="h-4 w-4 accent-[#2563EB]"
                      />
                      <span>{label as string}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Live preview card matching reference screenshot */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-sm lg:col-span-7">
                <p className="mb-4 font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                  Live Candidate Preview
                </p>
                <h3 className="font-display text-2xl font-bold leading-snug text-[#111827]">
                  {headlinePrefix}{" "}
                  <span className="text-[#2563EB]">{headlineAccent}</span>
                </h3>
                <p className="mt-2 text-xs text-[#6B7280]">{description}</p>

                <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#111827]">
                      Your details
                    </p>
                    <div className="h-9 rounded-lg border border-[#E5E7EB] px-3 text-xs leading-9 text-[#9CA3AF]">
                      Full name
                    </div>
                    <div className="h-9 rounded-lg border border-[#E5E7EB] px-3 text-xs leading-9 text-[#9CA3AF]">
                      you@example.com
                    </div>
                    {askLinkedin && (
                      <div className="h-9 rounded-lg border border-[#E5E7EB] px-3 text-xs leading-9 text-[#9CA3AF]">
                        linkedin.com/in/…
                      </div>
                    )}
                    {askGithub && (
                      <div className="h-9 rounded-lg border border-[#E5E7EB] px-3 text-xs leading-9 text-[#9CA3AF]">
                        github.com/…
                      </div>
                    )}
                    <div className="mt-2 inline-flex h-9 items-center rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white">
                      Submit application →
                    </div>
                  </div>
                  {askDate && (
                    <div>
                      <p className="text-xs font-semibold text-[#111827]">
                        Pick a date
                      </p>
                      <div className="mt-2.5 h-9 rounded-lg border-2 border-[#2563EB]/60 px-3 text-xs leading-8 text-[#111827]">
                        Today
                      </div>
                      <div className="mt-2 rounded-xl border border-[#E5E7EB] p-3 text-center text-[11px] text-[#6B7280]">
                        Interactive calendar picker
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Submissions */}
            {activeForm && (
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <h2 className="font-display text-sm font-semibold">
                  Submissions ({activeForm.submissions.length})
                </h2>
                {activeForm.submissions.length === 0 ? (
                  <p className="mt-2 text-xs text-[#9CA3AF]">
                    No applications yet. Copy and share your public form link.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#F3F4F6]">
                    {activeForm.submissions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#111827]">{s.name}</p>
                          <p className="text-[#6B7280]">
                            {s.email}
                            {s.preferredDate ? ` · Preferred: ${s.preferredDate}` : ""}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                            s.inviteSent
                              ? "bg-[#ECFDF5] text-[#047857]"
                              : "bg-[#F3F4F6] text-[#6B7280]"
                          )}
                        >
                          {s.inviteSent ? "Invite sent" : "Saved"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

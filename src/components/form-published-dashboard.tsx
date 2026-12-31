"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Inbox,
  Mail,
  Pencil,
  Workflow,
} from "lucide-react";
import type { JobFormRecord } from "@/lib/form-store";
import { cn } from "@/lib/utils";

type PubTab = "insights" | "submissions" | "share" | "integrations" | "settings";

export function FormPublishedDashboard({
  form,
  onBackToWorkspace,
  onEdit,
  onToggleAutoInvite,
}: {
  form: JobFormRecord;
  onBackToWorkspace: () => void;
  onEdit: () => void;
  onToggleAutoInvite: (val: boolean) => void;
}) {
  const [tab, setTab] = useState<PubTab>("share");
  const [copied, setCopied] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState<string | null>(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/apply/${form.id}`
      : `/apply/${form.id}`;

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const copyEmbed = async (mode: "Standard" | "Popup" | "Full page") => {
    const snippet =
      mode === "Full page"
        ? `<iframe src="${shareUrl}" style="width:100%;height:100vh;border:0;" title="${form.headlinePrefix}"></iframe>`
        : mode === "Popup"
          ? `<a href="${shareUrl}" target="_blank" rel="noopener">Apply for ${form.roleName}</a>`
          : `<iframe src="${shareUrl}" width="100%" height="620" frameborder="0" title="${form.headlinePrefix}"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      // Ignore
    }
    setCopiedEmbed(mode);
    window.setTimeout(() => setCopiedEmbed(null), 1800);
  };

  const downloadCsv = () => {
    const headers = ["Submitted At", "Name", "Email", "Preferred Date", "Invite Sent"];
    const rows = form.submissions.map((s) => [
      s.submittedAt,
      `"${(s.name || "").replace(/"/g, '""')}"`,
      s.email,
      s.preferredDate || "",
      s.inviteSent ? "Yes" : "No",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${form.roleName.toLowerCase().replace(/\s+/g, "-")}-submissions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const TABS: Array<{ id: PubTab; label: string }> = [
    { id: "insights", label: "Insights" },
    { id: "submissions", label: "Submissions" },
    { id: "share", label: "Share" },
    { id: "integrations", label: "Integrations" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
      {/* Top breadcrumb bar matching Tally published view */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#F3F4F6] px-5">
        <div className="flex min-w-0 items-center gap-2 text-xs text-[#6B7280]">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="shrink-0 hover:text-[#111827]"
          >
            My workspace
          </button>
          <span className="text-[#D1D5DB]">/</span>
          <span className="truncate font-medium text-[#111827]">
            {form.headlinePrefix || form.roleName}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void copyShare()}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied!" : "Copy share link"}</span>
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-10 sm:px-14">
        <div className="mx-auto max-w-4xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827]">
            {form.headlinePrefix || form.roleName}
          </h1>

          {/* Tally Tabs */}
          <div className="mt-5 flex items-center gap-6 border-b border-[#E5E7EB]">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative pb-3 text-sm font-medium transition-colors",
                  tab === t.id
                    ? "text-[#111827]"
                    : "text-[#6B7280] hover:text-[#111827]"
                )}
              >
                {t.label}
                {tab === t.id && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#111827]" />
                )}
              </button>
            ))}
          </div>

          {/* SHARE TAB */}
          {tab === "share" && (
            <div className="mt-8 space-y-12">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
                <div className="md:col-span-7">
                  <h2 className="text-base font-semibold text-[#111827]">
                    Share Link
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                    Your form is published and ready to share with candidates.
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <input
                      readOnly
                      value={shareUrl}
                      className="h-10 min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-[#FAFAFA] px-3 text-xs text-[#111827]"
                    />
                    <button
                      type="button"
                      onClick={() => void copyShare()}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#27272A]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <Link
                    href={`/apply/${form.id}`}
                    target="_blank"
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    <span>Open live form</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {/* Link Preview Card */}
                <div className="md:col-span-5">
                  <h2 className="text-base font-semibold text-[#111827]">
                    Link Preview
                  </h2>
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2">
                      <img src="/vellum.png" alt="Vellum" className="h-4 w-4 rounded" />
                      <span className="text-xs font-semibold text-[#111827]">Vellum</span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-[#2563EB]">
                      {form.headlinePrefix || form.roleName}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      Apply for {form.roleName} at {form.companyName}.
                    </p>
                  </div>
                </div>
              </div>

              {/* Embed Form Cards */}
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  Embed Form
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Click any layout below to copy its embed code.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {(["Standard", "Popup", "Full page"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => void copyEmbed(mode)}
                      className="group rounded-xl border border-[#E5E7EB] bg-white p-4 text-center transition-all hover:border-[#111827]"
                    >
                      <div className="mx-auto flex h-24 w-full flex-col justify-between rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                        <div className="flex gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D1D5DB]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D1D5DB]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D1D5DB]" />
                        </div>
                        <div
                          className={cn(
                            "rounded bg-[#DDD6FE]",
                            mode === "Full page"
                              ? "h-14 w-full"
                              : mode === "Popup"
                                ? "ml-auto h-8 w-10"
                                : "h-8 w-full"
                          )}
                        />
                      </div>
                      <p className="mt-2.5 text-xs font-semibold text-[#111827]">
                        {copiedEmbed === mode ? "Copied snippet!" : mode}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* INSIGHTS TAB */}
          {tab === "insights" && (
            <div className="mt-8 space-y-8">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Submissions", String(form.submissions.length)],
                  [
                    "Invites Sent",
                    String(form.submissions.filter((s) => s.inviteSent).length),
                  ],
                  ["Fields", String(form.blocks?.length ?? 5)],
                  ["Role", form.roleName.split(" ")[0]],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                  >
                    <p className="text-xs text-[#6B7280]">{label}</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#111827]">
                      {val}
                    </p>
                  </div>
                ))}
              </div>

              {form.submissions.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F3F4F6] py-16 text-center">
                  <Inbox className="h-8 w-8 text-[#9CA3AF]" />
                  <p className="mt-3 text-sm font-semibold text-[#111827]">
                    No completed submissions yet
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Your form is published and ready to share.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("share")}
                    className="mt-4 rounded-md bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    Share
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SUBMISSIONS TAB */}
          {tab === "submissions" && (
            <div className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-medium text-[#111827]">
                  All <strong>{form.submissions.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Submitted at</th>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Invite</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {form.submissions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-[#9CA3AF]">
                          No submissions yet.
                        </td>
                      </tr>
                    ) : (
                      form.submissions.map((s) => (
                        <tr key={s.id}>
                          <td className="px-4 py-3 text-[#6B7280]">
                            {new Date(s.submittedAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#111827]">
                            {s.name}
                          </td>
                          <td className="px-4 py-3 text-[#374151]">{s.email}</td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                s.inviteSent
                                  ? "bg-[#ECFDF5] text-[#047857]"
                                  : "bg-[#F3F4F6] text-[#6B7280]"
                              )}
                            >
                              {s.inviteSent ? "Sent" : "Saved"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INTEGRATIONS TAB */}
          {tab === "integrations" && (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { icon: Activity, name: "Future AGI Knowledge Base", desc: "Auto-syncs scrubbed candidate answers to KB", status: "Connected" },
                { icon: Mail, name: "Resend Email Invites", desc: "Sends Round 1 link + 5 rules on submit", status: "Connected" },
                { icon: Workflow, name: "Workflows & Google Sheets", desc: "Trigger periodic batch invites from sheets", status: "Open", href: "/workflows" },
                { icon: Database, name: "MongoDB Atlas", desc: "Stores forms, submissions, and tokens", status: "Connected" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.name} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                    <Icon className="h-5 w-5 text-[#111827]" />
                    <h3 className="mt-3 text-sm font-semibold text-[#111827]">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                      {item.desc}
                    </p>
                    {item.href ? (
                      <Link
                        href={item.href}
                        className="mt-3 inline-block text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        Configure →
                      </Link>
                    ) : (
                      <span className="mt-3 inline-block text-xs font-medium text-[#059669]">
                        ● {item.status}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* SETTINGS TAB */}
          {tab === "settings" && (
            <div className="mt-8 divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB] bg-white px-6">
              <div className="flex items-center justify-between py-5">
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Auto-send Round 1 invite email
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Automatically email every applicant their unique interview link on submit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoInvite(!form.autoSendInvite)}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    form.autoSendInvite ? "bg-[#2563EB]" : "bg-[#D1D5DB]"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 rounded-full bg-white transition-transform",
                      form.autoSendInvite ? "translate-x-4" : "translate-x-0.5"
                    )}
                  />
                </button>
              </div>
              <div className="flex items-center justify-between py-5">
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Linked Interview Role
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">{form.roleName}</p>
                </div>
                <button
                  type="button"
                  onClick={onEdit}
                  className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
                >
                  Change in editor
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

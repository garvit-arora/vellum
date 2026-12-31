"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileType,
  Image as ImageIcon,
  Loader2,
  ThumbsUp,
  X,
} from "lucide-react";
import type { FormBlock } from "@/lib/form-types";
import { cn } from "@/lib/utils";

export function FormImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: (title: string, blocks: FormBlock[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [accept, setAccept] = useState(".json,.csv,.md,.txt,.pdf,.docx");
  const [sourceTag, setSourceTag] = useState("file");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const [typeformOpen, setTypeformOpen] = useState(false);
  const [typeformInput, setTypeformInput] = useState("");

  const pickFile = (acceptExt: string, tag: string) => {
    setError(null);
    setAccept(acceptExt);
    setSourceTag(tag);
    window.setTimeout(() => fileRef.current?.click(), 0);
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("source", sourceTag);
      form.append("file", file);
      const res = await fetch("/api/forms/import", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Import failed.");
        return;
      }
      onImported(data.title, data.blocks);
      onClose();
    } catch {
      setError("Network error importing form.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleTypeformImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeformInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("source", "typeform");
      form.append("text", typeformInput.trim());
      const res = await fetch("/api/forms/import", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not import Typeform schema.");
        return;
      }
      onImported(data.title, data.blocks);
      setTypeformOpen(false);
      setTypeformInput("");
      onClose();
    } catch {
      setError("Network error importing Typeform.");
    } finally {
      setBusy(false);
    }
  };

  const DOC_OPTIONS = [
    { label: "JSON", accept: ".json", tag: "json", icon: FileCode2 },
    { label: "CSV", accept: ".csv,.xlsx,.xls", tag: "csv", icon: FileSpreadsheet },
    { label: "Markdown", accept: ".md,.txt", tag: "markdown", icon: FileType },
    { label: "PDF", accept: ".pdf", tag: "pdf", icon: FileText },
    { label: "Image / screenshot", accept: "image/*", tag: "image", icon: ImageIcon },
    { label: "Word", accept: ".doc,.docx,.txt", tag: "word", icon: FileText },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#F3F4F6] px-6 py-4">
              <h2 className="font-display text-base font-bold text-[#111827]">
                Import form
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
            />

            <div className="space-y-4 p-4">
              {/* Form builders */}
              <div>
                <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#6B7280]">
                  Form builders
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTypeformOpen((v) => !v)}
                  className="flex w-full items-center gap-3 rounded-lg bg-[#F9FAFB] px-3 py-2.5 text-left text-sm font-medium text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-[#111827] text-[10px] font-bold text-white">
                    T
                  </span>
                  <span>Typeform</span>
                </button>

                {typeformOpen && (
                  <form onSubmit={handleTypeformImport} className="mt-2 flex gap-2 px-2">
                    <input
                      value={typeformInput}
                      onChange={(e) => setTypeformInput(e.target.value)}
                      placeholder="Paste Typeform JSON or question list..."
                      className="h-9 flex-1 rounded-lg border border-[#D1D5DB] px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      Import
                    </button>
                  </form>
                )}

                <div className="mt-1 flex items-center justify-between px-3 py-2 text-sm text-[#9CA3AF]">
                  <div className="flex items-center gap-3">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-[#7C3AED] text-[10px] font-bold text-white">
                      G
                    </span>
                    <span className="font-medium text-[#4B5563]">Google Forms</span>
                    <span className="text-xs text-[#9CA3AF]">Not available yet</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVotes((v) => ({ ...v, gforms: !v.gforms }))
                    }
                    className={cn(
                      "rounded-md border p-1.5 transition-colors",
                      votes.gforms
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                        : "border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB]"
                    )}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Documents & images */}
              <div>
                <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#6B7280]">
                  Documents &amp; images
                </p>
                <div className="space-y-0.5">
                  {DOC_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={busy}
                        onClick={() => pickFile(opt.accept, opt.tag)}
                        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50"
                      >
                        <Icon className="h-4 w-4 text-[#6B7280]" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}

                  <div className="flex items-center justify-between px-3 py-2 text-sm text-[#9CA3AF]">
                    <div className="flex items-center gap-3">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-[#2563EB] text-[10px] font-bold text-white">
                        D
                      </span>
                      <span className="font-medium text-[#4B5563]">Google Docs</span>
                      <span className="text-xs text-[#9CA3AF]">Not available yet</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setVotes((v) => ({ ...v, gdocs: !v.gdocs }))
                      }
                      className={cn(
                        "rounded-md border p-1.5 transition-colors",
                        votes.gdocs
                          ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                          : "border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB]"
                      )}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {busy && (
                <div className="flex items-center gap-2 px-3 text-xs text-[#2563EB]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Converting into editable form blocks…</span>
                </div>
              )}
              {error && (
                <p className="px-3 text-xs text-[#DC2626]">{error}</p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

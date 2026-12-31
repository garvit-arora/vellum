"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlignLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  GitBranch,
  GripVertical,
  Hash,
  Heading1,
  Heading2,
  History,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Mail,
  Minus,
  Plus,
  Radio,
  Search,
  Settings,
  Brain,
  Star,
  Trash2,
  Type,
  Workflow,
  X,
} from "lucide-react";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { FormPublishedDashboard } from "@/components/form-published-dashboard";
import {
  FormTemplatesModal,
  type FormTemplate,
} from "@/components/form-templates-modal";
import { FormImportModal } from "@/components/form-import-modal";
import {
  defaultFormBlocks,
  type FormBlock,
  type FormBlockType,
  type JobFormRecord,
} from "@/lib/form-types";
import { cn } from "@/lib/utils";

interface CatalogItem {
  type: FormBlockType;
  label: string;
  group: "Questions" | "Layout blocks";
  description: string;
  defaultLabel: string;
  defaultPlaceholder?: string;
  defaultOptions?: string[];
  icon: typeof Type;
}

const BLOCK_CATALOG: CatalogItem[] = [
  {
    type: "short_text",
    label: "Short answer",
    group: "Questions",
    description: "Collect a brief single-line answer like a name or role.",
    defaultLabel: "Short question",
    defaultPlaceholder: "Type your answer...",
    icon: Type,
  },
  {
    type: "long_text",
    label: "Long answer",
    group: "Questions",
    description: "Use this for long form answers without character limits.",
    defaultLabel: "Tell us a bit more about yourself",
    defaultPlaceholder: "Write your response...",
    icon: AlignLeft,
  },
  {
    type: "multiple_choice",
    label: "Multiple choice",
    group: "Questions",
    description: "Let candidates choose one option from a list.",
    defaultLabel: "Which area excites you most?",
    defaultOptions: ["Backend & Systems", "Frontend & UI", "AI & Data"],
    icon: CircleDot,
  },
  {
    type: "checkboxes",
    label: "Checkboxes",
    group: "Questions",
    description: "Use this to insert a question where candidates can select multiple answers.",
    defaultLabel: "Which technologies have you shipped in production?",
    defaultOptions: ["TypeScript / Node.js", "Python / FastAPI", "Kubernetes / Go"],
    icon: CheckSquare,
  },
  {
    type: "dropdown",
    label: "Dropdown",
    group: "Questions",
    description: "A compact menu to pick one option from many.",
    defaultLabel: "Years of experience",
    defaultOptions: ["0–1 years", "1–3 years", "3–5 years", "5+ years"],
    icon: ChevronDown,
  },
  {
    type: "number",
    label: "Number",
    group: "Questions",
    description: "Accept numeric answers like years of experience.",
    defaultLabel: "Years of relevant experience",
    defaultPlaceholder: "e.g. 4",
    icon: Hash,
  },
  {
    type: "email",
    label: "Email",
    group: "Questions",
    description: "Collect a validated email address to send the Round 1 invite.",
    defaultLabel: "Email",
    defaultPlaceholder: "you@example.com",
    icon: Mail,
  },
  {
    type: "link",
    label: "Link",
    group: "Questions",
    description: "Collect formatted links like LinkedIn, GitHub, or portfolio URLs.",
    defaultLabel: "Add your portfolio or GitHub link",
    defaultPlaceholder: "https://github.com/username",
    icon: Link2,
  },
  {
    type: "date",
    label: "Date",
    group: "Questions",
    description: "Let candidates choose a preferred interview date using a calendar.",
    defaultLabel: "Preferred interview date",
    icon: Calendar,
  },
  {
    type: "rating",
    label: "Rating",
    group: "Questions",
    description: "A visual 5-star self-rating or confidence scale.",
    defaultLabel: "How comfortable are you with system design?",
    icon: Star,
  },
  {
    type: "heading1",
    label: "Heading 1",
    group: "Layout blocks",
    description: "Large section title inside the form.",
    defaultLabel: "About your experience",
    icon: Heading1,
  },
  {
    type: "heading2",
    label: "Heading 2",
    group: "Layout blocks",
    description: "Sub-section heading for grouping questions.",
    defaultLabel: "Technical background",
    icon: Heading2,
  },
  {
    type: "text",
    label: "Text",
    group: "Layout blocks",
    description: "Add helpful instructions or context between questions.",
    defaultLabel: "Answer honestly. We review every submission carefully.",
    icon: AlignLeft,
  },
  {
    type: "divider",
    label: "Divider",
    group: "Layout blocks",
    description: "Insert a subtle horizontal hairline between sections.",
    defaultLabel: "",
    icon: Minus,
  },
];

function BlockPreviewExample({ item }: { item: CatalogItem }) {
  return (
    <div className="space-y-3">
      <p className="text-[15px] font-semibold text-[#111827]">
        {item.defaultLabel || "Section divider"}
      </p>
      {item.type === "short_text" && (
        <div className="h-10 w-full max-w-sm rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm leading-10 text-[#9CA3AF]">
          {item.defaultPlaceholder}
        </div>
      )}
      {item.type === "long_text" && (
        <div className="h-24 w-full max-w-sm rounded-lg border border-[#D1D5DB] bg-white p-3 text-sm text-[#9CA3AF]">
          {item.defaultPlaceholder}
        </div>
      )}
      {item.type === "multiple_choice" && (
        <div className="space-y-2">
          {(item.defaultOptions ?? []).map((opt) => (
            <div key={opt} className="flex items-center gap-2.5 text-sm text-[#374151]">
              <span className="h-4 w-4 rounded-full border border-[#D1D5DB]" />
              <span>{opt}</span>
            </div>
          ))}
        </div>
      )}
      {item.type === "checkboxes" && (
        <div className="space-y-2">
          {(item.defaultOptions ?? []).map((opt) => (
            <div key={opt} className="flex items-center gap-2.5 text-sm text-[#374151]">
              <span className="h-4 w-4 rounded border border-[#D1D5DB]" />
              <span>{opt}</span>
            </div>
          ))}
        </div>
      )}
      {item.type === "dropdown" && (
        <div className="flex h-10 w-full max-w-xs items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#6B7280]">
          <span>Select an option</span>
          <ChevronDown className="h-4 w-4" />
        </div>
      )}
      {item.type === "number" && (
        <div className="h-10 w-36 rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm leading-10 text-[#9CA3AF]">
          {item.defaultPlaceholder}
        </div>
      )}
      {item.type === "email" && (
        <div className="flex h-10 w-full max-w-xs items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#9CA3AF]">
          <span>{item.defaultPlaceholder}</span>
          <span>@</span>
        </div>
      )}
      {item.type === "link" && (
        <div className="h-10 w-full max-w-xs rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm leading-10 text-[#111827]">
          https://vellum.app
        </div>
      )}
      {item.type === "date" && (
        <div className="flex h-10 w-full max-w-xs items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#6B7280]">
          <span>Pick a date</span>
          <Calendar className="h-4 w-4" />
        </div>
      )}
      {item.type === "rating" && (
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              className={cn(
                "h-6 w-6",
                n <= 4
                  ? "fill-[#FBBF24] text-[#FBBF24]"
                  : "text-[#9CA3AF]"
              )}
            />
          ))}
        </div>
      )}
      {item.type === "heading1" && (
        <p className="font-display text-2xl font-bold text-[#111827]">Heading 1</p>
      )}
      {item.type === "heading2" && (
        <p className="font-display text-lg font-semibold text-[#111827]">Heading 2</p>
      )}
      {item.type === "text" && (
        <p className="text-sm text-[#6B7280]">{item.defaultLabel}</p>
      )}
      {item.type === "divider" && <div className="h-px w-full bg-[#E5E7EB]" />}
    </div>
  );
}

export default function TallyStyleFormBuilderPage() {
  const router = useRouter();
  const [authOk, setAuthOk] = useState(false);
  const [recruiterName, setRecruiterName] = useState("Recruiter");
  const [recruiterCompany, setRecruiterCompany] = useState("");

  const [forms, setForms] = useState<JobFormRecord[]>([]);
  const [view, setView] = useState<"workspace" | "editor" | "published">("workspace");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [publishedForm, setPublishedForm] = useState<JobFormRecord | null>(null);

  // Bottom-right "Create with AI" floating popup (matches Tally AI screenshot!)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<
    Array<{ role: "user" | "ai"; text: string }>
  >([]);
  const [title, setTitle] = useState("Senior Backend Engineer");
  const [kitId, setKitId] = useState(EXPANDED_ROLE_KITS[0].id);
  const [autoSendInvite, setAutoSendInvite] = useState(true);
  const [blocks, setBlocks] = useState<FormBlock[]>(defaultFormBlocks());

  // Right History panel — COLLAPSED by default!
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const roleRef = useRef<HTMLDivElement | null>(null);

  // Tally "/" block picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [insertAfterIdx, setInsertAfterIdx] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const [highlightedType, setHighlightedType] = useState<FormBlockType>("short_text");
  const [slashInput, setSlashInput] = useState("");

  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);

  const reorderBlocks = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setBlocks((prev) => {
      const fromIdx = prev.findIndex((b) => b.id === sourceId);
      const toIdx = prev.findIndex((b) => b.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const autoResizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
    const email = window.localStorage.getItem("vellum_recruiter_email") || "";
    if (!done || !email) {
      router.replace("/?login=1");
      return;
    }
    const savedName = window.localStorage.getItem("vellum_recruiter_name") || "";
    const savedCompany = window.localStorage.getItem("vellum_recruiter_company") || "";
    const domain = email.split("@")[1]?.split(".")[0] || "";
    setRecruiterName(savedName.trim() || email.split("@")[0] || "Recruiter");
    setRecruiterCompany(
      savedCompany.trim() ||
        (domain ? domain.charAt(0).toUpperCase() + domain.slice(1) : "Workspace")
    );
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
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (authOk) void loadForms();
  }, [authOk, loadForms]);

  const selectedKit = useMemo(
    () => EXPANDED_ROLE_KITS.find((k) => k.id === kitId) ?? EXPANDED_ROLE_KITS[0],
    [kitId]
  );

  const filteredCatalog = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return BLOCK_CATALOG;
    return BLOCK_CATALOG.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
    );
  }, [pickerQuery]);

  const activeCatalogItem =
    filteredCatalog.find((b) => b.type === highlightedType) ??
    filteredCatalog[0] ??
    BLOCK_CATALOG[0];

  const openPicker = (afterIndex: number | null) => {
    setInsertAfterIdx(afterIndex);
    setPickerQuery("");
    setHighlightedType("short_text");
    setPickerOpen(true);
  };

  const insertBlock = (item: CatalogItem) => {
    const newBlock: FormBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: item.type,
      label: item.defaultLabel,
      placeholder: item.defaultPlaceholder,
      required: item.type === "email",
      options: item.defaultOptions ? [...item.defaultOptions] : undefined,
    };
    setBlocks((prev) => {
      if (insertAfterIdx === null || insertAfterIdx >= prev.length - 1) {
        return [...prev, newBlock];
      }
      const copy = [...prev];
      copy.splice(insertAfterIdx + 1, 0, newBlock);
      return copy;
    });
    setPickerOpen(false);
    setSlashInput("");
  };

  const updateBlock = (id: string, patch: Partial<FormBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const deleteBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const loadExistingForm = (f: JobFormRecord, openDashboard = false) => {
    setActiveId(f.id);
    setTitle(`${f.headlinePrefix} ${f.headlineAccent}`.trim() || f.roleName);
    setKitId(f.kitId);
    setAutoSendInvite(f.autoSendInvite);
    setBlocks(f.blocks && f.blocks.length > 0 ? f.blocks : defaultFormBlocks());
    setHistoryOpen(false);
    if (openDashboard) {
      setPublishedForm(f);
      setView("published");
    } else {
      setView("editor");
    }
  };

  const applyTemplate = (tpl: FormTemplate) => {
    setActiveId(null);
    setTitle(tpl.name);
    setBlocks(
      tpl.blocks.map((b, i) => ({
        ...b,
        id: `tpl-${Date.now()}-${i}`,
      }))
    );
    setTemplatesOpen(false);
    setView("editor");
  };

  const startBlankForm = () => {
    setActiveId(null);
    setTitle("Untitled");
    setBlocks(defaultFormBlocks());
    setHistoryOpen(false);
    setView("editor");
  };

  const handleCreateWithAi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = aiPrompt.trim();
    if (!prompt || aiBusy) return;
    setAiBusy(true);
    setAiMessages((prev) => [...prev, { role: "user", text: prompt }]);
    setAiPrompt("");
    setView("editor");

    try {
      const res = await fetch("/api/forms/generate-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, roleName: selectedKit.role }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !Array.isArray(data.blocks)) {
        setAiMessages((prev) => [
          ...prev,
          { role: "ai", text: data.error || "Could not generate form. Try again." },
        ]);
        return;
      }

      if (data.title) setTitle(data.title);
      setBlocks([]);

      // Visually stream each generated block onto the doc canvas one by one!
      const incoming: FormBlock[] = data.blocks;
      incoming.forEach((blk, idx) => {
        window.setTimeout(() => {
          setBlocks((prev) => [...prev, blk]);
        }, idx * 180);
      });

      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            data.summary ||
            `Created "${data.title}" with ${incoming.length} blocks right on your canvas.`,
        },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { role: "ai", text: "Connection error reaching AI form builder." },
      ]);
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublish = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeId || undefined,
          headlinePrefix: title.trim() || selectedKit.role,
          headlineAccent: "",
          kitId,
          roleName: selectedKit.role,
          companyName: recruiterCompany || "Hiring Team",
          description: "",
          autoSendInvite,
          askLinkedin: false,
          askGithub: false,
          askExperience: false,
          askDate: false,
          blocks,
        }),
      });
      const data = await res.json();
      if (res.ok && data.form) {
        const saved: JobFormRecord = data.form;
        setActiveId(saved.id);
        setPublishedForm(saved);
        setForms((prev) =>
          prev.some((f) => f.id === saved.id)
            ? prev.map((f) => (f.id === saved.id ? saved : f))
            : [saved, ...prev]
        );
        const url = `${window.location.origin}/apply/${saved.id}`;
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          // Ignore clipboard error
        }
        setToast("Published & share link copied!");
        window.setTimeout(() => setToast(null), 3200);
        setView("published");
      }
    } finally {
      setSaving(false);
    }
  };

  const copyShareUrl = async (id: string) => {
    const url = `${window.location.origin}/apply/${id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
  };

  if (!authOk) return null;

  const initials =
    recruiterName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "R";

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FFFFFF] text-[#111827]">
      {/* Vellum Main Left Sidebar (kept pinned across pages) */}
      <aside className="flex h-screen w-[248px] shrink-0 flex-col justify-between border-r border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-4 max-md:hidden">
        <div>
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

          <nav className="space-y-0.5">
            <Link
              href="/dashboard"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <LayoutGrid className="h-4 w-4" />
              <span>Interview Kits</span>
            </Link>
            <Link
              href="/dashboard"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Code2 className="h-4 w-4" />
              <span>DSA Bank</span>
            </Link>
            <Link
              href="/dashboard"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <GitBranch className="h-4 w-4" />
              <span>System Design</span>
            </Link>
            <Link
              href="/dashboard"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Brain className="h-4 w-4" />
              <span>AI &amp; ML Roles</span>
            </Link>
            <Link
              href="/dashboard"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Layers className="h-4 w-4" />
              <span>Backend &amp; Infra</span>
            </Link>
            <Link
              href="/forms"
              className="flex w-full items-center gap-2.5 rounded-lg bg-[#F3F4F6] px-2.5 py-2 text-[13.5px] font-medium text-[#111827]"
            >
              <FileText className="h-4 w-4" />
              <span>Job Forms</span>
            </Link>
            <Link
              href="/workflows"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Workflow className="h-4 w-4" />
              <span>Workflows</span>
            </Link>
            <Link
              href="/signals"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Radio className="h-4 w-4" />
              <span>Signal Radar</span>
            </Link>
            <Link
              href="/runs/latest"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Activity className="h-4 w-4" />
              <span>Traces &amp; Evals</span>
            </Link>
            <Link
              href="/policy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <BookOpen className="h-4 w-4" />
              <span>Fairness Policy</span>
            </Link>
          </nav>
        </div>

        <Link
          href="/profile"
          className="flex min-w-0 items-center gap-2.5 rounded-xl border-t border-[#F3F4F6] px-1.5 pb-1 pt-3 transition-colors hover:bg-[#F9FAFB]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111827] text-xs font-semibold uppercase text-white">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate whitespace-nowrap text-[13px] font-medium text-[#111827]">
              {recruiterName}
            </p>
            <p className="truncate whitespace-nowrap text-[11px] text-[#6B7280]">
              {recruiterCompany}
            </p>
          </div>
        </Link>
      </aside>

      {/* Main Tally-style Area: Workspace Home first, then Doc Editor */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
        {view === "workspace" ? (
          <main className="flex-1 overflow-y-auto bg-white px-6 py-16 sm:px-14">
            <div className="mx-auto max-w-[920px]">
              {/* My workspace header matching reference screenshot */}
              <div className="flex items-center justify-between pb-6">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="font-display text-lg font-semibold text-[#111827]">
                    My workspace
                  </h1>
                  <span className="text-sm font-medium text-[#9CA3AF]">
                    {forms.length}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:border-[#111827] hover:text-[#111827]"
                  >
                    Import form
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen(true)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:border-[#111827] hover:text-[#111827]"
                  >
                    Use a template
                  </button>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F3F4F6] text-[10px] font-semibold uppercase text-[#111827]">
                    {initials}
                  </span>
                  <button
                    type="button"
                    title="Create new form"
                    onClick={startBlankForm}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Clean Horizontal Form Rows */}
              <div className="space-y-2.5">
                {forms.length === 0 ? (
                  <button
                    type="button"
                    onClick={startBlankForm}
                    className="flex w-full items-center justify-between rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-5 py-4 text-left text-sm text-[#6B7280] transition-colors hover:border-[#111827] hover:text-[#111827]"
                  >
                    <span>No forms yet. Click to create your first job form.</span>
                    <Plus className="h-4 w-4" />
                  </button>
                ) : (
                  forms.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => loadExistingForm(f, true)}
                      className="flex w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-5 py-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-all hover:border-[#D1D5DB] hover:bg-[#FAFAFA]"
                    >
                      <span className="truncate text-[14px] font-medium text-[#111827]">
                        {f.headlinePrefix || f.roleName}
                      </span>
                      <span className="ml-4 shrink-0 text-xs text-[#9CA3AF]">
                        <strong className="font-medium text-[#4B5563]">
                          {f.submissions.length > 0 ? "Published" : "Draft"}
                        </strong>{" "}
                        · {f.submissions.length > 0
                          ? `${f.submissions.length} submissions`
                          : "Just now"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </main>
        ) : (
        <>
        {/* Tally Minimal Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#F3F4F6] bg-white px-5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-[#6B7280]">
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(false);
                setView("workspace");
              }}
              className="shrink-0 text-[#6B7280] hover:text-[#111827]"
            >
              My workspace
            </button>
            <span className="text-[#D1D5DB]">/</span>
            <span className="truncate font-medium text-[#111827]">
              {title || "Untitled"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* History toggle (Right panel collapsed by default!) */}
            <button
              type="button"
              title="Forms history"
              onClick={() => setHistoryOpen((o) => !o)}
              className={cn(
                "rounded-md p-1.5 transition-colors",
                historyOpen
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <History className="h-4 w-4" />
            </button>

            {/* Settings gear */}
            <button
              type="button"
              title="Form settings"
              onClick={() => setSettingsOpen((o) => !o)}
              className={cn(
                "rounded-md p-1.5 transition-colors",
                settingsOpen
                  ? "bg-[#F3F4F6] text-[#111827]"
                  : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              Import
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              Templates
            </button>

            {activeId && (
              <Link
                href={`/apply/${activeId}`}
                target="_blank"
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                Preview
              </Link>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Publish</span>
            </button>
          </div>
        </header>

        {/* Inline compact settings bar (only visible when gear clicked) */}
        <AnimatePresence>
          {settingsOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-[#E5E7EB] bg-[#FAFAFA]"
            >
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-[#4B5563]">
                    Linked Role:
                  </span>
                  <div className="relative" ref={roleRef}>
                    <button
                      type="button"
                      onClick={() => setRoleOpen((o) => !o)}
                      className="flex h-8 w-56 items-center justify-between gap-2 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-medium text-[#111827]"
                    >
                      <span className="truncate">{selectedKit.role}</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                    </button>
                    {roleOpen && (
                      <div className="absolute left-0 top-9 z-40 max-h-56 w-60 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xl">
                        {EXPANDED_ROLE_KITS.map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => {
                              setKitId(k.id);
                              setRoleOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#374151] hover:bg-[#F3F4F6]"
                          >
                            <span className="truncate">{k.role}</span>
                            {k.id === kitId && (
                              <Check className="h-3 w-3 shrink-0 text-[#2563EB]" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#374151]">
                  <input
                    type="checkbox"
                    checked={autoSendInvite}
                    onChange={(e) => setAutoSendInvite(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#2563EB]"
                  />
                  <span>Auto-send Round 1 invite email on submit</span>
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable White Doc Canvas */}
        <main className="flex-1 overflow-y-auto bg-white px-6 py-16 sm:px-14">
          <div className="mx-auto max-w-[680px]">
            {toast && (
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-medium text-[#1D4ED8]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{toast}</span>
              </div>
            )}

            {/* Giant Editable Form Title (auto-wrapping) */}
            <textarea
              ref={(el) => autoResizeTextarea(el)}
              rows={1}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                autoResizeTextarea(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Form title"
              className="w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent font-display text-[34px] font-bold leading-tight tracking-tight text-[#1F2937] placeholder-[#D1D5DB] focus:outline-none sm:text-[40px]"
            />

            {/* Editable Tally Blocks (draggable + auto-wrapping) */}
            <div className="mt-8 space-y-5">
              {blocks.map((block, idx) => (
                <div
                  key={block.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedBlockId(block.id);
                    e.dataTransfer.effectAllowed = "move";
                    try {
                      e.dataTransfer.setData("text/plain", block.id);
                    } catch {
                      // Ignore
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (draggedBlockId && draggedBlockId !== block.id) {
                      setDragOverBlockId(block.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverBlockId === block.id) setDragOverBlockId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const src =
                      draggedBlockId || e.dataTransfer.getData("text/plain");
                    reorderBlocks(src, block.id);
                    setDraggedBlockId(null);
                    setDragOverBlockId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedBlockId(null);
                    setDragOverBlockId(null);
                  }}
                  className={cn(
                    "group relative flex items-start rounded-lg transition-all",
                    draggedBlockId === block.id && "opacity-40",
                    dragOverBlockId === block.id &&
                      "ring-2 ring-[#2563EB]/40 ring-offset-4"
                  )}
                >
                  {/* Left hover controls (Trash, + Insert below, Grip drag handle) */}
                  <div className="absolute -left-20 top-0.5 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                    <button
                      type="button"
                      title="Delete block"
                      onClick={() => deleteBlock(block.id)}
                      className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Insert block below"
                      onClick={() => openPicker(idx)}
                      className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      title="Drag to reorder"
                      className="cursor-grab rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827] active:cursor-grabbing"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  {/* Block Content */}
                  <div className="w-full min-w-0">
                    {block.type === "divider" ? (
                      <div className="my-2 h-px w-full bg-[#E5E7EB]" />
                    ) : block.type === "heading1" ? (
                      <textarea
                        ref={(el) => autoResizeTextarea(el)}
                        rows={1}
                        value={block.label}
                        onChange={(e) => {
                          updateBlock(block.id, { label: e.target.value });
                          autoResizeTextarea(e.target);
                        }}
                        placeholder="Heading 1"
                        className="w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent font-display text-2xl font-bold text-[#111827] placeholder-[#D1D5DB] focus:outline-none"
                      />
                    ) : block.type === "heading2" ? (
                      <textarea
                        ref={(el) => autoResizeTextarea(el)}
                        rows={1}
                        value={block.label}
                        onChange={(e) => {
                          updateBlock(block.id, { label: e.target.value });
                          autoResizeTextarea(e.target);
                        }}
                        placeholder="Heading 2"
                        className="w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent font-display text-lg font-semibold text-[#111827] placeholder-[#D1D5DB] focus:outline-none"
                      />
                    ) : block.type === "text" ? (
                      <textarea
                        ref={(el) => autoResizeTextarea(el)}
                        rows={1}
                        value={block.label}
                        onChange={(e) => {
                          updateBlock(block.id, { label: e.target.value });
                          autoResizeTextarea(e.target);
                        }}
                        placeholder="Add description text..."
                        className="w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent text-sm text-[#6B7280] placeholder-[#D1D5DB] focus:outline-none"
                      />
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start gap-2.5">
                          <textarea
                            ref={(el) => autoResizeTextarea(el)}
                            rows={1}
                            value={block.label}
                            onChange={(e) => {
                              updateBlock(block.id, { label: e.target.value });
                              autoResizeTextarea(e.target);
                            }}
                            placeholder="Type a question"
                            className="min-w-0 flex-1 resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent text-[15px] font-medium leading-snug text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                          />
                          <button
                            type="button"
                            title="Toggle required"
                            onClick={() =>
                              updateBlock(block.id, { required: !block.required })
                            }
                            className={cn(
                              "mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors",
                              block.required
                                ? "bg-[#111827] text-white"
                                : "bg-[#F3F4F6] text-[#9CA3AF] hover:text-[#111827]"
                            )}
                          >
                            {block.required ? "Required *" : "Optional"}
                          </button>
                        </div>

                        {(block.type === "short_text" ||
                          block.type === "email" ||
                          block.type === "link" ||
                          block.type === "number") && (
                          <div className="flex h-10 max-w-md items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3">
                            <input
                              value={block.placeholder ?? ""}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  placeholder: e.target.value,
                                })
                              }
                              placeholder="Placeholder text..."
                              className="w-full bg-transparent text-sm text-[#6B7280] placeholder-[#D1D5DB] focus:outline-none"
                            />
                            {block.type === "email" && (
                              <span className="ml-2 text-xs text-[#9CA3AF]">@</span>
                            )}
                            {block.type === "link" && (
                              <Link2 className="ml-2 h-3.5 w-3.5 text-[#9CA3AF]" />
                            )}
                          </div>
                        )}

                        {block.type === "long_text" && (
                          <textarea
                            rows={2}
                            value={block.placeholder ?? ""}
                            onChange={(e) =>
                              updateBlock(block.id, {
                                placeholder: e.target.value,
                              })
                            }
                            placeholder="Placeholder text..."
                            className="w-full max-w-md rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#6B7280] placeholder-[#D1D5DB] focus:outline-none"
                          />
                        )}

                        {block.type === "date" && (
                          <div className="flex h-10 max-w-xs items-center justify-between rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#9CA3AF]">
                            <span>Pick a date</span>
                            <Calendar className="h-4 w-4" />
                          </div>
                        )}

                        {block.type === "rating" && (
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={cn(
                                  "h-5 w-5",
                                  n <= 4
                                    ? "fill-[#FBBF24] text-[#FBBF24]"
                                    : "text-[#D1D5DB]"
                                )}
                              />
                            ))}
                          </div>
                        )}

                        {(block.type === "multiple_choice" ||
                          block.type === "checkboxes" ||
                          block.type === "dropdown") && (
                          <div className="space-y-1.5">
                            {(block.options ?? []).map((opt, oi) => (
                              <div key={oi} className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "h-4 w-4 shrink-0 border border-[#D1D5DB]",
                                    block.type === "multiple_choice"
                                      ? "rounded-full"
                                      : "rounded"
                                  )}
                                />
                                <input
                                  value={opt}
                                  onChange={(e) => {
                                    const nextOpts = [...(block.options ?? [])];
                                    nextOpts[oi] = e.target.value;
                                    updateBlock(block.id, { options: nextOpts });
                                  }}
                                  className="h-7 flex-1 max-w-xs bg-transparent text-sm text-[#374151] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextOpts = (block.options ?? []).filter(
                                      (_, i) => i !== oi
                                    );
                                    updateBlock(block.id, { options: nextOpts });
                                  }}
                                  className="text-[#D1D5DB] hover:text-[#DC2626]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, {
                                  options: [
                                    ...(block.options ?? []),
                                    `Option ${(block.options?.length ?? 0) + 1}`,
                                  ],
                                })
                              }
                              className="inline-flex items-center gap-1 pt-0.5 text-xs text-[#6B7280] hover:text-[#111827]"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Add option</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Tally signature "Type '/' to insert blocks" trigger */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => openPicker(blocks.length - 1)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <input
                  value={slashInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSlashInput(v);
                    if (v.includes("/")) {
                      openPicker(blocks.length - 1);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "/") {
                      e.preventDefault();
                      openPicker(blocks.length - 1);
                    }
                  }}
                  placeholder="Type '/' to insert blocks"
                  className="w-full bg-transparent text-sm text-[#9CA3AF] placeholder-[#9CA3AF] focus:outline-none"
                />
              </div>

              {/* Crisp Black Submit Preview Button (matches screenshot!) */}
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => void handlePublish()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27272A]"
                >
                  <span>Submit</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Right Side Panel: Forms History (COLLAPSED by default!) */}
        <AnimatePresence>
          {historyOpen && (
            <motion.aside
              initial={{ x: 320, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 320, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="fixed bottom-0 right-0 top-14 z-40 flex w-80 flex-col border-l border-[#E5E7EB] bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3.5">
                <h2 className="text-sm font-semibold text-[#111827]">
                  Forms History
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={startBlankForm}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>New</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {forms.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-[#9CA3AF]">
                    No published forms yet.
                  </p>
                ) : (
                  forms.map((f) => (
                    <div
                      key={f.id}
                      className={cn(
                        "rounded-xl border p-3 transition-colors",
                        f.id === activeId
                          ? "border-[#111827] bg-[#F9FAFB]"
                          : "border-[#E5E7EB] bg-white hover:border-[#9CA3AF]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => loadExistingForm(f, true)}
                        className="w-full text-left"
                      >
                        <p className="truncate text-xs font-semibold text-[#111827]">
                          {f.headlinePrefix || f.roleName}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
                          {f.roleName} · {f.submissions.length} submissions
                        </p>
                      </button>
                      <div className="mt-2 flex items-center gap-2 border-t border-[#F3F4F6] pt-2">
                        <button
                          type="button"
                          onClick={() => void copyShareUrl(f.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563] hover:text-[#111827]"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{copiedId === f.id ? "Copied" : "Copy link"}</span>
                        </button>
                        <Link
                          href={`/apply/${f.id}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Open</span>
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
        </>
        )}
      </div>

      {/* Published Form Dashboard (replaces main area cleanly after Publish) */}
      {view === "published" && publishedForm && (
        <div className="fixed bottom-0 left-0 right-0 top-0 z-30 flex bg-white md:left-[248px]">
          <FormPublishedDashboard
            form={publishedForm}
            onBackToWorkspace={() => {
              setView("workspace");
              setPublishedForm(null);
            }}
            onEdit={() => setView("editor")}
            onToggleAutoInvite={async (nextVal) => {
              setAutoSendInvite(nextVal);
              const res = await fetch("/api/forms", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: publishedForm.id,
                  headlinePrefix: publishedForm.headlinePrefix,
                  headlineAccent: publishedForm.headlineAccent,
                  kitId: publishedForm.kitId,
                  roleName: publishedForm.roleName,
                  companyName: publishedForm.companyName,
                  description: publishedForm.description,
                  autoSendInvite: nextVal,
                  blocks: publishedForm.blocks,
                }),
              });
              const d = await res.json().catch(() => null);
              if (d?.form) {
                setPublishedForm(d.form);
                setForms((prev) =>
                  prev.map((f) => (f.id === d.form.id ? d.form : f))
                );
              }
            }}
          />
        </div>
      )}

      {/* Floating Bottom-Right "Create with AI" Button & Popup (matches Tally AI screenshot!) */}
      {view === "editor" && !aiOpen && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#111827] shadow-[0_8px_24px_-6px_rgba(17,24,39,0.18)] transition-transform hover:scale-[1.03]"
        >
          <Brain className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Create with AI</span>
        </button>
      )}

      <AnimatePresence>
        {view === "editor" && aiOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-5 right-5 z-50 flex h-[470px] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_24px_60px_-16px_rgba(17,24,39,0.28)]"
          >
            <div className="flex items-center justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setAiOpen(false)}
                className="rounded-md p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 flex-col overflow-y-auto px-5 pb-3">
              {aiMessages.length === 0 ? (
                <div className="my-auto text-center">
                  <Brain className="mx-auto h-7 w-7 text-[#111827]" />
                  <h3 className="mt-3 font-display text-base font-semibold text-[#111827]">
                    Welcome to Vellum AI
                  </h3>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Describe the role or questions and I&apos;ll build the form live.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 py-2">
                  {aiMessages.map((m, i) => (
                    <div
                      key={i}
                      className={cn(
                        "rounded-xl px-3 py-2 text-xs leading-relaxed",
                        m.role === "user"
                          ? "ml-8 bg-[#111827] text-white"
                          : "mr-4 bg-[#F3F4F6] text-[#111827]"
                      )}
                    >
                      {m.text}
                    </div>
                  ))}
                  {aiBusy && (
                    <div className="inline-flex items-center gap-2 rounded-xl bg-[#F3F4F6] px-3 py-2 text-xs text-[#6B7280]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                      <span>Building form blocks…</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => void handleCreateWithAi(e)}
              className="m-3 rounded-xl border-2 border-[#2563EB]/40 bg-white p-2.5 focus-within:border-[#2563EB]"
            >
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleCreateWithAi();
                  }
                }}
                placeholder="Ask Vellum AI..."
                className="w-full bg-transparent text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
              />
              <div className="mt-1 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={aiBusy || !aiPrompt.trim()}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5 -rotate-90" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Import Form Modal */}
      <FormImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(importedTitle, importedBlocks) => {
          setActiveId(null);
          setTitle(importedTitle);
          setBlocks(importedBlocks);
          setView("editor");
        }}
      />

      {/* Templates Gallery Popup */}
      <FormTemplatesModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onSelect={applyTemplate}
      />

      {/* Tally-style 2-Column "/" Block Picker Modal */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
            onClick={() => setPickerOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[620px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            >
              {/* Search bar */}
              <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
                <Search className="h-4 w-4 text-[#9CA3AF]" />
                <input
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setPickerOpen(false);
                    if (e.key === "Enter" && activeCatalogItem) {
                      insertBlock(activeCatalogItem);
                    }
                  }}
                  placeholder="Find questions, input fields and layout options..."
                  className="flex-1 bg-transparent text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                />
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
                {/* Left Catalog List */}
                <div className="overflow-y-auto border-r border-[#E5E7EB] p-2.5 md:col-span-5">
                  {(["Questions", "Layout blocks"] as const).map((group) => {
                    const items = filteredCatalog.filter((b) => b.group === group);
                    if (items.length === 0) return null;
                    return (
                      <div key={group} className="mb-3">
                        <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#6B7280]">
                          {group}
                        </p>
                        {items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeCatalogItem.type === item.type;
                          return (
                            <button
                              key={item.type}
                              type="button"
                              onClick={() => setHighlightedType(item.type)}
                              onDoubleClick={() => insertBlock(item)}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13.5px] transition-colors",
                                isActive
                                  ? "bg-[#F3F4F6] font-medium text-[#111827]"
                                  : "text-[#374151] hover:bg-[#F9FAFB]"
                              )}
                            >
                              <Icon className="h-4 w-4 shrink-0 text-[#6B7280]" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>

                {/* Right Live Example Preview Pane */}
                <div className="hidden flex-col justify-between p-6 md:col-span-7 md:flex">
                  <div>
                    <div className="flex items-start justify-between gap-3 border-b border-[#F3F4F6] pb-5">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#111827]">
                          {activeCatalogItem.label}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                          {activeCatalogItem.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => insertBlock(activeCatalogItem)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                      >
                        <span>Insert</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-6">
                      <span className="inline-block rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                        Example
                      </span>
                      <div className="mt-4">
                        <BlockPreviewExample item={activeCatalogItem} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

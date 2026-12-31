"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, History, Plus, Trash2, X } from "lucide-react";
import { VellumSidebar } from "@/components/vellum-sidebar";
import GlyphMoundVoiceInput from "@/components/ui/glyph-mound-voice-input";
import SpotlightCard from "@/components/ui/spotlight-card";
import type { CandidateReport } from "@/lib/candidate-reports";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  candidates?: CandidateReport[];
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

const HISTORY_KEY = "vellum_ai_chat_history_v1";

const SUGGESTIONS = [
  "Tell me all features of the platform",
  "Who performed best?",
  "Candidates with resumes",
  "Proctoring warnings",
];

function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-[#111827]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[12.5px] text-[#111827]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedReply({ text }: { text: string }) {
  // Auto-break inline "1. ... 2. ... 3. ..." if the model returned a single line
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/\s+(?=\d+\.\s+[A-Z*])/g, "\n");
  const blocks = normalized
    .split(/\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-[14.5px] leading-relaxed text-[#27272A]">
      {blocks.map((line, i) => {
        const numMatch = line.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          const rest = numMatch[2];
          // Bold the leading short title up to first period/colon if not already bolded
          const titleSplit = !rest.startsWith("**")
            ? rest.match(/^([^.:]{2,52})([.:])\s+(.*)$/)
            : null;
          return (
            <div key={i} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6] font-mono text-[10.5px] font-semibold text-[#374151]">
                {numMatch[1]}
              </span>
              <p className="min-w-0 flex-1">
                {titleSplit ? (
                  <>
                    <strong className="font-semibold text-[#111827]">
                      {titleSplit[1]}
                    </strong>
                    <span>{titleSplit[2] === ":" ? ": " : " — "}</span>
                    {renderInline(titleSplit[3])}
                  </>
                ) : (
                  renderInline(rest)
                )}
              </p>
            </div>
          );
        }

        const bulletMatch = line.match(/^[-•*]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#111827]" />
              <p className="min-w-0 flex-1">{renderInline(bulletMatch[1])}</p>
            </div>
          );
        }

        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function MatrixThinking() {
  const dots = Array.from({ length: 9 }, (_, i) => i);
  return (
    <div className="flex items-center gap-2.5 py-1">
      <div className="grid grid-cols-3 gap-1" aria-label="Thinking">
        {dots.map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-[#111827]"
            style={{
              animation: "vellum-matrix-3 1.05s ease-in-out infinite",
              animationDelay: `${((i % 3) + Math.floor(i / 3)) * 0.12}s`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes vellum-matrix-3 {
          0%, 100% { opacity: 0.18; transform: scale(0.75); }
          50% { opacity: 1; transform: scale(1.05); }
        }
      `}</style>
    </div>
  );
}

export default function VellumAIPage() {
  const router = useRouter();
  const [authOk, setAuthOk] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
    const email = window.localStorage.getItem("vellum_recruiter_email") || "";
    if (!done || !email) {
      router.replace("/login");
      return;
    }
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed)) setSessions(parsed);
      }
    } catch {
      // Ignore corrupt history
    }
    setAuthOk(true);
  }, [router]);

  const persistSessions = (next: ChatSession[]) => {
    setSessions(next);
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 40)));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    if (hasConversation) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, busy, hasConversation]);

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setInput("");
    setHistoryOpen(false);
  };

  const openSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    setHistoryOpen(false);
  };

  const deleteSession = (id: string) => {
    const next = sessions.filter((s) => s.id !== id);
    persistSessions(next);
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setMessages([]);
    }
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || busy) return;
    setInput("");

    const sessionId = activeSessionId || `chat-${Date.now()}`;
    if (!activeSessionId) setActiveSessionId(sessionId);

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text };
    const withUser = [...messages, userMsg];
    setMessages(withUser);
    setBusy(true);

    try {
      const res = await fetch("/api/vellum-ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: withUser.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text:
          data.reply ||
          "I could not complete that request right now. Please try again.",
        candidates: Array.isArray(data.candidates) ? data.candidates : [],
      };
      const updatedMessages = [...withUser, aiMsg];
      setMessages(updatedMessages);

      const title =
        sessions.find((s) => s.id === sessionId)?.title ||
        text.slice(0, 48) + (text.length > 48 ? "…" : "");
      const updatedSession: ChatSession = {
        id: sessionId,
        title,
        updatedAt: new Date().toISOString(),
        messages: updatedMessages,
      };
      const nextSessions = [
        updatedSession,
        ...sessions.filter((s) => s.id !== sessionId),
      ];
      persistSessions(nextSessions);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: "Connection error reaching Vellum AI. Please try again.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (!authOk) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6B7280]">
        Loading Vellum AI...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#111827] md:pl-[248px]">
      <VellumSidebar activeRoute="vellum-ai" />

      {/* Top-right History button */}
      <div className="fixed right-5 top-4 z-30 flex items-center gap-2">
        {hasConversation && (
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] shadow-sm transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          aria-label="Open chat history"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] shadow-sm transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
        >
          <History className="h-4 w-4" />
        </button>
      </div>

      {/* Right-side Chat History Panel */}
      <AnimatePresence>
        {historyOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHistoryOpen(false)}
              className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="fixed right-0 top-0 z-50 flex h-screen w-full max-w-[320px] flex-col border-l border-[#E5E7EB] bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3.5">
                <span className="text-sm font-semibold text-[#111827]">
                  Chat History
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={startNewChat}
                    className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    aria-label="Close history"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
                {sessions.length === 0 ? (
                  <p className="px-2 py-8 text-center text-xs text-[#6B7280]">
                    No saved chats yet. Start a conversation to save it here.
                  </p>
                ) : (
                  sessions.map((s) => {
                    const active = s.id === activeSessionId;
                    return (
                      <div
                        key={s.id}
                        className={`group flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                          active
                            ? "border-[#D1D5DB] bg-[#F3F4F6]"
                            : "border-transparent hover:bg-[#FAFAFA]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openSession(s)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-[13px] font-medium text-[#111827]">
                            {s.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            {s.messages.length} msgs ·{" "}
                            {new Date(s.updatedAt).toLocaleDateString()}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSession(s.id)}
                          aria-label="Delete chat"
                          className="mt-0.5 rounded p-1 text-[#9CA3AF] opacity-0 transition-opacity hover:text-[#111827] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="relative flex min-h-screen w-full flex-col bg-white">
        {hasConversation && (
          <div className="mx-auto w-full max-w-4xl flex-1 space-y-7 px-6 pb-44 pt-14">
            {messages.map((m) =>
              m.role === "user" ? (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="flex justify-end"
                >
                  <div className="max-w-[72%] rounded-2xl rounded-tr-sm bg-[#111827] px-4 py-2.5 text-[14px] leading-relaxed text-white">
                    {m.text}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-start gap-3"
                >
                  <img
                    src="/vellum.png"
                    alt="Vellum"
                    className="mt-1 h-6 w-6 shrink-0 rounded-full border border-[#E5E7EB] bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-4">
                    <FormattedReply text={m.text} />

                    {m.candidates && m.candidates.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {m.candidates.map((c) => {
                          const initials = c.name
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join("")
                            .toUpperCase();
                          return (
                            <SpotlightCard
                              key={c.candidateId}
                              theme="dark"
                              spotlightColor="#ffffff"
                              intensity={0.14}
                              spotlightSize={220}
                              softness={0.75}
                              shape="circle"
                              borderGlow={0.55}
                              proximity={70}
                              smoothing={0.28}
                              grain={0}
                              ambient={false}
                              flare
                              className="rounded-2xl p-4"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 font-mono text-xs font-semibold text-white">
                                    {initials || "C"}
                                  </span>
                                  <div className="min-w-0">
                                    <h3 className="truncate text-[14px] font-semibold text-white">
                                      {c.name}
                                    </h3>
                                    <p className="truncate text-[11.5px] text-zinc-400">
                                      {c.email || c.kitId}
                                    </p>
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono text-base font-semibold text-white">
                                  {c.score}
                                </span>
                              </div>

                              <div className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                                <div
                                  className="h-full rounded-full bg-white"
                                  style={{ width: `${c.score}%` }}
                                />
                              </div>

                              <div className="mt-3 flex items-center justify-between text-[11.5px] text-zinc-400">
                                <span>
                                  {c.recommendation} · {c.answerCount} ans
                                  {c.warningCount > 0 ? ` · ${c.warningCount} warn` : ""}
                                </span>
                                <Link
                                  href={`/reports?id=${encodeURIComponent(c.candidateId)}`}
                                  className="inline-flex items-center gap-1 font-medium text-white hover:underline"
                                >
                                  <span>Report</span>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                              </div>
                            </SpotlightCard>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              )
            )}

            {busy && (
              <div className="flex items-center gap-3">
                <img
                  src="/vellum.png"
                  alt="Vellum"
                  className="h-6 w-6 shrink-0 rounded-full border border-[#E5E7EB] bg-white object-cover"
                />
                <MatrixThinking />
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}

        {/* Single Glyph Mound composer: compact centered -> slightly wider fixed bottom */}
        <motion.div
          layout
          transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
          className={
            hasConversation
              ? "fixed bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-white via-white/95 to-transparent px-6 pb-5 pt-5 md:left-[248px]"
              : "flex min-h-screen w-full flex-col items-center justify-center px-6"
          }
        >
          <motion.div
            layout
            transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
            className={
              hasConversation
                ? "mx-auto w-full max-w-3xl"
                : "mx-auto w-full max-w-xl"
            }
          >
            {!hasConversation && (
              <div className="mb-5 text-center">
                <img
                  src="/vellum.png"
                  alt="Vellum"
                  className="mx-auto mb-3 h-10 w-10 rounded-xl border border-[#E5E7EB] bg-white object-cover"
                />
                <h1 className="font-display text-2xl font-medium tracking-tight text-[#111827]">
                  Vellum AI
                </h1>
                <p className="mt-1 text-[13.5px] text-[#6B7280]">
                  Ask about Vellum features, candidate scores, or search the web.
                </p>
              </div>
            )}

            <GlyphMoundVoiceInput
              variant="glyph"
              value={input}
              onChange={setInput}
              onSubmit={(text) => void sendMessage(text)}
              loading={busy}
              autoFocus
              height={hasConversation ? 104 : 122}
              placeholder="Ask Vellum AI anything..."
            />

            {!hasConversation && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void sendMessage(s)}
                    className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-[#4B5563] transition-colors hover:border-[#111827] hover:text-[#111827]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      </main>
    </div>
  );
}

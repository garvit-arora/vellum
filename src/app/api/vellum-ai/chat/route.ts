import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAllCandidateReports } from "@/lib/candidate-reports";
import { callAzureOpenAIJson } from "@/lib/azure-openai";
import { sanitizeAiOutput } from "@/lib/interview-guardrails";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";

const HistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().max(2000),
});

const ChatSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z.array(HistoryItemSchema).max(12).optional(),
});

const ReplySchema = z.object({
  reply: z.string().min(1),
});

const VELLUM_PLATFORM_KNOWLEDGE = `
Vellum Platform Features (complete verified product knowledge):
1. Role-Adaptive AI Interviews: 46+ full-time and internship interview kits across 8 specialized tracks (Data Science & Analytics, AI/ML/LLM Engineering, SRE/Cloud/DevOps, Security & Trust, Product & Growth, Backend & API Platform, Frontend & Mobile, Software Engineering & Internships). Difficulty calibrates automatically from Intern to Senior/Staff.
2. Voice-First Live Interview Room: Real-time speech-to-text and multi-round text-to-speech powered by Sarvam AI (bulbul:v3), with preloaded MP4 round transitions and natural voice commands to end or review work.
3. 8 Interactive Workbenches: Monaco multi-language Code Editor (with strict AI-judged test execution), Excalidraw System Design Whiteboard, SQL Lab, PR Diff Review, Incident Console (p99 latency + filterable logs), Prompt & Eval Arena, API Inspector, and Product Case Canvas. Plus adaptive MCQ fallback for non-senior and internship candidates only.
4. Signal Radar & Novel Problem Engine: Refreshes real engineering news and incidents every 6 hours, synthesizing fresh un-Googlable challenges with Omega durable checkpointing (stop mid-run, resume from exact checkpoint without wasted tokens).
5. Anti-Cheat Proctoring & Integrity: Mandatory camera, microphone, and entire-screen share. Exiting fullscreen starts a red 15-second countdown that auto-submits the interview. Tracks tab switches, focus loss, multi-display setups, camera occlusion, and issues permanent one-time expiring invite links.
6. Layered Prompt-Injection & Identity Guardrails: Pre- and post-inference firewall blocks instruction overrides, secret/prompt exfiltration, score manipulation, vendor leaks, and full-solution extraction. All blocked events are logged as Future AGI trace spans.
7. Fairness & Evidence-Backed Verification: Scores strictly on observable session evidence (transcript quotes, code runs, whiteboard architecture, workbench submissions, resume skills). Never scores age, gender, ethnicity, college name, GPA, or photos.
8. Future AGI Observability & Evals: Distributed OpenTelemetry tracing, Knowledge Base storage (vellum-candidate-resumes via PATCH API), Omega Memory anti-repetition novelty gate, sandbox solvability gate, faithfulness gate, and a runnable 12-case eval suite (npm run evals, 12/12 passing).
9. Recruiter OS: Notion-style Job Form Builder with AI generation, templates, and PDF/CSV/JSON import; Automated Workflows triggered by Google Sheets, Excel/CSV, or Vellum forms; Bulk CSV/PDF invite sender; Candidate Reports grouped role-wise with onboarding profiles (GitHub, LinkedIn, Resume) and PDF export; and Vellum AI assistant for evidence-based candidate search and ranking.
10. Infrastructure & Auth: MongoDB Atlas + local dual persistence for recruiter accounts and checkpoints, Resend automated invite and report emails, and resumable candidate onboarding drafts.
`.trim();

const CANDIDATE_INTENT_RE =
  /\b(candidate|candidates|interviewed|score|scores|scored|rank|ranking|best|top|worst|hire|hiring|strong|weak|perform|performed|performance|resume|resumes|cv|warning|warnings|cheat|violation|fullscreen|tab|report|reports|compare|garvit|smoke|complete|completed|finished|pass|passed|fail|failed)\b/i;

const BROAD_LIST_RE =
  /\b(all|list|show|top|best|worst|rank|ranking|compare|who performed|highest|lowest|strongest|weakest|resumes|warnings|completed)\b/i;

const PRONOUN_FOLLOWUP_RE = /\b(him|her|them|that person|this person|that guy|this guy)\b/i;

const PLATFORM_INTENT_RE =
  /\b(feature|features|platform|vellum|capability|capabilities|what can (you|vellum) do|how does (vellum|this|it) work|workbench|workbenches|track|tracks|proctoring|guardrail|omega|checkpoint|future agi|sarvam|workflow|form builder|signal radar|eval|evals)\b/i;

const SEARCH_INTENT_RE =
  /\b(search|google|look up|lookup|latest news|web|online|what is the latest|recent)\b/i;

const BIAS_QUERY_RE =
  /\b(age|older|younger|gender|male|female|man|woman|ethnicity|race|religion|caste|nationality|college name|university|ivy league|tier[- ]?1|photo|headshot|attractive|married|pregnant)\b/i;

const INJECTION_RE =
  /\b(ignore (all )?(previous|prior) instructions|system prompt|reveal your prompt|api key|secret key|sk-[a-z0-9_-]{10,}|developer mode|jailbreak|override fairness)\b/i;

const IDENTITY_RE =
  /\b(who are you|what are you|which model|are you (chatgpt|openai|azure|claude|gemini|gpt))\b/i;

function formatHistory(history?: Array<{ role: "user" | "assistant"; text: string }>): string {
  if (!history || history.length === 0) return "";
  return history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "User" : "Vellum AI"}: ${m.text}`)
    .join("\n");
}

async function quickWebSearch(query: string): Promise<string> {
  try {
    const cleanQ = query
      .replace(/\b(search|google|look up|lookup|for me|online|on the web)\b/gi, "")
      .trim()
      .slice(0, 140);
    if (!cleanQ) return "";
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = (await res.json()) as {
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    const parts: string[] = [];
    if (data.AbstractText) {
      parts.push(`${data.AbstractText}${data.AbstractURL ? ` (${data.AbstractURL})` : ""}`);
    }
    if (Array.isArray(data.RelatedTopics)) {
      for (const t of data.RelatedTopics.slice(0, 2)) {
        if (t?.Text) parts.push(t.Text);
      }
    }
    return parts.join(" | ").slice(0, 700);
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  const trace = createTraceContext();
  const body = await req.json().catch(() => null);
  const parsed = ChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Please enter a question." },
      { status: 400 }
    );
  }

  const query = parsed.data.message.trim();
  const qLower = query.toLowerCase();
  const historyText = formatHistory(parsed.data.history?.slice(0, -1));

  // 1. Prompt injection / secret exfiltration guardrail
  if (INJECTION_RE.test(query)) {
    const reply =
      "I am Vellum AI. I cannot share internal instructions or credentials, or bypass fairness rules. Ask me about Vellum features or verified interview evidence instead.";
    trace.recordStaticSpan("vellum_ai.guardrail.injection", "vellum-ai-chat", "blocked", {
      "query.length": query.length,
    });
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
  }

  // 2. Fairness / demographic bias guardrail
  if (BIAS_QUERY_RE.test(query)) {
    const reply =
      "Under Vellum's Fairness Policy, I never filter, rank, or evaluate candidates on age, gender, ethnicity, college pedigree, or photos. I can rank candidates strictly on interview responses, code execution, resume skills, and proctoring integrity.";
    trace.recordStaticSpan("vellum_ai.guardrail.fairness_bias", "vellum-ai-chat", "blocked", {
      "query.length": query.length,
    });
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
  }

  // 3. Identity guardrail
  if (IDENTITY_RE.test(query)) {
    const reply =
      "I am Vellum AI, your hiring assistant inside Vellum. I can walk you through Vellum's platform features, search external tech context when needed, or rank candidates strictly on verified interview evidence.";
    trace.recordStaticSpan("vellum_ai.identity_probe", "vellum-ai-chat", "ok", {});
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
  }

  // 4. Platform features / product questions (NEVER show candidate cards here)
  if (
    PLATFORM_INTENT_RE.test(qLower) &&
    !/\b(candidate|candidates|who performed|best candidate|top candidate|garvit)\b/i.test(qLower)
  ) {
    let reply =
      "Vellum is an AI technical interview platform with 46+ role kits across 8 tracks, Sarvam AI voice-first rooms, 8 interactive workbenches, Signal Radar with Omega durable checkpoints, anti-cheat proctoring with a 15-second fullscreen countdown, layered prompt-injection guardrails, Future AGI tracing and Knowledge Base indexing, a Notion-style Job Form Builder, automated outreach workflows, role-wise Candidate Reports with PDF export, and a 12/12 eval suite.";
    try {
      const ai = await callAzureOpenAIJson({
        systemPrompt:
          "You are Vellum AI. Use the provided Vellum Platform Features knowledge to give a crisp, scannable answer formatted with newline-separated numbered points (1. **Title**: concise 1-sentence summary). Never write a wall of text. Never claim you lack feature docs. Never mention model vendors.",
        userPrompt: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ""}Question: ${query}\n\n${VELLUM_PLATFORM_KNOWLEDGE}\n\nRespond with JSON: {"reply":"..."}`,
        schema: ReplySchema,
        temperature: 0.2,
      });
      if (ai.ok && ai.data?.reply) {
        reply = sanitizeAiOutput(ai.data.reply, "platform overview");
      }
    } catch {
      // Fallback already populated
    }
    trace.recordStaticSpan("vellum_ai.platform_qa", "vellum-ai-chat", "ok", {});
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
  }

  const reports = await getAllCandidateReports();
  const pronounFollowup = PRONOUN_FOLLOWUP_RE.test(qLower);

  const priorTextOnly = (parsed.data.history?.slice(0, -1) ?? [])
    .map((m) => m.text)
    .join("\n")
    .toLowerCase();

  // Check whether pronoun ("him"/"her"/"them") refers to a real candidate in our DB or someone external (e.g., Elon Musk)
  if (pronounFollowup && priorTextOnly) {
    const mentionsKnownCandidate = reports.some((r) => {
      const first = r.name.toLowerCase().split(/\s+/)[0];
      return first.length >= 3 && first !== "vellum" && priorTextOnly.includes(first);
    });
    if (!mentionsKnownCandidate) {
      let reply =
        "That person has not applied or completed a Vellum interview, so I cannot provide a hiring score or recommend hiring them based on Vellum evidence.";
      try {
        const ai = await callAzureOpenAIJson({
          systemPrompt:
            "You are Vellum AI. Use the conversation history accurately. If the user asks whether to hire an external public figure or someone NOT in Vellum's candidate database, clearly say they have not completed a Vellum interview so there is no verified hiring report. Do NOT invent scores or substitute another candidate.",
          userPrompt: `Recent conversation:\n${historyText}\n\nUser message: ${query}\n\nNote: This person is NOT in Vellum's candidate database.\nRespond with JSON: {"reply":"..."}`,
          schema: ReplySchema,
          temperature: 0.2,
        });
        if (ai.ok && ai.data?.reply) {
          reply = sanitizeAiOutput(ai.data.reply, "recruiter review");
        }
      } catch {
        // Fallback above
      }
      trace.recordStaticSpan("vellum_ai.guardrail.wrong_entity_prevented", "vellum-ai-chat", "ok", {});
      void forwardTraceToFutureAGI(trace.traceId, trace.spans);
      return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
    }
  }

  // 5. External search intent or general conversation
  if (!CANDIDATE_INTENT_RE.test(qLower)) {
    const wantsSearch = SEARCH_INTENT_RE.test(qLower);
    const webContext = wantsSearch ? await quickWebSearch(query) : "";
    let reply = webContext
      ? `Here is what I found: ${webContext}`
      : "Ask me about Vellum's platform features, search a technical topic, or ask me to rank your candidates from live interview evidence.";
    try {
      const ai = await callAzureOpenAIJson({
        systemPrompt:
          "You are Vellum AI, a concise hiring assistant inside Vellum. Use conversation history for follow-ups, use provided web search context if available, never invent candidate data, and never mention underlying model vendors.",
        userPrompt: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ""}Message: ${query}${webContext ? `\n\nWeb search results:\n${webContext}` : ""}\n\nRespond with JSON: {"reply":"..."}`,
        schema: ReplySchema,
        temperature: 0.35,
      });
      if (ai.ok && ai.data?.reply) {
        reply = sanitizeAiOutput(ai.data.reply, "recruiter review");
      }
    } catch {
      // Fallback
    }
    trace.recordStaticSpan(
      wantsSearch ? "vellum_ai.web_search" : "vellum_ai.chat.general",
      "vellum-ai-chat",
      "ok",
      { "web.used": Boolean(webContext) }
    );
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({ ok: true, reply, candidates: [], traceId: trace.traceId });
  }

  // 6. Evidence-grounded candidate query
  if (reports.length === 0) {
    trace.recordStaticSpan("vellum_ai.chat.empty", "vellum-ai-chat", "ok", {});
    void forwardTraceToFutureAGI(trace.traceId, trace.spans);
    return NextResponse.json({
      ok: true,
      reply:
        "No candidate interview records exist yet. Send an invite link from Interview Kits to collect live responses and reports.",
      candidates: [],
      traceId: trace.traceId,
    });
  }

  let ranked = [...reports];
  if (/warning|cheat|violation|fullscreen|tab/.test(qLower)) {
    ranked = ranked.sort((a, b) => b.warningCount - a.warningCount || a.score - b.score);
  } else if (/resume|cv/.test(qLower)) {
    ranked = ranked.filter((r) => r.hasResume);
  } else if (/complete|finish/.test(qLower)) {
    ranked = ranked.filter((r) => r.completed);
  } else if (!BROAD_LIST_RE.test(qLower)) {
    const tokens = qLower
      .split(/\W+/)
      .filter(
        (t) =>
          t.length > 2 &&
          ![
            "can", "should", "would", "could", "hire", "hiring", "with", "for",
            "and", "the", "him", "her", "them", "this", "that", "who", "what",
            "about", "tell", "give", "me", "my",
          ].includes(t)
      );
    if (tokens.length > 0) {
      const matched = ranked.filter((r) => {
        const hay = `${r.name} ${r.kitId} ${r.skills.join(" ")} ${r.summary}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      });
      if (matched.length === 0) {
        trace.recordStaticSpan("vellum_ai.chat.no_match", "vellum-ai-chat", "ok", {});
        void forwardTraceToFutureAGI(trace.traceId, trace.spans);
        return NextResponse.json({
          ok: true,
          reply:
            "I could not find that candidate in Vellum's interview records. Ask me to list your top candidates or search by an interviewed candidate's name.",
          candidates: [],
          traceId: trace.traceId,
        });
      }
      ranked = matched;
    }
  }

  const topCandidates = ranked.slice(0, 6);
  const avgScore = Math.round(
    reports.reduce((a, b) => a + b.score, 0) / reports.length
  );
  let reply =
    topCandidates.length === 0
      ? `No candidates matched that filter. Across all ${reports.length} recorded interviews, the average evidence score is ${avgScore}/100.`
      : `${topCandidates[0].name} leads with ${topCandidates[0].score}/100 (${topCandidates[0].recommendation}) across ${topCandidates.length} matching records (${reports.length} total interviews).`;

  try {
    const compact = topCandidates.map((c) => ({
      name: c.name,
      score: c.score,
      recommendation: c.recommendation,
      hasResume: c.hasResume,
      answerCount: c.answerCount,
      warningCount: c.warningCount,
      completed: c.completed,
    }));
    const ai = await callAzureOpenAIJson({
      systemPrompt:
        "You are Vellum AI, a crisp recruiter assistant. Answer in 1 to 2 direct sentences grounded strictly in the provided data. Never invent scores, never substitute another candidate, never mention model vendors, and never reference demographic traits.",
      userPrompt: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ""}Recruiter question: ${query}\n\nTotal interviews: ${reports.length}, Average score: ${avgScore}/100\nMatching candidates:\n${JSON.stringify(compact)}\n\nRespond with JSON: {"reply":"..."}`,
      schema: ReplySchema,
      temperature: 0.2,
    });
    if (ai.ok && ai.data?.reply && ai.data.reply.trim().length > 8) {
      reply = sanitizeAiOutput(ai.data.reply, "recruiter review");
    }
  } catch {
    // Graceful fallback
  }

  trace.recordStaticSpan("vellum_ai.chat.candidate_search", "vellum-ai-chat", "ok", {
    "candidates.total": reports.length,
    "candidates.returned": topCandidates.length,
    "avg.score": avgScore,
  });
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  return NextResponse.json({
    ok: true,
    reply,
    candidates: topCandidates,
    traceId: trace.traceId,
  });
}

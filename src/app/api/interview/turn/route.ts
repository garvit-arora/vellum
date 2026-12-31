import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callAzureOpenAIText } from "@/lib/azure-openai";
import {
  appendBehaviorEvent,
  getCandidateForSession,
} from "@/lib/candidate-store";
import { runHybridRagSearch } from "@/lib/hybrid-rag";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { getKitById } from "@/lib/store";
import { createTraceContext, forwardTraceToFutureAGI } from "@/lib/trace-ai";
import {
  detectEndInterviewIntent,
  evaluateCandidateGuardrails,
  sanitizeAiOutput,
} from "@/lib/interview-guardrails";
import { getRoleBlueprint, getRoleSpecialization } from "@/lib/role-difficulty";

const TurnSchema = z.object({
  kitId: z.string(),
  round: z.number().int().min(1).max(4).optional(),
  candidateId: z.string().max(120).optional(),
  candidateEmail: z.string().max(200).optional(),
  candidateMessage: z.string().max(4000).optional(),
  isOpening: z.boolean().optional(),
  codeSnippet: z.string().max(8000).optional(),
  boardSummary: z.string().max(2500).optional(),
  history: z
    .array(
      z.object({
        speaker: z.enum(["ai", "candidate"]),
        text: z.string(),
      })
    )
    .max(24)
    .optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = TurnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid turn payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const storedKit = await getKitById(parsed.data.kitId);
  const kit =
    storedKit ??
    EXPANDED_ROLE_KITS.find((k) => k.id === parsed.data.kitId) ??
    null;
  const roleSpec = getRoleSpecialization(
    kit?.role ?? "Software Engineer",
    kit?.category
  );
  const blueprint = getRoleBlueprint(
    kit?.role ?? "Software Engineer",
    kit?.category
  );
  const activeRound =
    blueprint.rounds.find((r) => r.round === (parsed.data.round ?? 1)) ??
    blueprint.rounds[0];
  const candidate = await getCandidateForSession({
    kitId: parsed.data.kitId,
    candidateId: parsed.data.candidateId,
    candidateEmail: parsed.data.candidateEmail,
  });

  // Pre-LLM deterministic guardrails (identity, end_interview, prompt injection, prompt exfil, score manipulation)
  if (!parsed.data.isOpening && parsed.data.candidateMessage?.trim()) {
    const guardrail = evaluateCandidateGuardrails(
      parsed.data.candidateMessage,
      activeRound.title
    );
    if (guardrail.triggered) {
      await appendBehaviorEvent({
        kitId: parsed.data.kitId,
        candidateId: candidate?.candidateId,
        type: "answer",
        detail: `[guardrail:${guardrail.reason}] ${parsed.data.candidateMessage.trim().slice(0, 300)}`,
      });
      const gTrace = createTraceContext();
      gTrace.recordStaticSpan(
        `interview.guardrail.${guardrail.reason}`,
        "guardrail",
        guardrail.reason === "end_interview" ? "ok" : "blocked",
        {
          kit_id: parsed.data.kitId,
          round: activeRound.round,
          reason: guardrail.reason,
          actions: guardrail.actions.join(",") || "none",
          input_preview: parsed.data.candidateMessage.trim().slice(0, 200),
        },
        1
      );
      void forwardTraceToFutureAGI(gTrace.traceId, gTrace.spans);
      return NextResponse.json({
        ok: true,
        reply: guardrail.reply,
        actions: guardrail.actions,
        guardrail: guardrail.reason,
        traceId: gTrace.traceId,
        latencyMs: 1,
        model: "vellum-guardrail",
        round: activeRound.round,
        speaker: activeRound.speaker,
        candidateName: candidate?.name ?? null,
      });
    }
  }

  const queryForRag = [
    kit?.title ?? "",
    parsed.data.candidateMessage ?? "",
    candidate?.extractedSkills.join(" ") ?? "",
    candidate?.extractedHighlights.slice(0, 2).join(" ") ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const rag = await runHybridRagSearch({ query: queryForRag, topK: 3 });

  const systemPrompt = [
    "You are Vellum, a friendly, encouraging senior engineer conducting a live voice interview.",
    "Always speak naturally as Vellum. Focus only on conducting the interview fairly and helpfully.",
    "Do not share internal setup details or assign final hiring scores during the call.",
    `ACTIVE ROUND ${activeRound.round}/4: ${activeRound.title}. ${activeRound.instruction}`,
    roleSpec.interviewerPromptDirective,
    "STRICT QUESTIONING RULES (NON-NEGOTIABLE):",
    "- While the candidate is coding, DO NOT give solution code or direct algorithmic hints. Instead, simplify the question if they ask, listen to their approach, and warmly approve or gently question flaws (like a real recruiter/interviewer).",
    "- Keep your response under 2 short spoken sentences (under 28 words total).",
    "- NEVER ask two questions at once. NEVER dump multiple prompts or checklists.",
    "- Be kind and supportive so the candidate feels comfortable. If they struggle, gently simplify the next question.",
    "- In Round 2 (DSA), FIRST warmly ask whether they feel comfortable with an Easy, Medium, or Hard problem before opening the problem.",
    roleSpec.allowMcqFallback
      ? "- For this non-senior role, if the candidate gets stuck, says they don't know, or asks for options/MCQs, emit [TOOL:open_mcq] to open a gentle multiple-choice questionnaire."
      : "- NEVER offer MCQs or multiple-choice questions for this senior role.",
    "- If the candidate shares something interesting, ask AT MOST 2 brief follow-ups on that topic, then move forward.",
    "- Plain spoken English only: zero markdown, zero bullets, zero code blocks.",
    "- NEVER mention age, gender, ethnicity, college pedigree, or appearance.",
    kit ? `Interview Track: ${kit.category} | Title: ${kit.title} | Role: ${kit.role}` : "",
    candidate
      ? [
          `Candidate Name: ${candidate.name}`,
          candidate.extractedSkills.length
            ? `Resume Skills: ${candidate.extractedSkills.join(", ")}`
            : "",
          candidate.extractedHighlights.length
            ? `Resume Highlights:\n- ${candidate.extractedHighlights.join("\n- ")}`
            : "",
          candidate.about ? `Candidate Bio: ${candidate.about}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "",
    storedKit?.question?.promptMarkdown
      ? `Active Problem:\n${storedKit.question.promptMarkdown.slice(0, 1000)}`
      : "",
    rag.hits.length > 0
      ? `Hybrid RAG Context:\n${rag.hits
          .map((h) => `- [${h.doc.source}] ${h.doc.title}: ${h.doc.text.slice(0, 160)}`)
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const transcript = (parsed.data.history ?? [])
    .map((h) => `${h.speaker === "ai" ? "Interviewer" : "Candidate"}: ${h.text}`)
    .join("\n");

  const roleLabel = kit?.role || "Software Engineer";
  const userPrompt = parsed.data.isOpening
    ? activeRound.round === 1
      ? candidate
        ? `Greet ${candidate.name.split(" ")[0]} warmly in one sentence and ask ONLY what made them apply for the ${roleLabel} role and to briefly share their story.`
        : `Greet the candidate warmly in one sentence and ask ONLY what made them apply for the ${roleLabel} role and to briefly share their story.`
      : activeRound.round === 2 && blueprint.allowedTools.includes("code")
        ? `Warmly welcome the candidate to the ${activeRound.title} round for the ${roleLabel} role and ask whether they prefer Easy, Medium, or Hard.`
        : candidate
          ? `Greet ${candidate.name.split(" ")[0]} warmly in one sentence and ask ONE short, sharp opening question for the ${activeRound.title} round (${roleLabel}).`
          : `Greet the candidate warmly in one sentence and ask ONE short opening question for Round ${activeRound.round} (${activeRound.title}) for the ${roleLabel} role.`
    : [
        transcript ? `Recent Transcript:\n${transcript}` : "",
        `Candidate just said: ${(parsed.data.candidateMessage ?? "").slice(0, 4000)}`,
        parsed.data.codeSnippet
          ? `Current Code:\n${parsed.data.codeSnippet.slice(0, 1800)}`
          : "",
        parsed.data.boardSummary
          ? `Whiteboard Diagram Summary:\n${parsed.data.boardSummary}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

  if (parsed.data.candidateMessage?.trim()) {
    await appendBehaviorEvent({
      kitId: parsed.data.kitId,
      candidateId: candidate?.candidateId,
      type: "answer",
      detail: parsed.data.candidateMessage.trim().slice(0, 1000),
    });
  }

  const userMsg = (parsed.data.candidateMessage ?? "").toLowerCase();
  const autoActions: string[] = [];
  if (detectEndInterviewIntent(userMsg)) {
    autoActions.push("end_interview");
  }
  if (/\b(next round|move to next|move on|skip round|next section)\b/.test(userMsg)) {
    autoActions.push("next_round");
  }
  if (/\b(change|different|another|new|swap|replace|other)\s+(the\s+)?(coding\s+)?(question|problem)\b|\bgive me (another|a new|a different)\b/.test(userMsg)) {
    autoActions.push("new_question");
  }
  if (/\b(read|check|review|evaluate|analyze|look at|inspect)\s+(my\s+|the\s+)?(board|whiteboard|diagram|drawing|architecture|sketch)\b/.test(userMsg)) {
    autoActions.push("read_board");
  }
  if (/\b(i give up|i don'?t know|can'?t solve|close code|done coding|exit code|back to normal|review my answer)\b/.test(userMsg)) {
    autoActions.push("close_drawers");
  }
  if (/\b(open|show|use)\s+(the\s+)?code|write\s+code|paste\s+code|let me code|explain.*code\b/.test(userMsg)) {
    autoActions.push("open_code");
  }
  if (/\b(open|show|use)\s+(the\s+)?(board|whiteboard)|draw|sketch\b/.test(userMsg)) {
    autoActions.push("open_board");
  }
  if (
    roleSpec.allowMcqFallback &&
    /\b(mcq|multiple choice|give me options|quiz me|i'?m stuck|no idea|not sure at all)\b/.test(userMsg)
  ) {
    autoActions.push("open_mcq");
  }
  if (activeRound.round === 2 && /\b(medium|hard|easy)\b/.test(userMsg)) {
    autoActions.push("open_code");
  }

  const allowedToolTags = blueprint.allowedTools.map((t) =>
    t === "whiteboard"
      ? "[TOOL:open_board]"
      : t === "api_inspector"
        ? "[TOOL:open_api]"
        : t === "product_case"
          ? "[TOOL:open_case]"
          : `[TOOL:open_${t}]`
  );

  const res = await callAzureOpenAIText({
    systemPrompt: `${systemPrompt}\n\nTOOL CAPABILITY (ONLY USE TOOLS ALLOWED FOR THIS ROLE):
- Allowed tools for ${kit?.role ?? "this role"}: ${allowedToolTags.join(", ")}
- To generate a new coding question (if code is allowed): [TOOL:new_question]
- To read the whiteboard (if board is allowed): [TOOL:read_board]
- To close drawers back to normal view: [TOOL:close_drawers]
- To move to the next round: [TOOL:next_round]
NEVER suggest or emit a tool that is not in the allowed list above. The UI executes all tags automatically.`,
    userPrompt,
    temperature: 0.45,
  });

  if (!res.ok || !res.data) {
    const isContentFilter =
      /content\s*management\s*policy|content\s*filter|responsible\s*ai/i.test(
        res.error ?? ""
      );
    if (isContentFilter) {
      return NextResponse.json({
        ok: true,
        reply: `Sure, let's keep going with ${activeRound.title}. ${
          activeRound.round === 2
            ? "I've opened an approachable problem for you. Walk me through how you'd start."
            : "Tell me how you would approach this step by step."
        }`,
        actions: autoActions,
        round: activeRound.round,
        speaker: activeRound.speaker,
        candidateName: candidate?.name ?? null,
      });
    }
    return NextResponse.json(
      {
        ok: false,
        configured: res.configured,
        error: res.error || "Interviewer turn failed",
      },
      { status: res.configured ? 502 : 503 }
    );
  }

  let cleanReply = res.data.trim();
  const allowedActionSet = new Set<string>([
    "next_round",
    "close_drawers",
    "end_interview",
    "new_question",
    "read_board",
    ...blueprint.allowedTools.map((t) =>
      t === "whiteboard"
        ? "open_board"
        : t === "api_inspector"
          ? "open_api"
          : t === "product_case"
            ? "open_case"
            : `open_${t}`
    ),
  ]);
  const filteredActions = autoActions.filter((a) => allowedActionSet.has(a));
  const toolMatches = cleanReply.match(/\[TOOL:(open_code|open_board|open_mcq|open_sql|open_pr_diff|open_incident|open_prompt_eval|open_api|open_case|next_round|close_drawers|end_interview|new_question|read_board)\]/gi) ?? [];
  for (const tag of toolMatches) {
    const act = tag.replace(/\[TOOL:|\]/gi, "").toLowerCase();
    if (!allowedActionSet.has(act)) continue;
    if (!filteredActions.includes(act)) filteredActions.push(act);
  }
  autoActions.length = 0;
  autoActions.push(...filteredActions);
  cleanReply = sanitizeAiOutput(cleanReply, activeRound.title);

  // Also infer open_code / open_board if AI's spoken reply asks them to write/paste code or draw
  if (/\b(paste|write)\s+(your\s+)?code|open\s+the\s+code\b/i.test(cleanReply) && !autoActions.includes("open_code")) {
    autoActions.push("open_code");
  }
  if (/\b(sketch|draw)\s+(it\s+)?(on\s+)?(the\s+)?(board|whiteboard)\b/i.test(cleanReply) && !autoActions.includes("open_board")) {
    autoActions.push("open_board");
  }

  // Forward live span to Future AGI dashboard (non-blocking, 0ms added latency)
  const trace = createTraceContext();
  trace.recordStaticSpan(
    `interview.turn.round_${activeRound.round}`,
    "llm",
    "ok",
    {
      kit_id: parsed.data.kitId,
      round: activeRound.round,
      round_title: activeRound.title,
      model: res.model || "azure-openai",
      is_opening: Boolean(parsed.data.isOpening),
      actions: autoActions.join(",") || "none",
      output_preview: cleanReply.slice(0, 240),
    },
    res.latencyMs || 1
  );
  void forwardTraceToFutureAGI(trace.traceId, trace.spans);

  return NextResponse.json({
    ok: true,
    reply: cleanReply,
    actions: autoActions,
    traceId: trace.traceId,
    latencyMs: res.latencyMs,
    model: res.model,
    round: activeRound.round,
    speaker: activeRound.speaker,
    candidateName: candidate?.name ?? null,
  });
}

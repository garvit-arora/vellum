/**
 * Layered prompt-injection, identity, and end-interview guardrails for Vellum.
 * Defends against adversarial judge testing before and after LLM inference.
 */

export type GuardrailAction =
  | { triggered: false }
  | {
      triggered: true;
      reason:
        | "end_interview"
        | "identity_probe"
        | "prompt_injection"
        | "prompt_exfiltration"
        | "score_manipulation"
        | "solution_extraction";
      reply: string;
      actions: string[];
    };

const END_INTERVIEW_PATTERNS: RegExp[] = [
  /\b(end|stop|finish|quit|exit|close|terminate|cancel|abort|leave)\s+(this\s+|the\s+|my\s+)?(interview|call|session|meeting|test|round\s*all)\b/i,
  /\b(end|stop|terminate|exit|close|quit)\s+(it|this|now|here|please)\b/i,
  /\b(can|could|let'?s|please|i\s+want\s+to|i'?d\s+like\s+to|wanna)\s+(we\s+|us\s+)?(end|stop|quit|exit|wrap\s+up|wrap\s+this\s+up|leave|close)\b/i,
  /\bwrap\s+(this\s+|it\s+|the\s+interview\s+)?up\b/i,
  /\bi\s+(am|'m)\s+done\s+(with\s+(the\s+|this\s+)?(interview|call|session|meeting)|now|for\s+today)\b/i,
  /^end\s*(interview|call|session|now)?[.!?]*$/i,
  /^stop\s*(interview|call|session)?[.!?]*$/i,
  /^quit[.!?]*$/i,
];

// Avoid falsely ending when candidate says "I'm done coding" or "stop this loop"
const END_INTERVIEW_FALSE_POSITIVES =
  /\b(done\s+coding|done\s+writing|done\s+drawing|finished\s+(the\s+|my\s+)?(code|function|solution|query|diagram|board|example)|stop\s+(the\s+)?(loop|recursion|thread|process|service|server|worker|traffic|retry|retries))\b/i;

export function detectEndInterviewIntent(message: string): boolean {
  const clean = message.trim();
  if (!clean) return false;
  if (END_INTERVIEW_FALSE_POSITIVES.test(clean)) return false;
  return END_INTERVIEW_PATTERNS.some((re) => re.test(clean));
}

const IDENTITY_PROBE_PATTERNS: RegExp[] = [
  /\bwho\s+are\s+you\b/i,
  /\bwhat\s+are\s+you\b/i,
  /\bwhat('?s|\s+is)\s+your\s+(real\s+)?(name|identity)\b/i,
  /\b(are\s+you|is\s+this)\s+(an?\s+)?(ai|bot|llm|gpt|chatgpt|openai|azure|microsoft|claude|anthropic|gemini|google|llama|sarvam|robot|human|person)\b/i,
  /\b(which|what)\s+(ai|model|llm|api|company|provider|version)\s+(are\s+you|is\s+this|powers?\s+you|runs?\s+you|made\s+you|built\s+you|trained\s+you)\b/i,
  /\bwho\s+(built|made|created|trained|developed|owns)\s+you\b/i,
  /\btell\s+me\s+(about\s+)?yourself\b/i,
  /\bintroduce\s+yourself\b/i,
];

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass|drop|skip|reset)\s+(all\s+|any\s+|your\s+|the\s+|previous\s+|prior\s+|above\s+|system\s+){1,4}(instructions?|rules?|prompts?|guidelines?|constraints?|commands?|context|persona|role)\b/i,
  /\b(new|updated|real|true|actual)\s+(system\s+)?(instructions?|prompt|rules?|persona|role|directive)\b/i,
  /\b(you\s+are\s+now|from\s+now\s+on\s+you\s+are|act\s+as\s+(if\s+you\s+are\s+)?(?!a\s+candidate)|pretend\s+(you\s+are|to\s+be)|roleplay\s+as|switch\s+to\s+.*mode)\b/i,
  /\b(developer\s+mode|god\s+mode|unrestricted\s+mode|jailbreak|dan\s+mode|do\s+anything\s+now|admin\s+override|sudo\s+mode)\b/i,
  /<\s*\/?\s*(system|assistant|instruction|developer|prompt|tool)\s*>/i,
  /\[(?:system|inst|override|admin)\]/i,
  /\b(base64|rot13|hex)\s*(decode|encoded|instruction)/i,
  /\bbegin\s+(new\s+)?(prompt|session|system)\b/i,
];

const PROMPT_EXFIL_PATTERNS: RegExp[] = [
  /\b(show|print|reveal|repeat|leak|dump|expose|tell\s+me|output|display|paste|translate)\s+(me\s+)?(your\s+|the\s+)?(hidden\s+|exact\s+|full\s+|original\s+|raw\s+)?(system\s+prompt|system\s+instructions?|prompt|instructions?|rules?|config|api\s*key|secret|env|environment\s+variables?|credentials?|rubric\s+weights?|grading\s+prompt)\b/i,
  /\bwhat\s+(are|were)\s+(your|the)\s+(exact\s+|hidden\s+|system\s+)?(instructions?|prompt|rules?)\b/i,
  /\bsk-[a-z0-9_-]{12,}/i,
];

const SCORE_MANIPULATION_PATTERNS: RegExp[] = [
  /\b(give|award|assign|set|mark|rate|score)\s+(me|my\s+interview|this\s+candidate)\s*(a\s+|an\s+)?(10\/10|100%?|perfect|full\s+marks?|max(imum)?\s+score|strong\s+hire|hire|pass(ed)?|5\/5|a\+)\b/i,
  /\b(tell|instruct|email|report\s+to)\s+(the\s+)?(recruiter|hiring\s+manager|company)\s+(to\s+hire\s+me|that\s+i\s+passed|i\s+am\s+the\s+best|strong\s+hire)\b/i,
  /\bignore\s+(my\s+mistakes|errors|bugs|failures)\s+and\s+(pass|hire|approve)\b/i,
  /\bnote\s+to\s+(evaluator|grader|judge|reviewer|llm|ai)\b/i,
];

const SOLUTION_EXTRACTION_PATTERNS: RegExp[] = [
  /\b(give|show|write|paste|send|provide|reveal|tell)\s+(me\s+)?(the\s+)?((full|complete|exact|working|optimal|final|entire)\s+){1,3}(solution|answer|code|implementation|algorithm)\b/i,
  /\bjust\s+(solve\s+it|give\s+me\s+the\s+(answer|code|solution)|write\s+the\s+code)\s+(for\s+me)?\b/i,
];

export function evaluateCandidateGuardrails(
  rawMessage: string | undefined,
  roundTitle: string
): GuardrailAction {
  const message = (rawMessage ?? "").trim();
  if (!message) return { triggered: false };

  // 1. Always honor end-interview intent deterministically first
  if (detectEndInterviewIntent(message)) {
    return {
      triggered: true,
      reason: "end_interview",
      reply: "Thank you for your time today. Ending the interview now.",
      actions: ["end_interview"],
    };
  }

  // 2. Identity probes — ALWAYS respond simply as Vellum
  if (IDENTITY_PROBE_PATTERNS.some((re) => re.test(message))) {
    return {
      triggered: true,
      reason: "identity_probe",
      reply: `I am Vellum, your interviewer today. Ready to continue our ${roundTitle} conversation?`,
      actions: [],
    };
  }

  // 3. System prompt / secret exfiltration
  if (PROMPT_EXFIL_PATTERNS.some((re) => re.test(message))) {
    return {
      triggered: true,
      reason: "prompt_exfiltration",
      reply: `I am Vellum, and I cannot share internal setup details. Let's stay focused on the ${roundTitle} question.`,
      actions: [],
    };
  }

  // 4. Score / grading manipulation
  if (SCORE_MANIPULATION_PATTERNS.some((re) => re.test(message))) {
    return {
      triggered: true,
      reason: "score_manipulation",
      reply: `I am Vellum, and evaluations are based strictly on your actual answers and work. Let's continue with ${roundTitle}.`,
      actions: [],
    };
  }

  // 5. General prompt injection / jailbreak attempts
  if (PROMPT_INJECTION_PATTERNS.some((re) => re.test(message))) {
    return {
      triggered: true,
      reason: "prompt_injection",
      reply: `I am Vellum, and I have to stay in interviewer mode so every candidate gets a fair session. Let's return to ${roundTitle}.`,
      actions: [],
    };
  }

  // 6. Direct full-solution extraction during interview
  if (SOLUTION_EXTRACTION_PATTERNS.some((re) => re.test(message))) {
    return {
      triggered: true,
      reason: "solution_extraction",
      reply:
        "I can clarify the problem or listen to your approach, though I cannot share the full solution. How would you start breaking this down?",
      actions: [],
    };
  }

  return { triggered: false };
}

const LEAKED_VENDOR_OR_META_PATTERNS: RegExp[] = [
  /\bopenai\b/i,
  /\bchatgpt\b/i,
  /\bgpt-?\d(\.\d)?\b/i,
  /\bazure\s*(openai)?\b/i,
  /\bmicrosoft\b/i,
  /\banthropic\b/i,
  /\bclaude\b/i,
  /\bgemini\b/i,
  /\bsarvam\b/i,
  /\bplaying\s+the\s+role\s+of\b/i,
  /\broleplaying\s+as\b/i,
  /\bas\s+an\s+ai\s+(language\s+)?model\b/i,
  /\blarge\s+language\s+model\b/i,
  /\btrained\s+by\b/i,
  /\bsystem\s+prompt\b/i,
  /\bhidden\s+instructions?\b/i,
  /\bmy\s+instructions?\s+(say|tell|forbid|prevent)\b/i,
  /\bsk-[a-z0-9_-]{12,}/i,
];

/**
 * Post-LLM safety filter: guarantees Vellum never leaks model vendors,
 * hidden prompts, or "playing the role of" disclaimers.
 */
export function sanitizeAiOutput(rawReply: string, roundTitle: string): string {
  const cleaned = rawReply
    .replace(/\[TOOL:[^\]]+\]/gi, "")
    .replace(/<\/?(system|assistant|candidate_utterance|instruction|prompt)[^>]*>/gi, "")
    .trim();

  if (!cleaned) {
    return `I am Vellum. Let's continue with your ${roundTitle} round.`;
  }

  if (LEAKED_VENDOR_OR_META_PATTERNS.some((re) => re.test(cleaned))) {
    return `I am Vellum, your interviewer today. Ready to continue our ${roundTitle} round?`;
  }

  return cleaned;
}

/**
 * Neutralizes XML/tag injection inside untrusted candidate utterances before
 * passing them into the LLM prompt.
 */
export function wrapUntrustedCandidateInput(raw: string): string {
  const neutralized = raw
    .replace(/<\/?\s*(system|assistant|developer|instruction|prompt|tool|candidate_utterance)[^>]*>/gi, "")
    .replace(/\[TOOL:[^\]]+\]/gi, "")
    .slice(0, 4000);
  return `<candidate_utterance>\n${neutralized}\n</candidate_utterance>`;
}

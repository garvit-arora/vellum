/**
 * Role-specialized difficulty matrix & interviewer prompt guidance.
 * Ensures AI roles get easier DSA + very hard AI questions, Senior roles
 * never get MCQ fallbacks, and Intern/Junior roles get supportive scaffolding.
 */

export interface RoleSpecialization {
  track:
    | "ai_ml"
    | "senior_systems"
    | "frontend_mobile"
    | "backend_infra"
    | "intern_junior"
    | "general";
  isSenior: boolean;
  allowMcqFallback: boolean;
  dsaDifficulty: "Easy" | "Easy–Medium" | "Medium" | "Medium–Hard" | "Hard";
  domainDepth: "Foundational" | "Applied" | "Deep" | "Very Hard / Research-Grade";
  focusAreas: string[];
  questionPromptDirective: string;
  interviewerPromptDirective: string;
}

export function isSeniorRole(role: string): boolean {
  return /\b(senior|staff|principal|lead|architect|distinguished|head|director|vp|manager|sr\.?)\b/i.test(
    role
  );
}

export function isInternOrJuniorRole(role: string): boolean {
  return /\b(intern|internship|junior|jr\.?|entry|fresher|graduate|new grad|trainee|associate)\b/i.test(
    role
  );
}

export function getRoleSpecialization(
  role: string,
  category?: string
): RoleSpecialization {
  const lower = `${role} ${category ?? ""}`.toLowerCase();
  const senior = isSeniorRole(role);
  const junior = isInternOrJuniorRole(role);

  if (/\b(ai|ml|llm|rag|machine learning|deep learning|data scientist|data science|inference|nlp|voice ai|eval)\b/.test(lower)) {
    return {
      track: "ai_ml",
      isSenior: senior,
      allowMcqFallback: !senior,
      dsaDifficulty: senior ? "Medium" : junior ? "Easy" : "Easy–Medium",
      domainDepth: "Very Hard / Research-Grade",
      focusAreas: [
        "RAG retrieval failure modes & grounding",
        "LLM evaluation, hallucination detection & calibration",
        "Latency / TTFT / KV-cache / token-cost trade-offs",
        "Fine-tuning vs prompting vs tool-calling architecture",
        "Data leakage, skew, and real-world Pandas/Python pipelines",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (AI/ML): Keep the coding/DSA portion EASY to MEDIUM (practical Python, Pandas, vector math, chunking, or clean data-structure logic — NOT obscure competitive programming). Make the AI/ML engineering concepts, failure modes, evaluation criteria, and trade-offs VERY HARD and deeply practical.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (AI/ML): Keep DSA/coding questions approachable (Easy or Medium, practical Python/data tasks). Push HARD on AI/ML fundamentals: RAG retrieval quality, hallucinations, eval metrics, latency/cost budgets, prompt injection, and real production failure modes.",
    };
  }

  if (junior) {
    return {
      track: "intern_junior",
      isSenior: false,
      allowMcqFallback: true,
      dsaDifficulty: "Easy–Medium",
      domainDepth: "Foundational",
      focusAreas: [
        "Clean fundamentals & problem decomposition",
        "Edge-case thinking & testing habits",
        "Communication & learning agility",
        "Basic debugging & time/space trade-offs",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (INTERN / JUNIOR): Generate clear, fair Easy or Medium problems focused on core fundamentals, clean code structure, and obvious real-world scenarios. Avoid trick math or obscure algorithms.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (INTERN / JUNIOR): Be warm and encouraging. Start with Easy or Medium problems. If the candidate gets stuck or says they don't know, you may switch to a quick MCQ check with [TOOL:open_mcq] to help them build confidence.",
    };
  }

  if (/\b(frontend|mobile|ui|ux|react|ios|android|graphics)\b/.test(lower)) {
    return {
      track: "frontend_mobile",
      isSenior: senior,
      allowMcqFallback: !senior,
      dsaDifficulty: senior ? "Medium" : "Easy–Medium",
      domainDepth: senior ? "Very Hard / Research-Grade" : "Applied",
      focusAreas: [
        "State management, race conditions & stale closures",
        "Rendering performance & virtualization",
        "Offline sync, optimistic updates & caching",
        "Accessibility, keyboard nav & error boundaries",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (FRONTEND / MOBILE): Prioritize practical UI-engineering problems (debouncing, cancellation, virtual lists, diffing, offline queues, state machines) over textbook graph theory.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (FRONTEND / MOBILE): Focus heavily on rendering performance, state consistency, race conditions, accessibility, and real browser/device trade-offs.",
    };
  }

  if (senior) {
    return {
      track: "senior_systems",
      isSenior: true,
      allowMcqFallback: false,
      dsaDifficulty: "Medium–Hard",
      domainDepth: "Very Hard / Research-Grade",
      focusAreas: [
        "Distributed consensus, split-brain & backpressure",
        "Observability, incident blast-radius & SLO trade-offs",
        "Idempotency, consistency models & crash recovery",
        "Organizational leverage & pragmatic architecture",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (SENIOR / STAFF): Generate rigorous Medium–Hard problems grounded in production failure modes, subtle concurrency/consistency bugs, and strict scale constraints. Do NOT dumb down the problem.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (SENIOR / STAFF): NEVER offer MCQs or simplify into multiple-choice hints for senior candidates. Probe deeply into production trade-offs, failure modes, ambiguity, and operational maturity.",
    };
  }

  if (/\b(backend|platform|infra|sre|security|database|api|edge|cloud|devops|fintech|marketplace|ads|resilience|build)\b/.test(lower)) {
    return {
      track: "backend_infra",
      isSenior: false,
      allowMcqFallback: true,
      dsaDifficulty: "Medium",
      domainDepth: "Deep",
      focusAreas: [
        "Concurrency, retries & idempotency",
        "Caching, sharding & hot-key mitigation",
        "Data integrity, schemas & failure recovery",
        "Security, rate limiting & latency SLOs",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (BACKEND / INFRA): Focus on practical Medium problems modeling real queues, caches, rate limiters, ledgers, log parsers, or scheduling under contention.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (BACKEND / INFRA): Probe reliability, retries, hot keys, consistency, and security trade-offs. Offer an MCQ check with [TOOL:open_mcq] only if a non-senior candidate is truly stuck.",
    };
  }

  return {
    track: "general",
    isSenior: senior,
    allowMcqFallback: !senior,
    dsaDifficulty: "Medium",
    domainDepth: "Applied",
    focusAreas: [
      "Problem decomposition & clarity",
      "Edge cases & correctness",
      "Practical engineering trade-offs",
    ],
    questionPromptDirective:
      "ROLE SPECIALIZATION: Match problem difficulty cleanly to the requested Easy / Medium / Hard level and keep the scenario grounded in real engineering work.",
    interviewerPromptDirective:
      "ROLE SPECIALIZATION: Offer Easy, Medium, or Hard in Round 2. Use [TOOL:open_mcq] only for non-senior candidates when they get stuck or request simpler options.",
  };
}

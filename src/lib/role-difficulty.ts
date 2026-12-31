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
        "ROLE SPECIALIZATION (INTERN / JUNIOR): Generate solid, engaging Easy–Medium problems (NOT trivial one-liners like FizzBuzz or basic array sum, and NOT obscure competitive math). Require real decomposition, 2+ clean edge cases, and awareness of time/space complexity.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (INTERN / JUNIOR): Be warm and encouraging, but still test real engineering thinking (avoid overly trivial questions). Start with solid Easy–Medium problems with meaningful edge cases. Only switch to an MCQ check with [TOOL:open_mcq] if they genuinely get stuck.",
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
      dsaDifficulty: "Hard",
      domainDepth: "Very Hard / Research-Grade",
      focusAreas: [
        "Distributed consensus, split-brain & backpressure",
        "Observability, incident blast-radius & SLO trade-offs",
        "Idempotency, consistency models & crash recovery",
        "Organizational leverage & pragmatic architecture",
      ],
      questionPromptDirective:
        "ROLE SPECIALIZATION (SENIOR / STAFF): Generate rigorous HARD problems grounded in production failure modes, subtle concurrency/consistency bugs, tight latency/memory budgets, and strict scale constraints. Do NOT simplify the problem.",
      interviewerPromptDirective:
        "ROLE SPECIALIZATION (SENIOR / STAFF): Hold a HIGH bar. NEVER offer MCQs or dumb down questions into hints for senior candidates. Probe deeply into production trade-offs, failure modes, ambiguity, edge cases, and operational maturity.",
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

export type RoleToolId =
  | "code"
  | "whiteboard"
  | "sql"
  | "pr_diff"
  | "incident"
  | "prompt_eval"
  | "api_inspector"
  | "product_case"
  | "mcq";

export interface RoleRound {
  round: number;
  title: string;
  speaker: "shubh" | "priya" | "aditya" | "kavya";
  color: string;
  textColor: string;
  maxSeconds: number;
  openingLine: string;
  instruction: string;
}

export interface RoleBlueprint {
  allowedTools: RoleToolId[];
  rounds: RoleRound[];
}

export function getRoleBlueprint(
  role: string,
  category?: string
): RoleBlueprint {
  const lower = `${role} ${category ?? ""}`.toLowerCase();
  const senior = isSeniorRole(role);

  // 1. Data Science / Analytics / BI
  if (/\b(data scien|analytics|bi engineer|data analyst)\b/.test(lower)) {
    return {
      allowedTools: senior ? ["sql", "code"] : ["sql", "code", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and what made you apply for this data role.",
          instruction: "Warmly ask about their background and one data project they are proud of.",
        },
        {
          round: 2,
          title: "SQL & Funnel Analysis",
          speaker: "priya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine:
            "Let's jump into SQL. I've opened the SQL Lab with a sample table. Walk me through how you'd query it.",
          instruction: "Focus on SQL joins, window functions, conversion funnels, and edge cases. Use [TOOL:open_sql].",
        },
        {
          round: 3,
          title: "Python & Data Modeling",
          speaker: "aditya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Now let's test practical Python and data modeling. Would you like an Easy, Medium, or Hard problem?",
          instruction: "Keep coding Easy to Medium with Pandas/data pipelines. Open code editor with [TOOL:open_code].",
        },
        {
          round: 4,
          title: "Metrics & Experimentation",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "For our final round, tell me how you design an A/B test when traffic is noisy.",
          instruction: "Probe statistical rigor, guardrail metrics, sample bias, and business impact.",
        },
      ],
    };
  }

  // 2. AI / ML / LLM / Eval / Prompt
  if (/\b(ai|ml|llm|rag|machine learning|inference|voice ai|eval|prompt)\b/.test(lower)) {
    return {
      allowedTools: senior
        ? ["prompt_eval", "code", "whiteboard"]
        : ["prompt_eval", "code", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and the most interesting AI system you've built.",
          instruction: "Warmly ask about their AI engineering journey and real shipped projects.",
        },
        {
          round: 2,
          title: "Applied Python & Data",
          speaker: "priya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Let's start with an approachable coding task. Would you prefer Easy or Medium?",
          instruction: "Keep DSA Easy to Medium (practical Python/data logic). Open code with [TOOL:open_code].",
        },
        {
          round: 3,
          title: "Prompt & Eval Arena",
          speaker: "aditya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine:
            "Now let's test your AI depth in the Prompt & Eval Arena. How would you prevent hallucinations here?",
          instruction: "Push VERY HARD on RAG failure modes, grounding, eval calibration, latency/cost, and prompt injection. Use [TOOL:open_prompt_eval].",
        },
        {
          round: 4,
          title: "AI Reliability & Bar Raiser",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: tell me about a model failure or hallucination you caught in production.",
          instruction: "Probe hard production AI trade-offs, KV-cache, fine-tuning vs prompting, and safety.",
        },
      ],
    };
  }

  // 3. SRE / Cloud / DevOps / Resilience / Build
  if (/\b(sre|site reliability|devops|cloud|resilience|build|infra|chaos)\b/.test(lower)) {
    return {
      allowedTools: senior
        ? ["incident", "whiteboard"]
        : ["incident", "whiteboard", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me about a reliability incident you helped resolve end to end.",
          instruction: "Warmly ask about their infra background and on-call ownership.",
        },
        {
          round: 2,
          title: "Incident Triage Lab",
          speaker: "priya",
          color: "#fef2f2",
          textColor: "#991b1b",
          maxSeconds: 480,
          openingLine:
            "I've opened the Incident Console with live logs and a p99 spike. What's your first hypothesis?",
          instruction: "Probe log triage, retry storms, circuit breakers, and immediate mitigation. Use [TOOL:open_incident].",
        },
        {
          round: 3,
          title: "Reliability Architecture",
          speaker: "aditya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine:
            "Let's map out a resilient architecture on the whiteboard to prevent this class of outage.",
          instruction: "Probe SLOs, backpressure, multi-region failover, and blast radius. Use [TOOL:open_board].",
        },
        {
          round: 4,
          title: "On-Call & Bar Raiser",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: how do you balance shipping velocity against reliability SLOs?",
          instruction: "Evaluate blameless postmortems, automation mindset, and engineering judgment.",
        },
      ],
    };
  }

  // 4. Security / Trust
  if (/\b(security|zero[- ]trust|privacy|trust)\b/.test(lower)) {
    return {
      allowedTools: senior ? ["pr_diff", "code"] : ["pr_diff", "code", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and a subtle security flaw you once uncovered.",
          instruction: "Warmly learn about their security background and practical mindset.",
        },
        {
          round: 2,
          title: "PR Security Audit",
          speaker: "priya",
          color: "#fef2f2",
          textColor: "#991b1b",
          maxSeconds: 480,
          openingLine:
            "I've opened a PR diff for review. Click any risky lines and talk me through the vulnerabilities.",
          instruction: "Focus on signature verification, replay attacks, authz, and race conditions. Use [TOOL:open_pr_diff].",
        },
        {
          round: 3,
          title: "Secure Implementation",
          speaker: "aditya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Let's write a hardened helper in code. Would you prefer Easy, Medium, or Hard?",
          instruction: "Focus on safe token checks, sanitization, and rate limits. Use [TOOL:open_code].",
        },
        {
          round: 4,
          title: "Threat Modeling",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: how would you design zero-downtime key rotation without breaking live clients?",
          instruction: "Evaluate defense-in-depth thinking and pragmatic security trade-offs.",
        },
      ],
    };
  }

  // 5. Product / Growth / Marketplace
  if (/\b(product|growth|marketplace)\b/.test(lower)) {
    return {
      allowedTools: senior
        ? ["product_case", "whiteboard"]
        : ["product_case", "whiteboard", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and a product change you shipped that moved a real metric.",
          instruction: "Focus on user empathy, ownership, and measurable outcomes.",
        },
        {
          round: 2,
          title: "Product Case Canvas",
          speaker: "priya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine:
            "I've opened the Case Canvas. Walk me through your North-Star metric and trade-offs.",
          instruction: "Probe prioritization, constraints, what NOT to build, and rollout phasing. Use [TOOL:open_case].",
        },
        {
          round: 3,
          title: "Flow & Architecture",
          speaker: "aditya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Sketch the end-to-end user and system flow on the whiteboard.",
          instruction: "Explore edge cases, instrumentation, and experiment tracking. Use [TOOL:open_board].",
        },
        {
          round: 4,
          title: "Strategy & Trade-offs",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: tell me about a time two stakeholders disagreed on priority.",
          instruction: "Assess decision clarity, communication, and product taste.",
        },
      ],
    };
  }

  // 6. API Platform / Backend / Fintech / Database / Platform
  if (/\b(api|webhook|backend|fintech|database|platform)\b/.test(lower)) {
    const usePr = senior;
    return {
      allowedTools: senior
        ? ["pr_diff", "whiteboard", "code"]
        : ["api_inspector", "whiteboard", "code"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and the hardest backend system you've owned.",
          instruction: "Warmly explore production ownership and scale experience.",
        },
        {
          round: 2,
          title: usePr ? "PR Diff Review" : "API & Contract Review",
          speaker: "priya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine: usePr
            ? "I've opened a backend PR diff. Click any buggy lines and walk me through your review."
            : "I've opened the API Inspector with a webhook payload. How would you make it idempotent and safe?",
          instruction: usePr
            ? "Probe concurrency, idempotency, signature verification, and DB locking. Use [TOOL:open_pr_diff]."
            : "Probe schema safety, retries, idempotency keys, and signing. Use [TOOL:open_api].",
        },
        {
          round: 3,
          title: "Distributed System Design",
          speaker: "aditya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Let's design this on the whiteboard. Walk me through the high-level architecture.",
          instruction: "Probe partitioning, hot keys, retries, and failure modes. Use [TOOL:open_board].",
        },
        {
          round: 4,
          title: "Scale & Bar Raiser",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: tell me about a tough trade-off between consistency and latency you made.",
          instruction: "Probe senior engineering judgment and pragmatic trade-offs.",
        },
      ],
    };
  }

  // 7. Frontend / Mobile / Graphics
  if (/\b(frontend|mobile|graphics|ui|react)\b/.test(lower)) {
    return {
      allowedTools: senior ? ["code", "pr_diff"] : ["code", "pr_diff", "mcq"],
      rounds: [
        {
          round: 1,
          title: "Intro & Story",
          speaker: "shubh",
          color: "#e8f0fe",
          textColor: "#174ea6",
          maxSeconds: 480,
          openingLine:
            "Hi, welcome! Tell me your story and a UI performance problem you enjoyed solving.",
          instruction: "Explore craft, state management, and real user impact.",
        },
        {
          round: 2,
          title: "UI Coding & State",
          speaker: "priya",
          color: "#f3e8ff",
          textColor: "#5b21b6",
          maxSeconds: 480,
          openingLine:
            "Let's write some practical UI logic. Do you prefer Easy, Medium, or Hard?",
          instruction: "Focus on debouncing, race conditions, caching, or state machines. Use [TOOL:open_code].",
        },
        {
          round: 3,
          title: "PR Diff & Perf Review",
          speaker: "aditya",
          color: "#ecfdf5",
          textColor: "#065f46",
          maxSeconds: 480,
          openingLine:
            "I've opened a PR diff. Spot the bugs, stale closures, or rendering bottlenecks.",
          instruction: "Probe accessibility, rendering, and error handling. Use [TOOL:open_pr_diff].",
        },
        {
          round: 4,
          title: "Craft & Bar Raiser",
          speaker: "kavya",
          color: "#fff7ed",
          textColor: "#9a3412",
          maxSeconds: 480,
          openingLine:
            "Final round: how do you balance animation polish with strict performance budgets?",
          instruction: "Assess product polish, cross-team collaboration, and pragmatism.",
        },
      ],
    };
  }

  // 8. Default SWE / Intern
  return {
    allowedTools: senior ? ["code", "whiteboard"] : ["code", "whiteboard", "mcq"],
    rounds: [
      {
        round: 1,
        title: "Intro & Story",
        speaker: "shubh",
        color: "#e8f0fe",
        textColor: "#174ea6",
        maxSeconds: 480,
        openingLine:
          "Hi, welcome! Tell me your story and what made you apply for this role.",
        instruction: "Ask warmly why they applied and about one project they built.",
      },
      {
        round: 2,
        title: "Coding & Problem Solving",
        speaker: "priya",
        color: "#f3e8ff",
        textColor: "#5b21b6",
        maxSeconds: 480,
        openingLine:
          "Welcome to coding! Are you comfortable with an Easy, Medium, or Hard problem?",
        instruction: "Focus on clean decomposition and edge cases. Open code with [TOOL:open_code].",
      },
      {
        round: 3,
        title: "System Walkthrough",
        speaker: "aditya",
        color: "#ecfdf5",
        textColor: "#065f46",
        maxSeconds: 480,
        openingLine:
          "Let's sketch out the high-level design on the whiteboard.",
        instruction: "Probe components, data flow, and bottlenecks. Use [TOOL:open_board].",
      },
      {
        round: 4,
        title: "Collaboration & Bar Raiser",
        speaker: "kavya",
        color: "#fff7ed",
        textColor: "#9a3412",
        maxSeconds: 480,
        openingLine:
          "Final round: tell me about a tough technical trade-off you owned end to end.",
        instruction: "Assess judgment, clarity, and ownership.",
      },
    ],
  };
}

/**
 * Maps any interview round number + title to its exact preloaded transition video
 * stored in /public/videos/.
 */
export function getRoundTransitionVideo(round: number, title: string): string {
  if (round === 4) return "/videos/finalround.mp4";
  const t = title.toLowerCase();
  if (/sql|funnel/.test(t)) return "/videos/sql.mp4";
  if (/incident|triage/.test(t)) return "/videos/incident-triage.mp4";
  if (/pr\s*(diff|security)|audit/.test(t)) return "/videos/prdiff.mp4";
  if (/product\s*case|case\s*canvas/.test(t)) return "/videos/productcase.mp4";
  if (/prompt|eval\s*arena/.test(t)) return "/videos/prompt-arena.mp4";
  if (/api|contract\s*review/.test(t)) return "/videos/api-review.mp4";
  if (/system\s*design|architecture|walkthrough|threat\s*model/.test(t)) {
    return "/videos/systemdesign.mp4";
  }
  if (/\bdsa\b|coding\s*&\s*problem\s*solving/.test(t)) {
    return "/videos/DSA.mp4";
  }
  return "/videos/coding.mp4";
}

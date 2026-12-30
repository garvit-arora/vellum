export const OMEGA_STEPS = [
  "parse_role",
  "synthesize_problem",
  "build_artifacts",
  "verify_solvability",
  "publish_kit",
] as const;

export type OmegaStepName = (typeof OMEGA_STEPS)[number];

export type KitCategory = "DSA" | "System Design" | "Hybrid";

export type VerificationStatus =
  | "verified"
  | "pending"
  | "blocked"
  | "uninitialized";

export type FairnessStatus = "cleared" | "pending" | "flagged";

export type KitSection = "last_updates" | "shared" | "saved" | "archived";

export interface InterviewKit {
  id: string;
  title: string;
  role: string;
  category: KitCategory;
  section: KitSection;
  updatedLabel: string;
  owner: string;
  questionCount: number;
  verificationStatus: VerificationStatus;
  fairnessStatus: FairnessStatus;
  noveltyGateStatus: "passed" | "pending" | "blocked";
  omegaMemoryId: string | null;
  latestRunId: string | null;
  failureModeSeeds?: string[];
  description: string;
}

export type AgentStatus = "Listening" | "Thinking" | "Speaking" | "Idle";

export interface TranscriptTurn {
  id: string;
  speaker: "ai" | "candidate";
  text: string;
  timestamp: string;
  traceSpanId?: string;
}

/**
 * Phase 1 structural kit records (UI shell only).
 * No fake eval scores, no invented pass rates, no placeholder lorem ipsum.
 * Real generation, sandbox verification, Omega memory IDs, and traceAI spans
 * are wired in Phases 2 & 3.
 */
export const PHASE1_SHELL_KITS: InterviewKit[] = [
  {
    id: "kit-dist-scheduler",
    title: "Distributed Job Scheduler",
    role: "Senior Backend Engineer",
    category: "System Design",
    section: "last_updates",
    updatedLabel: "Template ready",
    owner: "Hiring Pipeline",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Split-brain leader election under network partition",
      "At-least-once delivery with non-idempotent workers",
      "Clock skew breaking delayed-queue leasing",
    ],
    description:
      "Shell blueprint prepared for the Phase 2 Omega generation pipeline. Unverified until sandbox execution and agent-learning-kit gates complete.",
  },
  {
    id: "kit-streaming-median",
    title: "Windowed Telemetry Aggregation",
    role: "Systems & Data Engineer",
    category: "DSA",
    section: "last_updates",
    updatedLabel: "Template ready",
    owner: "Hiring Pipeline",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    description:
      "Shell blueprint for novel algorithmic prompt generation with edge-case test synthesis and isolated worker verification.",
  },
  {
    id: "kit-rag-eval-gate",
    title: "Retrieval Citation Verifier",
    role: "AI Software Engineer",
    category: "Hybrid",
    section: "shared",
    updatedLabel: "Template ready",
    owner: "AI Platform Team",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Stale vector index returning revoked policy docs",
      "High-recall chunking diluting faithfulness checks",
    ],
    description:
      "Shell blueprint combining coding verification (Monaco) and architecture tradeoffs (Excalidraw). Awaiting Phase 2 agent runner.",
  },
  {
    id: "kit-rate-limiter",
    title: "Adaptive Multi-Tenant Limiter",
    role: "Platform Engineer",
    category: "System Design",
    section: "saved",
    updatedLabel: "Template ready",
    owner: "Core Infra",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: [
      "Hot-key contention on Redis token bucket",
      "Noisy-neighbor burst starving control plane",
    ],
    description:
      "Saved system design blueprint seeded with failure-mode constraints inspired by ai-system-design-guide.",
  },
];

export const FAIRNESS_NOTICE_ITEMS = [
  "No age, gender, race, or demographic attributes are collected or scored.",
  "No college name, pedigree, or institution prestige signals enter the rubric.",
  "No candidate photo, facial expression, or appearance scoring is performed.",
  "Audio/video streams stay local to WebRTC session checks unless explicitly recorded by policy.",
  "Every rubric criterion must link directly to observable transcript or code-execution evidence.",
];

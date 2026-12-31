import type { InterviewKit, KitCategory } from "./types";

/**
 * 36 curated engineering roles + novel combined interview prompts
 * inspired by LeetCode Hard patterns, open-interview/open-interview,
 * and framgia/awesome-interviews. Every prompt fuses 2+ real concepts
 * so standard memorized answers do not work.
 */
const ROLE_SEEDS: Array<[string, string, string, KitCategory, string]> = [
  ["kit-dist-scheduler", "Distributed Job Scheduler", "Senior Backend Engineer", "System Design", "Fuse Raft lease fencing with delayed priority queues to prevent duplicate execution under split-brain partitions."],
  ["kit-streaming-median", "Windowed Telemetry Aggregation", "Systems & Data Engineer", "DSA", "Combine sliding-window monotonic deques with two-heap median tracking over out-of-order sensor streams."],
  ["kit-rag-eval-gate", "Retrieval Citation Verifier", "AI Software Engineer", "Hybrid", "Pair hybrid BM25 + vector ranking with strict claim-level grounding checks and revoked-document invalidation."],
  ["kit-rate-limiter", "Adaptive Multi-Tenant Limiter", "Platform Engineer", "System Design", "Design a hierarchical token bucket with hot-key sharding and noisy-neighbor backpressure across edge POPs."],
  ["kit-staff-frontend", "Collaborative Rich-Text Engine", "Staff Frontend Engineer", "Hybrid", "Merge CRDT text indexing with virtualized viewport windowing for 100k-node real-time documents."],
  ["kit-ml-feature-store", "Low-Latency Feature Store", "ML Platform Engineer", "System Design", "Unify point-in-time historical backfill with sub-10ms online Redis serving and skew detection."],
  ["kit-graph-fraud-ring", "Temporal Fraud Ring Detector", "Backend Engineer (Trust)", "DSA", "Combine union-find with time-decayed cycle detection to catch coordinated multi-hop payment rings."],
  ["kit-k8s-autoscaler", "Predictive Pod Autoscaler", "Site Reliability Engineer", "System Design", "Design a Kubernetes HPA controller handling cold starts, burst traffic prediction, and cascading retries."],
  ["kit-llm-router", "Semantic LLM Gateway", "AI Infrastructure Engineer", "Hybrid", "Build latency-SLA model routing combining token-bucket cost budgets, semantic caching, and fallback chains."],
  ["kit-search-autocomplete", "Typo-Tolerant Prefix Engine", "Search Ranking Engineer", "DSA", "Fuse compressed radix tries with bounded Levenshtein automaton filtering under 15ms p99."],
  ["kit-payment-ledger", "Double-Entry Ledger Core", "Fintech Backend Engineer", "System Design", "Design an immutable ACID ledger guaranteeing idempotency across concurrent webhooks and currency swaps."],
  ["kit-video-sfu", "Adaptive WebRTC SFU", "Real-Time Media Engineer", "System Design", "Architect selective forwarding with simulcast layer switching and packet-loss recovery at 10k concurrent rooms."],
  ["kit-compiler-dce", "Incremental Bundle Optimizer", "Developer Tools Engineer", "DSA", "Combine dependency DAG topological pruning with live-variable reachability for sub-second HMR rebuilds."],
  ["kit-db-wal-recovery", "Write-Ahead Log Engine", "Database Internals Engineer", "System Design", "Design ARIES-style crash recovery with page checksums, group commit, and snapshot isolation."],
  ["kit-k-way-log-merge", "Distributed Trace Reconstructor", "Observability Engineer", "DSA", "Fuse k-way min-heap merge with clock-skew interval adjustment to reconstruct causal span waterfalls."],
  ["kit-zero-trust-iam", "Fine-Grained Authz Service", "Security Engineer", "System Design", "Model Zanzibar-style relationship graphs with cycle-safe caching and instant permission revocation."],
  ["kit-mobile-offline-sync", "Offline-First Sync Engine", "Staff Mobile Engineer", "Hybrid", "Design deterministic conflict resolution over delta queues when flaky cellular clients reconnect."],
  ["kit-gpu-batch-scheduler", "Dynamic LLM Batch Scheduler", "Inference Systems Engineer", "System Design", "Combine continuous iteration-level batching with KV-cache eviction policies under strict TTFT SLOs."],
  ["kit-interval-gpu-alloc", "Preemptible Cluster Packing", "Cloud Infra Engineer", "DSA", "Solve weighted interval scheduling combined with bin-packing fragmentation bounds for GPU jobs."],
  ["kit-ads-bid-pacing", "Real-Time Auction Pacer", "Ads Systems Engineer", "System Design", "Design sub-50ms RTB bidding with PID budget pacing and duplicate-impression filtering."],
  ["kit-cdn-purge-tree", "Global Edge Cache Invalidator", "Edge Network Engineer", "DSA", "Combine prefix-tree surrogate-key mapping with gossip propagation for sub-second global purges."],
  ["kit-agent-sandbox", "Code-Execution Sandbox Fleet", "AI Agent Engineer", "System Design", "Design microVM warm pools with syscall filtering, egress isolation, and deterministic replay."],
  ["kit-shortest-evacuation", "Multi-Hazard Dynamic Routing", "Algorithms Engineer", "DSA", "Fuse Dijkstra with time-dependent edge closures and capacity-constrained flow splitting."],
  ["kit-geo-dispatch", "Live Ride Dispatch Matcher", "Marketplace Engineer", "System Design", "Combine H3 geospatial indexing with bipartite matching optimization under surge churn."],
  ["kit-notification-fanout", "Multi-Channel Alert Router", "Product Backend Engineer", "System Design", "Architect priority fan-out across push, email, and SMS with quiet-hour batching and delivery SLAs."],
  ["kit-regex-log-scanner", "Streaming PII Redactor", "Data Privacy Engineer", "DSA", "Fuse Aho-Corasick multi-pattern matching with streaming state carry-over across chunk boundaries."],
  ["kit-webhook-retry", "Reliable Webhook Dispatcher", "API Platform Engineer", "System Design", "Design tenant-isolated retry queues with exponential jitter, circuit breakers, and replay tooling."],
  ["kit-feature-flags", "Instant Flag Evaluation Mesh", "Platform Architect", "Hybrid", "Combine streaming rule diffs with consistent bucketing so zero network hops occur on hot paths."],
  ["kit-speech-endpoint", "Low-Latency Voice Pipeline", "Voice AI Engineer", "Hybrid", "Balance VAD silence endpointing, barge-in cancellation, and streaming TTS playback buffers."],
  ["kit-matrix-image-pipe", "Streaming Image Tile Engine", "Graphics Systems Engineer", "DSA", "Combine quadtree spatial compression with LRU-K eviction across concurrent viewport pans."],
  ["kit-ci-build-cache", "Content-Addressable Build Grid", "Build Systems Engineer", "System Design", "Design remote action execution using Merkle artifact hashing and speculative scheduling."],
  ["kit-social-feed-rank", "Hybrid Feed Fan-Out", "Growth Backend Engineer", "System Design", "Balance push-on-write vs pull-on-read for celebrity hot keys with real-time diversity reranking."],
  ["kit-sql-query-plan", "Cost-Based Join Optimizer", "Query Engine Engineer", "DSA", "Combine dynamic-programming join ordering with cardinality histogram estimation under memory caps."],
  ["kit-chaos-injector", "Automated Fault Mesh", "Resilience Engineer", "System Design", "Design scoped latency/error injection with automated SLO abort triggers and blast-radius caps."],
  ["kit-eval-harness", "Continuous LLM Eval Harness", "AI Quality Engineer", "Hybrid", "Pair deterministic assertion gates with pairwise LLM-judge calibration and regression alerts."],
  ["kit-secret-rotation", "Zero-Downtime Key Rotator", "Cloud Security Engineer", "System Design", "Architect dual-key envelope encryption rollover across stateless microservices without dropped requests."],
  // Internship tracks (10 curated intern interview kits)
  ["kit-intern-swe", "Rate-Limited Cache Simulator", "Software Engineering Intern", "DSA", "Combine hash maps with bounded LRU eviction and per-user request throttling in clean, testable code."],
  ["kit-intern-frontend", "Debounced Search & Infinite List", "Frontend Engineering Intern", "Hybrid", "Build accessible type-ahead search with stale-request cancellation, keyboard nav, and smooth virtualization."],
  ["kit-intern-backend", "Idempotent Order Queue API", "Backend Engineering Intern", "System Design", "Design a clean REST order service handling duplicate retries, status polling, and dead-letter recovery."],
  ["kit-intern-ai-ml", "Mini RAG Evaluation Pipeline", "AI / ML Intern", "Hybrid", "Combine chunk retrieval scoring with simple hallucination checks and grounded answer comparison metrics."],
  ["kit-intern-data", "Streaming Session Funnel Metrics", "Data Science Intern", "DSA", "Compute rolling conversion funnels and anomaly flags over messy timestamped event logs using Python/Pandas."],
  ["kit-intern-fullstack", "Live Poll & Leaderboard App", "Full-Stack Intern", "Hybrid", "Model real-time vote deduplication, optimistic UI updates, and consistent pagination under concurrent bursts."],
  ["kit-intern-mobile", "Offline Drafts & Retry Sync", "Mobile Engineering Intern", "Hybrid", "Design local persistence for form drafts that auto-syncs cleanly when connectivity flips online."],
  ["kit-intern-devops", "CI Test Flake Triage Service", "Cloud & DevOps Intern", "System Design", "Build a lightweight build-log collector that detects flaky tests, caches artifacts, and notifies owners."],
  ["kit-intern-security", "Input Sanitizer & Token Guard", "Security Engineering Intern", "DSA", "Implement safe token expiry checks, rate-limited login lockouts, and basic injection pattern scanning."],
  ["kit-intern-product", "Feature Flag Rollout Simulator", "Product Engineering Intern", "Hybrid", "Combine deterministic user bucketing with instant kill-switches and clean A/B experiment tracking."],
];

export const EXPANDED_ROLE_KITS: InterviewKit[] = ROLE_SEEDS.map(
  ([id, title, role, category, description], idx) => ({
    id,
    title,
    role,
    category,
    section:
      idx < 12
        ? "last_updates"
        : idx < 24
          ? "shared"
          : "saved",
    updatedLabel: "Ready",
    owner: "Hiring Pipeline",
    questionCount: 1,
    verificationStatus: "uninitialized",
    fairnessStatus: "cleared",
    noveltyGateStatus: "passed",
    omegaMemoryId: null,
    latestRunId: null,
    description,
  })
);

export const INTERVIEW_ROUNDS = [
  {
    round: 1,
    title: "Intro & Story",
    speaker: "shubh",
    color: "#e8f0fe",
    textColor: "#174ea6",
    maxSeconds: 480,
    openingLine:
      "Hi, welcome! Tell me your story and what made you apply for this role.",
    instruction:
      "Ask warmly why they applied and about their personal story/journey. Keep follow-ups minimal (at most 1 brief follow-up per answer) before gently moving forward. Maximum 8 minutes.",
  },
  {
    round: 2,
    title: "DSA & Problem Solving",
    speaker: "priya",
    color: "#f3e8ff",
    textColor: "#5b21b6",
    maxSeconds: 480,
    openingLine:
      "Welcome to the coding round! Are you more comfortable starting with an Easy, Medium, or Hard problem? Anytime you need help or want to check your approach, just let me know.",
    instruction:
      "FIRST ask if they prefer Easy, Medium, or Hard. For AI/ML/Data roles, keep DSA easy to medium (practical Python/Pandas/pipeline) while pushing hard on AI concepts. For other roles, ask a novel DSA problem. Open the code editor with [TOOL:open_code].",
  },
  {
    round: 3,
    title: "System Design",
    speaker: "aditya",
    color: "#ecfdf5",
    textColor: "#065f46",
    maxSeconds: 480,
    openingLine:
      "Let's jump into System Design. I've opened the whiteboard for you — walk me through the high-level architecture you'd start with.",
    instruction:
      "Probe high-scale architecture, whiteboard diagrams ([TOOL:open_board]), partitions, hot keys, retries, and real-world failure modes.",
  },
  {
    round: 4,
    title: "AI & Bar Raiser",
    speaker: "kavya",
    color: "#fff7ed",
    textColor: "#9a3412",
    maxSeconds: 480,
    openingLine:
      "Welcome to our final round. Tell me about one tough technical trade-off you owned end to end.",
    instruction:
      "Evaluate deep engineering judgment, AI/production reliability tradeoffs, ambiguity handling, and ownership stories.",
  },
] as const;

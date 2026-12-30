# Vellum — AI Technical Interview & Question Verification Platform

Built for **Future AGI Hacks (Problem Statement 03: Hiring & People)**.  
Strict monochrome UI (`#000000` / `#0A0A0A` / `#FFFFFF` / `#A3A3A3` / `1px solid rgba(255,255,255,0.12)`), powered by **Azure OpenAI**, **React Bits** (`@react-bits/BlurText`, `Waves`, `ShinyText`), **Motion (`motion/react`)**, **Monaco Editor**, **Excalidraw**, and an instrumented **Future AGI** loop (`traceAI` + Omega Memory + `agent-learning-kit` gates).

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Fill in AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_DEPLOYMENT, AZURE_OPENAI_API_KEY
# Optionally fill in FI_API_KEY, FI_SECRET_KEY, OMEGA_API_URL, OMEGA_API_KEY

# 3. Start development server
npm run dev
```

Open `http://localhost:3000`.

### Verification Commands

```bash
npm run typecheck
npm run build
```

## Screens & Architecture

| Route | Purpose |
|---|---|
| `/` | Recruiter Dashboard: compact left rail, collapsible sidebar (`Last Updates`, `Shared`, `Saved`, `Archived`), `⌘K` search, 4 action triggers, Azure OpenAI generation modal, and kit verification badges. |
| `/room/[id]/prep` | Pre-Check & Consent: live WebRTC camera/mic permission check (grayscale local preview), PII/fairness notice, and required consent gates. |
| `/room/[id]` | Live Interview Room: asymmetric AI transcript + `Listening`/`Thinking`/`Speaking` badge, React Bits monochrome `Waves` horizon, WebRTC candidate feed, Azure OpenAI follow-up turn input, floating bottom dock, switchable **Monaco Editor** (with live `node:vm` sandbox runner), **Excalidraw** (System Design whiteboard), and live **traceAI** span drawer. |
| `/runs/[runId]` | Traces & Rubric Report: `traceAI` waterfall spans with UUID trace/span IDs, `agent-learning-kit` gate verdicts, sandbox test-case results, Omega Memory anti-memorization check, and evidence-linked rubric table. |

## API Endpoints

- `GET /api/status` — honest runtime status for Azure OpenAI, Future AGI trace/Omega sync, sandbox mode, and local store counts (never exposes secrets).
- `GET /api/kits`, `POST /api/kits` — list and persist interview kits in `.data/vellum-store.json`.
- `POST /api/kits/generate` — durable pipeline: `jd.parse` → `omega.memory.lookup` → Azure OpenAI generation (`zod`-validated JSON) → isolated `node:vm` reference test execution → `agent-learning-kit` gates (`novelty`, `solvability`, `faithfulness`, `fairness_pii`) → Omega Memory & `traceAI` persistence.
- `POST /api/sandbox/run` — runs candidate code from Monaco against the kit's test suite in an isolated `node:vm` context (no `require`, `process`, `fs`, or `fetch`).
- `POST /api/interview/turn` — live Azure OpenAI technical interviewer follow-up turn.
- `POST /api/interview/evaluate` — evidence-linked rubric scorer via Azure OpenAI.
- `GET /api/runs`, `GET /api/runs/[runId]` — fetch real persisted `traceAI` runs and Omega Memory records.

## Environment Variables

See [.env.example](.env.example). Supports both Azure OpenAI `chat_completions` and `responses` API styles via `AZURE_OPENAI_API_STYLE`. When `FI_API_KEY` + `FI_SECRET_KEY` are set, traces are also forwarded to `FI_TRACE_ENDPOINT`; when omitted, traces and Omega Memory persist locally in `.data/vellum-store.json`.

## Hallucination-Prevention Note

**Zero unverified outputs enter live rooms or rubric scores:** Every generated coding prompt is parsed with strict `zod` schemas and must pass actual execution of its `referenceSolution` against every generated edge test case in the isolated `node:vm` sandbox before leaving `blocked` status. Every rubric criterion requires a verbatim `evidenceQuote` from the candidate transcript or sandbox output; if evidence is missing, the grader must return `score: null` rather than inventing a score, and missing Azure OpenAI credentials fail transparently with HTTP `503` instead of returning fake mock data.

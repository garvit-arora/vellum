<div align="center">

<img src="./public/vellum.png" alt="Vellum" width="56" />

# Vellum

**Voice-first AI technical interviews that adapt to the real role.**

[Launch Vellum](https://vellum-ul36.onrender.com) · [Fairness Policy](https://vellum-ul36.onrender.com/policy)

</div>

---

## Overview

Vellum replaces static LeetCode question banks with live, role-adaptive technical interviews. Every session combines real-world problem generation, natural voice conversation, role-specific interactive workbenches, layered anti-cheat and prompt-injection guardrails, and full observability backed by **Future AGI** and **Sarvam AI**.

Designed for modern hiring teams and non-technical recruiters alike, Vellum handles everything from candidate intake forms and automated outreach workflows to live proctored interviews and evidence-linked evaluation reports.

---

## Why Vellum

- **No Stale Question Banks:** Continuously refreshes live engineering news and incidents every 6 hours, synthesizing novel, un-googlable problems tailored to the role.
- **Role-Specific Interviews:** Every track runs 4 dedicated rounds and exposes only the tools that belong to that role. No forced generic loop across every hire.
- **Built for Fairness & Trust:** Evaluates strictly on session evidence (transcript excerpts, code runs, whiteboard architecture, and workbench submissions). Never scores age, gender, ethnicity, college pedigree, or appearance.
- **Production Guardrails:** Layered pre- and post-inference firewall protects interviewer identity, blocks prompt injection and score manipulation, and honors natural voice requests to end the session.
- **Zero-Friction Recruiter OS:** Manage 46+ full-time and internship kits, build candidate forms with AI, trigger outreach from Google Sheets/Excel/Forms, and issue permanent one-time invite links.

---

## Role-Adaptive Interview Tracks

| Track | Dedicated Tools | Interview Flow |
| :--- | :--- | :--- |
| **Data Science & Analytics** | SQL Lab, Code *(+ MCQ for non-senior)* | Intro → SQL & Funnel Analysis → Python & Data Modeling → Metrics & Experimentation |
| **AI / ML / LLM Engineering** | Prompt & Eval Arena, Code *(+ Board for senior)* | Intro → Applied Python & Data → Prompt & Eval Arena → AI Reliability & Bar Raiser |
| **SRE / Cloud / DevOps** | Incident Console, Whiteboard | Intro → Incident Triage Lab → Reliability Architecture → On-Call & Bar Raiser |
| **Security & Trust** | PR Diff Review, Code | Intro → PR Security Audit → Secure Implementation → Threat Modeling |
| **Product & Growth** | Case Canvas, Whiteboard | Intro → Product Case Canvas → Flow & Architecture → Strategy & Trade-offs |
| **Backend & API Platform** | PR Diff / API Inspector, Whiteboard, Code | Intro → PR Diff or API Review → Distributed System Design → Scale & Bar Raiser |
| **Frontend & Mobile** | Code, PR Diff Review | Intro → UI Coding & State → PR Diff & Perf Review → Craft & Bar Raiser |
| **Software Engineering & Internships** | Code, Whiteboard *(+ MCQ for non-senior)* | Intro → Coding & Problem Solving → System Walkthrough → Collaboration & Growth |

---

## Interactive Interview Workbenches

- **Monaco Code Editor:** Multi-language live coding with Easy, Medium, and Hard difficulty support and strict AI-judged test execution.
- **Excalidraw Architecture Board:** System design canvas evaluated directly on candidate command or voice request.
- **SQL Lab:** Sample schema and live table preview paired with a query editor for data and analytics roles.
- **PR Diff Review:** Color-coded unified diffs where candidates flag bugs and race conditions line by line.
- **Incident Console:** Animated p99 latency spikes and severity-filterable production logs for live outage triage.
- **Prompt & Eval Arena:** System prompt refinement paired with grounding test cases and pass/fail checks.
- **API Inspector:** Webhook payload inspection with live JSON validation, idempotency, and security review.
- **Product Case Canvas:** Structured cards for North-Star metrics, trade-offs, and two-week rollout plans.
- **Adaptive MCQ Fallback:** Gentle concept checks automatically unlocked only for non-senior and internship candidates when stuck. Disabled for senior and staff roles.

---

## Integrity, Guardrails & Reliability

- **Proctoring & Fullscreen Enforcement:** Mandatory camera, microphone, and Entire Screen sharing during onboarding. Exiting fullscreen triggers a **15-second red countdown** and automatically ends and submits the session if the candidate does not return.
- **10-Warning Audit Trail:** Tracks tab switches, lost focus, multi-display setups, camera occlusion, and gaze/phone distractions.
- **One-Time Expiring Links:** Every candidate receives a unique token that permanently expires when the interview finishes, times out, or closes.
- **Resumable Candidate Onboarding:** Form entries, step progress, and uploaded resumes are preserved if a candidate accidentally closes their browser mid-onboarding.
- **Prompt-Injection Firewall:** Blocks instruction overrides, system-prompt exfiltration, self-scoring requests, solution extraction, and model identity probes. All blocked attempts are recorded in Future AGI traces.

---

## Powered By

- **Future AGI:** Distributed tracing (`OTLP/HTTP`), Knowledge Base storage for scrubbed candidate resumes and form responses, and closed-loop question calibration.
- **Sarvam AI:** Low-latency voice-first speech-to-text and distinct multi-round text-to-speech (`bulbul:v3`).
- **Azure OpenAI:** Role-specialized problem synthesis, adaptive live interviewing, and evidence-linked rubric evaluation.
- **MongoDB Atlas & Resend:** Persistent recruiter accounts, durable job forms, workflows, token expiration, and automated Round 1 & report emails.

---

<div align="center">

Built by the Vellum team for **Future AGI Hacks (Problem Statement 03: Hiring & People)**.

</div>

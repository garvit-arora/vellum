import { promises as fs } from "fs";
import path from "path";
import type { BehaviorEvent, CandidateProfile } from "./candidate-store";

export interface CandidateReport {
  candidateId: string;
  kitId: string;
  name: string;
  email: string;
  linkedin?: string;
  github?: string;
  about?: string;
  resumeFileName?: string;
  hasResume: boolean;
  skills: string[];
  highlights: string[];
  createdAt: string;
  eventsCount: number;
  answerCount: number;
  warningCount: number;
  warningBreakdown: Record<string, number>;
  completed: boolean;
  terminatedByWarnings: boolean;
  score: number;
  recommendation: "Strong Hire" | "Hire" | "Review" | "Incomplete";
  summary: string;
  evidenceSnippets: string[];
  timeline: Array<{
    type: string;
    detail: string;
    timestamp: string;
  }>;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PEOPLE_PATH = path.join(DATA_DIR, "people-store.json");

export async function getAllCandidateReports(): Promise<CandidateReport[]> {
  let candidates: CandidateProfile[] = [];
  let events: BehaviorEvent[] = [];

  try {
    const raw = await fs.readFile(PEOPLE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as {
      candidates?: CandidateProfile[];
      events?: BehaviorEvent[];
    };
    candidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
    events = Array.isArray(parsed.events) ? parsed.events : [];
  } catch {
    return [];
  }

  const reports: CandidateReport[] = candidates.map((c) => {
    const mine = events.filter(
      (ev) =>
        (ev.candidateId && ev.candidateId === c.candidateId) ||
        (!ev.candidateId && ev.kitId === c.kitId)
    );
    const answers = mine.filter((ev) => ev.type === "answer");
    const warnings = mine.filter((ev) => ev.type.startsWith("warning_"));
    const warningBreakdown: Record<string, number> = {};
    for (const w of warnings) {
      warningBreakdown[w.type] = (warningBreakdown[w.type] || 0) + 1;
    }
    const completed = mine.some((ev) => ev.type === "interview_completed");
    const terminatedByWarnings = mine.some(
      (ev) => ev.type === "interview_terminated_warnings"
    );

    const hasResume = Boolean(
      c.resumeFileName || (c.resumeText && c.resumeText.trim().length > 20)
    );
    const skills = Array.isArray(c.extractedSkills) ? c.extractedSkills : [];
    const highlights = Array.isArray(c.extractedHighlights)
      ? c.extractedHighlights
      : [];

    // Evidence-based composite score (never uses demographic fields)
    let score = 42;
    if (hasResume) score += 12;
    score += Math.min(18, skills.length * 3);
    score += Math.min(20, answers.length * 4);
    if (completed) score += 14;
    score -= Math.min(28, warnings.length * 6);
    if (terminatedByWarnings) score -= 18;
    score = Math.max(15, Math.min(98, Math.round(score)));

    let recommendation: CandidateReport["recommendation"] = "Review";
    if (terminatedByWarnings || (answers.length === 0 && !completed)) {
      recommendation = "Incomplete";
    } else if (score >= 82) {
      recommendation = "Strong Hire";
    } else if (score >= 66) {
      recommendation = "Hire";
    }

    const summaryParts: string[] = [];
    if (hasResume) {
      summaryParts.push(
        `Submitted resume (${c.resumeFileName || "parsed text"}) with ${skills.length} extracted technical skills.`
      );
    } else {
      summaryParts.push("No resume file attached during onboarding.");
    }
    if (answers.length > 0) {
      summaryParts.push(`Logged ${answers.length} live interview responses.`);
    }
    if (warnings.length > 0) {
      summaryParts.push(`Recorded ${warnings.length} proctoring warning(s).`);
    } else {
      summaryParts.push("Zero proctoring warnings recorded.");
    }
    if (completed) {
      summaryParts.push("Completed full interview flow.");
    } else if (terminatedByWarnings) {
      summaryParts.push("Session ended early due to proctoring violations.");
    }

    const evidenceSnippets = answers
      .slice(-4)
      .map((a) => a.detail.replace(/\s+/g, " ").trim())
      .filter((t) => t.length > 0);

    return {
      candidateId: c.candidateId,
      kitId: c.kitId,
      name: c.name || "Unnamed Candidate",
      email: c.email || "",
      linkedin: c.linkedin,
      github: c.github,
      about: c.about,
      resumeFileName: c.resumeFileName,
      hasResume,
      skills: skills.slice(0, 10),
      highlights: highlights.slice(0, 5),
      createdAt: c.createdAt,
      eventsCount: mine.length,
      answerCount: answers.length,
      warningCount: warnings.length,
      warningBreakdown,
      completed,
      terminatedByWarnings,
      score,
      recommendation,
      summary: summaryParts.join(" "),
      evidenceSnippets,
      timeline: mine.slice(-20).map((ev) => ({
        type: ev.type,
        detail: ev.detail,
        timestamp: ev.timestamp,
      })),
    };
  });

  return reports.sort(
    (a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt)
  );
}

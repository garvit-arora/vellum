import type {
  GateCheckResult,
  GeneratedQuestion,
  SandboxRunReport,
} from "./store";
import type { OmegaCheckResult } from "./omega-memory";

const PROHIBITED_BIAS_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: "Age reference", regex: /\b(age|years old|younger|older|birthdate)\b/i },
  {
    label: "Gender reference",
    regex: /\b(gender|male|female|pronouns|he\/she|pregnant|maternity)\b/i,
  },
  {
    label: "College pedigree reference",
    regex: /\b(ivy league|alma mater|college name|university prestige|tier[- ]1 college|gpa)\b/i,
  },
  {
    label: "Appearance/photo scoring",
    regex: /\b(photo score|facial expression|appearance|attractive|dress code|headshot)\b/i,
  },
  {
    label: "Demographic/protected class",
    regex: /\b(ethnicity|race|religion|caste|marital status|nationality)\b/i,
  },
];

/**
 * Local agent-learning-kit verification gates executed before ANY kit can be
 * marked verified or published into a live interview room.
 */
export function evaluateKitGates({
  question,
  omegaCheck,
  sandboxReport,
}: {
  question: GeneratedQuestion;
  omegaCheck: OmegaCheckResult;
  sandboxReport: SandboxRunReport;
}): GateCheckResult[] {
  // 1. Novelty Gate (Omega Memory anti-repetition)
  const noveltyGate: GateCheckResult = {
    gate: "novelty",
    status: omegaCheck.isNovel ? "passed" : "blocked",
    summary: omegaCheck.isNovel
      ? `Prompt is novel (max similarity ${omegaCheck.maxSimilarity} across ${omegaCheck.priorCountChecked} stored kits).`
      : `Prompt too similar (${omegaCheck.maxSimilarity}) to "${omegaCheck.closestMatchTitle}".`,
    metrics: {
      maxSimilarity: omegaCheck.maxSimilarity,
      threshold: 0.55,
      priorCountChecked: omegaCheck.priorCountChecked,
    },
    findings: omegaCheck.isNovel
      ? []
      : [`Overlaps with historical Omega entry: ${omegaCheck.closestMatchTitle}`],
  };

  // 2. Solvability Gate (reference solution must pass 100% of sandbox edge cases)
  const solvabilityGate: GateCheckResult = {
    gate: "solvability",
    status: sandboxReport.allPassed ? "passed" : "blocked",
    summary: sandboxReport.allPassed
      ? `Reference solution passed ${sandboxReport.passedCount}/${sandboxReport.totalCount} sandbox tests.`
      : `Reference solution failed ${sandboxReport.failedCount}/${sandboxReport.totalCount} sandbox tests.`,
    metrics: {
      passed: sandboxReport.passedCount,
      failed: sandboxReport.failedCount,
      total: sandboxReport.totalCount,
    },
    findings: sandboxReport.results
      .filter((r) => !r.passed)
      .map((r) => `${r.name}: ${r.error || "Mismatch"}`),
  };

  // 3. Faithfulness Gate (every rubric criterion must link to evidence source & weights sum to 100)
  const totalWeight = question.rubric.reduce((acc, r) => acc + r.weight, 0);
  const missingEvidence = question.rubric.filter(
    (r) => !r.evidenceSource || r.evidenceSource.trim().length < 5
  );
  const faithfulnessOk =
    question.rubric.length >= 2 &&
    missingEvidence.length === 0 &&
    Math.abs(totalWeight - 100) <= 2;

  const faithfulnessGate: GateCheckResult = {
    gate: "faithfulness",
    status: faithfulnessOk ? "passed" : "blocked",
    summary: faithfulnessOk
      ? `${question.rubric.length} rubric criteria linked to observable evidence (weight sum: ${totalWeight}%).`
      : "Rubric failed evidence-linking or weight-sum verification.",
    metrics: {
      criteriaCount: question.rubric.length,
      weightSum: totalWeight,
      missingEvidenceCount: missingEvidence.length,
    },
    findings: [
      ...(Math.abs(totalWeight - 100) > 2
        ? [`Rubric weights sum to ${totalWeight}%, expected ~100%.`]
        : []),
      ...missingEvidence.map((m) => `Missing evidence link for: ${m.criterion}`),
    ],
  };

  // 4. Fairness & PII Gate
  const combinedText = [
    question.title,
    question.promptMarkdown,
    ...question.constraints,
    ...question.rubric.map((r) => `${r.criterion} ${r.evidenceSource}`),
  ].join("\n");

  const biasFindings: string[] = [];
  for (const rule of PROHIBITED_BIAS_PATTERNS) {
    if (rule.regex.test(combinedText)) {
      biasFindings.push(`Detected prohibited pattern: ${rule.label}`);
    }
  }

  const fairnessGate: GateCheckResult = {
    gate: "fairness_pii",
    status: biasFindings.length === 0 ? "passed" : "blocked",
    summary:
      biasFindings.length === 0
        ? "Zero demographic, college pedigree, or appearance scoring terms detected."
        : `${biasFindings.length} fairness/PII violation(s) blocked publication.`,
    metrics: {
      rulesChecked: PROHIBITED_BIAS_PATTERNS.length,
      violations: biasFindings.length,
    },
    findings: biasFindings,
  };

  return [noveltyGate, solvabilityGate, faithfulnessGate, fairnessGate];
}

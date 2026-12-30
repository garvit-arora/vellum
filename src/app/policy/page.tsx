"use client";

export default function FairnessPolicyPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      {/* Clean brand header — zero back button */}
      <header className="sticky top-0 z-20 flex h-16 items-center border-b border-[#E5E7EB] bg-white/95 px-6 backdrop-blur-md sm:px-10">
        <div className="flex items-center gap-2.5">
          <img
            src="/vellum.png"
            alt="Vellum"
            className="h-7 w-7 rounded-md object-contain"
          />
          <span className="font-display text-[15px] font-semibold tracking-tight text-[#111827]">
            Vellum
          </span>
        </div>
      </header>

      {/* Centered soft banner matching editorial policy layout */}
      <div className="w-full border-b border-[#EFEFEF] bg-[#F6F5F8] px-6 py-12 text-center sm:py-14">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
          Fairness &amp; Proctoring Policy
        </h1>
        <p className="mt-2.5 text-sm text-[#6B7280]">
          How Vellum protects candidate fairness, privacy, and interview integrity.
        </p>
      </div>

      {/* Single-column numbered editorial document */}
      <main className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
        <p className="text-[14.5px] leading-relaxed text-[#4B5563]">
          This Fairness &amp; Proctoring Policy explains the technical guardrails
          governing every interview kit, resume upload, live voice session, code
          evaluation, and rubric generated on Vellum. Every session operates under
          strictly auditable rules before results reach a recruiter.
        </p>

        <div className="mt-10 space-y-10">
          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              1. Zero Demographic Scoring
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              Evaluation rubrics and candidate rankings strictly exclude personal
              and demographic attributes. The following signals are never scored or
              weighted in any automated or recruiter-facing report:
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#4B5563]">
              <li>Age, date of birth, or graduation year</li>
              <li>Gender identity or inferred pronouns</li>
              <li>College pedigree, institution name, or GPA weighting</li>
              <li>Facial appearance, expressions, lighting, or video snapshots</li>
              <li>Race, ethnicity, religion, marital status, or nationality</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              2. Evidence-Linked Grading Only
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              Every technical rubric score requires verifiable evidence linked to
              the session itself — verbatim transcript excerpts, strict code judge
              test outputs, or whiteboard architecture summaries. When evidence is
              insufficient, Vellum records no score rather than guessing.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              3. Proctoring &amp; the 10-Warning Rule
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              To keep assessments fair across all candidates, Vellum monitors
              session integrity transparently during live interviews:
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#4B5563]">
              <li>Entire Screen sharing, active camera, and microphone are required during onboarding.</li>
              <li>Exiting fullscreen, switching tabs, losing window focus, or connecting multiple displays triggers a logged warning.</li>
              <li>Camera occlusion or extended off-screen gaze changes trigger a logged warning.</li>
              <li>Each warning is displayed clearly in real time. Reaching 10 warnings closes and submits the session automatically.</li>
              <li>Once a session ends for any reason, warning tracking stops immediately and the unique invite link expires permanently.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              4. Resume Sanitization &amp; Knowledge Base Hygiene
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              Uploaded resumes are parsed server-side and scrubbed of demographic
              markers prior to Hybrid RAG chunking and Future AGI Knowledge Base
              indexing. Only role-relevant technical skills, systems experience,
              and project highlights are surfaced during the interview.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              5. Novel Question Integrity
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              To avoid rewarding memorized question banks, Vellum blends live
              engineering signals and Codeforces problem patterns while checking
              novelty against Omega Memory history before publishing interview kits.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              6. Audit Trail &amp; Traceability
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              All question-generation steps, checkpoints, code evaluations, and
              interviewer turns are instrumented with Future AGI traceAI spans so
              hiring teams can inspect every automated decision end to end.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              7. Changes to This Policy
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#4B5563]">
              We may update this policy as Vellum&apos;s evaluation pipelines and
              fairness gates evolve. The latest version is always published on this
              page and applies uniformly to all active interview kits.
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-[#E5E7EB] pt-6 text-xs text-[#9CA3AF]">
          Last updated: December 31, 2026
        </div>
      </main>
    </div>
  );
}

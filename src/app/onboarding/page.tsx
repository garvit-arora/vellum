"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Code2, Layers, Loader2, Users } from "lucide-react";
import {
  BLUR_FADE_TRANSITION,
  BLUR_FADE_VARIANTS,
} from "@/components/motion-primitives";
import { cn } from "@/lib/utils";

const USE_CASES = [
  {
    id: "For my team",
    title: "For my team",
    desc: "Run structured technical loops with shared rubrics and reports.",
    icon: Users,
  },
  {
    id: "DSA & Coding",
    title: "Engineering roles",
    desc: "Generate novel coding & algorithmic prompts with edge tests.",
    icon: Code2,
  },
  {
    id: "System Design & AI",
    title: "System design & AI",
    desc: "Evaluate architecture decisions and real-world tradeoffs.",
    icon: Layers,
  },
];

export default function RecruiterOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [recruiterName, setRecruiterName] = useState("");
  const [useCase, setUseCase] = useState(USE_CASES[0].id);
  const [fairnessAccepted, setFairnessAccepted] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/recruiter/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Workspace",
          recruiterName: recruiterName.trim() || email.split("@")[0] || "Recruiter",
          recruiterRole: useCase,
          teamSize: "10–50",
          hiringFocus: useCase,
          fairnessAccepted,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Could not save onboarding.");
        return;
      }
      router.push("/dashboard");
    } catch {
      setError("Connection error saving onboarding.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#191919]">
      {/* Minimal top bar */}
      <header className="flex h-16 items-center justify-end px-8">
        <Link
          href="/dashboard"
          className="text-sm text-[#6B7280] hover:text-[#191919]"
        >
          Skip to dashboard
        </Link>
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-6 pb-20">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.section
              key="rec-0"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="w-full max-w-[360px] text-center"
            >
              <h1 className="font-display text-[38px] font-bold tracking-tight text-[#191919]">
                Sign up
              </h1>

              <div className="mt-7 space-y-3 text-left">
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    Your name
                  </label>
                  <input
                    value={recruiterName}
                    onChange={(e) => setRecruiterName(e.target.value)}
                    placeholder="Enter your name..."
                    className="mt-1 h-10 w-full rounded-md border border-[#D1D5DB] bg-[#FAFAFA] px-3 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#2383E2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2383E2]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    Work email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address..."
                    className="mt-1 h-10 w-full rounded-md border border-[#D1D5DB] bg-[#FAFAFA] px-3 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#2383E2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2383E2]/20"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!email.trim()}
                onClick={() => setStep(1)}
                className="mt-4 h-10 w-full rounded-md bg-[#2383E2] text-sm font-medium text-white transition-colors hover:bg-[#1D70C2] disabled:opacity-45"
              >
                Continue with email
              </button>

              <p className="mt-5 text-[11px] leading-relaxed text-[#9CA3AF]">
                By continuing, you acknowledge our{" "}
                <Link href="/policy" className="underline hover:text-[#4B5563]">
                  Fairness & Privacy Policy
                </Link>
                .
              </p>
            </motion.section>
          )}

          {step === 1 && (
            <motion.section
              key="rec-1"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="w-full max-w-[680px] text-center"
            >
              <h1 className="font-display text-[28px] font-bold tracking-tight text-[#191919]">
                How are you planning to use Vellum?
              </h1>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                We&apos;ll streamline your setup experience accordingly.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {USE_CASES.map((item) => {
                  const Icon = item.icon;
                  const active = useCase === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setUseCase(item.id)}
                      className={cn(
                        "relative flex flex-col items-center rounded-xl border bg-white px-5 py-7 text-center transition-all",
                        active
                          ? "border-[#2383E2] ring-2 ring-[#2383E2]/15"
                          : "border-[#E5E7EB] hover:border-[#CBD5E1]"
                      )}
                    >
                      <span
                        className={cn(
                          "absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full border",
                          active
                            ? "border-[#2383E2] bg-[#2383E2] text-white"
                            : "border-[#D1D5DB] bg-white"
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F7F6F3] text-[#191919]">
                        <Icon className="h-6 w-6" />
                      </span>
                      <h2 className="mt-5 text-[15px] font-semibold text-[#191919]">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <label className="mx-auto mt-6 inline-flex items-center gap-2 text-xs text-[#6B7280]">
                <input
                  type="checkbox"
                  checked={fairnessAccepted}
                  onChange={(e) => setFairnessAccepted(e.target.checked)}
                  className="h-4 w-4 accent-[#2383E2]"
                />
                <span>Use evidence-only scoring (no demographic attributes)</span>
              </label>

              {error && (
                <p className="mt-3 text-xs text-[#DC2626]">{error}</p>
              )}

              <div className="mt-7 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="h-10 rounded-md border border-[#E5E7EB] bg-white px-5 text-sm font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving || !fairnessAccepted}
                  onClick={handleFinish}
                  className="inline-flex h-10 min-w-[190px] items-center justify-center gap-2 rounded-md bg-[#2383E2] px-6 text-sm font-medium text-white transition-colors hover:bg-[#1D70C2] disabled:opacity-45"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Continue</span>
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

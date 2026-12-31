"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Loader2 } from "lucide-react";

const BG_VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260530_042513_df96a13b-6155-4f6e-8b93-c9dee66fba08.mp4";
const MAIN_TEXT =
  "Glad you stopped in. Novel problems, zero memorization. Now, who are we hiring?";

const PERSONAL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "ymail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "gmx.com",
]);

function isWorkEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  const parts = trimmed.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1].includes(".")) return false;
  return !PERSONAL_DOMAINS.has(parts[1]);
}

type Stage = "landing" | "login" | "password" | "onboard";

export default function LandingPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [stage, setStage] = useState<Stage>("landing");
  const [typedText, setTypedText] = useState("");
  const [typingDone, setTypingDone] = useState(false);
  const [ctaVisible, setCtaVisible] = useState(false);

  // Recruiter Work-Email Login & Onboarding
  const [workEmail, setWorkEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [accountExists, setAccountExists] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [companyNameInput, setCompanyNameInput] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [recruiterLinkedin, setRecruiterLinkedin] = useState("");
  const [hiringFocus, setHiringFocus] = useState("Engineering roles");
  const [fairnessAccepted, setFairnessAccepted] = useState(true);
  const [saving, setSaving] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);
  const [alreadyOnboarded, setAlreadyOnboarded] = useState(false);
  const draftLoadedRef = useRef(false);

  // Restore 1-time onboarding status OR resume mid-onboarding draft right where user left off
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const wantsLogin = sp.get("login") === "1";

    try {
      const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
      const savedEmail = window.localStorage.getItem("vellum_recruiter_email") || "";
      if (done && savedEmail) {
        setAlreadyOnboarded(true);
        setWorkEmail(savedEmail);
        if (wantsLogin) {
          router.replace("/dashboard");
          return;
        }
        draftLoadedRef.current = true;
        return;
      }

      const rawDraft = window.localStorage.getItem("vellum_recruiter_draft");
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as {
          stage?: Stage;
          workEmail?: string;
          firstName?: string;
          lastName?: string;
          companyNameInput?: string;
          companyWebsite?: string;
          recruiterLinkedin?: string;
          hiringFocus?: string;
          fairnessAccepted?: boolean;
        };
        if (draft.workEmail) setWorkEmail(draft.workEmail);
        if (draft.firstName) setFirstName(draft.firstName);
        if (draft.lastName) setLastName(draft.lastName);
        if (draft.companyNameInput) setCompanyNameInput(draft.companyNameInput);
        if (draft.companyWebsite) setCompanyWebsite(draft.companyWebsite);
        if (draft.recruiterLinkedin) setRecruiterLinkedin(draft.recruiterLinkedin);
        if (draft.hiringFocus) setHiringFocus(draft.hiringFocus);
        if (typeof draft.fairnessAccepted === "boolean") {
          setFairnessAccepted(draft.fairnessAccepted);
        }
        if (draft.stage === "onboard" || wantsLogin) {
          setStage(draft.stage === "onboard" ? "onboard" : "login");
        }
      } else if (wantsLogin) {
        setStage("login");
      }
    } catch {
      if (wantsLogin) setStage("login");
    } finally {
      draftLoadedRef.current = true;
    }
  }, [router]);

  // Continuously save onboarding progress so leaving in between always resumes at the exact step
  useEffect(() => {
    if (!draftLoadedRef.current || alreadyOnboarded || typeof window === "undefined") return;
    if (stage === "landing" && !workEmail && !firstName && !lastName) return;
    try {
      window.localStorage.setItem(
        "vellum_recruiter_draft",
        JSON.stringify({
          stage,
          workEmail,
          firstName,
          lastName,
          companyNameInput,
          companyWebsite,
          recruiterLinkedin,
          hiringFocus,
          fairnessAccepted,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    stage,
    workEmail,
    firstName,
    lastName,
    companyNameInput,
    companyWebsite,
    recruiterLinkedin,
    hiringFocus,
    fairnessAccepted,
    alreadyOnboarded,
  ]);

  const handleEnterApp = () => {
    if (alreadyOnboarded) {
      router.push("/dashboard");
      return;
    }
    if (workEmail && isWorkEmail(workEmail) && (firstName || lastName)) {
      setStage("onboard");
      return;
    }
    setStage("login");
  };

  // Mouse-scrub robot video on landing
  useEffect(() => {
    const video = videoRef.current;
    if (!video || stage !== "landing") return;

    const SENSITIVITY = 0.8;
    let targetTime = 0;
    let isSeeking = false;
    let prevX = -1;

    const onSeeked = () => {
      isSeeking = false;
      if (Math.abs(targetTime - video.currentTime) > 0.01) {
        isSeeking = true;
        video.currentTime = targetTime;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!video.duration) return;
      const x = e.clientX;
      if (prevX < 0) {
        prevX = x;
        return;
      }
      const delta = x - prevX;
      prevX = x;
      const offset = (delta / window.innerWidth) * SENSITIVITY * video.duration;
      targetTime = Math.min(Math.max(targetTime + offset, 0), video.duration);
      if (!isSeeking) {
        isSeeking = true;
        video.currentTime = targetTime;
      }
    };

    video.addEventListener("seeked", onSeeked);
    window.addEventListener("mousemove", onMouseMove);
    return () => {
      video.removeEventListener("seeked", onSeeked);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [stage]);

  // Typewriter reveal
  useEffect(() => {
    let charIndex = 0;
    let interval: ReturnType<typeof setInterval> | null = null;
    const startTimer = setTimeout(() => {
      interval = setInterval(() => {
        charIndex++;
        setTypedText(MAIN_TEXT.slice(0, charIndex));
        if (charIndex >= MAIN_TEXT.length) {
          if (interval) clearInterval(interval);
          setTypingDone(true);
        }
      }, 34);
    }, 450);

    const btnTimer = setTimeout(() => setCtaVisible(true), 350);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(btnTimer);
      if (interval) clearInterval(interval);
    };
  }, []);

  const handleWorkEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = workEmail.trim().toLowerCase();
    if (!cleaned.includes("@")) {
      setEmailError("Please enter a valid work email address.");
      return;
    }
    if (!isWorkEmail(cleaned)) {
      setEmailError(
        "Personal emails (Gmail, Yahoo, Outlook, etc.) are not accepted. Please use your work email."
      );
      return;
    }
    setEmailError(null);
    setPasswordError(null);
    setPassword("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth/recruiter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check", email: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      setAccountExists(Boolean(data.exists));
      setStage("password");
    } catch {
      setEmailError("Connection error checking email. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = workEmail.trim().toLowerCase();
    if (!password || (!accountExists && password.length < 6)) {
      setPasswordError(
        accountExists
          ? "Please enter your password."
          : "Password must be at least 6 characters."
      );
      return;
    }
    setAuthBusy(true);
    setPasswordError(null);
    try {
      const res = await fetch("/api/auth/recruiter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: accountExists ? "login" : "register",
          email: cleanedEmail,
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setPasswordError(data.error || "Authentication failed.");
        return;
      }

      if (data.onboarded) {
        try {
          window.localStorage.setItem("vellum_recruiter_onboarded", "1");
          window.localStorage.setItem("vellum_recruiter_email", cleanedEmail);
          if (data.name) window.localStorage.setItem("vellum_recruiter_name", data.name);
          if (data.company) {
            window.localStorage.setItem("vellum_recruiter_company", data.company);
          }
          if (data.companyWebsite) {
            window.localStorage.setItem("vellum_recruiter_website", data.companyWebsite);
          }
          if (data.linkedin) {
            window.localStorage.setItem("vellum_recruiter_linkedin", data.linkedin);
          }
          window.localStorage.removeItem("vellum_recruiter_draft");
        } catch {
          // Ignore storage errors
        }
        setAlreadyOnboarded(true);
        router.push("/dashboard");
        return;
      }

      setStage("onboard");
    } catch {
      setPasswordError("Connection error verifying password.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const realCompany = companyNameInput.trim();
    if (!fullName) {
      setOnboardError("Please enter your name.");
      return;
    }
    if (!realCompany) {
      setOnboardError("Please enter your company name.");
      return;
    }
    setSaving(true);
    setOnboardError(null);
    try {
      const normalizedWebsite = companyWebsite.trim()
        ? /^https?:\/\//i.test(companyWebsite.trim())
          ? companyWebsite.trim()
          : `https://${companyWebsite.trim()}`
        : "";
      const normalizedLinkedin = recruiterLinkedin.trim()
        ? `https://linkedin.com/in/${recruiterLinkedin.trim()}`
        : "";
      const res = await fetch("/api/recruiter/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: realCompany,
          recruiterName: fullName,
          recruiterEmail: workEmail.trim().toLowerCase(),
          recruiterRole: hiringFocus,
          teamSize: "10–50",
          hiringFocus,
          fairnessAccepted,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setOnboardError(d.error || "Could not save recruiter profile.");
        return;
      }
      try {
        const cleanEmail = workEmail.trim().toLowerCase();
        void fetch("/api/auth/recruiter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "mark_onboarded",
            email: cleanEmail,
            name: fullName,
            company: realCompany,
            companyWebsite: normalizedWebsite || undefined,
            linkedin: normalizedLinkedin || undefined,
          }),
        });
        window.localStorage.setItem("vellum_recruiter_onboarded", "1");
        window.localStorage.setItem("vellum_recruiter_email", cleanEmail);
        window.localStorage.setItem("vellum_recruiter_name", fullName);
        window.localStorage.setItem("vellum_recruiter_company", realCompany);
        if (normalizedWebsite) {
          window.localStorage.setItem("vellum_recruiter_website", normalizedWebsite);
        }
        if (normalizedLinkedin) {
          window.localStorage.setItem("vellum_recruiter_linkedin", normalizedLinkedin);
        }
        window.localStorage.removeItem("vellum_recruiter_draft");
      } catch {
        // Ignore storage errors
      }
      setAlreadyOnboarded(true);
      router.push("/dashboard");
    } catch {
      setOnboardError("Connection error saving profile.");
    } finally {
      setSaving(false);
    }
  };

  const isSplit = stage !== "landing";

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#F7F7F7] text-[#191919]">
      {/* Full-bleed Landing Video — pure GPU opacity/scale fade (zero layout jank!) */}
      <motion.div
        aria-hidden={isSplit}
        initial={false}
        animate={{
          opacity: isSplit ? 0 : 1,
          scale: isSplit ? 1.03 : 1,
        }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden will-change-transform"
      >
        <video
          ref={videoRef}
          muted
          playsInline
          preload="auto"
          src={BG_VIDEO_URL}
          className="h-full w-full object-cover"
          style={{ objectPosition: "70% center" }}
        />
      </motion.div>

      {/* Split-Screen Right Image Pane — pure GPU transform slide-in at 60fps */}
      <motion.div
        aria-hidden={!isSplit}
        initial={false}
        animate={{
          opacity: isSplit ? 1 : 0,
          x: isSplit ? 0 : 48,
        }}
        transition={{ duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
        className="fixed bottom-3 right-3 top-3 z-10 hidden overflow-hidden rounded-2xl will-change-transform md:block md:w-[calc(50%-18px)]"
        style={{ pointerEvents: isSplit ? "auto" : "none" }}
      >
        <img
          src="/robot-tv.jpg"
          alt="Retro CRT robot TV"
          className="h-full w-full object-cover object-center"
        />
      </motion.div>

      {/* Landing Hero Overlay */}
      <AnimatePresence>
        {stage === "landing" && (
          <motion.div
            key="landing-overlay"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, x: -28 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-screen flex-col justify-between will-change-transform"
          >
            <nav className="flex items-center justify-between px-6 py-5 sm:px-8">
              <span className="inline-flex items-center gap-2.5 font-display text-[22px] font-medium tracking-[-0.02em] text-black sm:text-[26px]">
                <img
                  src="/vellum.png"
                  alt="Vellum"
                  className="h-8 w-8 rounded-lg object-contain sm:h-9 sm:w-9"
                />
                <span>Vellum®</span>
              </span>
              <button
                type="button"
                onClick={handleEnterApp}
                className="text-[18px] text-black underline underline-offset-4 transition-opacity hover:opacity-60"
              >
                {alreadyOnboarded ? "Open Dashboard" : "Recruiter Login"}
              </button>
            </nav>

            <section className="flex flex-1 flex-col justify-end px-6 pb-14 sm:px-8 md:justify-center md:px-10 md:pb-0">
              <div className="w-full max-w-[560px]">
                <div
                  className="pointer-events-none mb-5 select-none leading-[1.3] text-black sm:mb-6"
                  style={{ fontSize: "clamp(18px, 4vw, 26px)" }}
                >
                  <span>Hey there, meet Vellum,</span>
                  <br />
                  <span>The recruiter platform for adaptive technical hiring</span>
                </div>

                <p
                  className="mb-7 min-h-[54px] font-normal leading-[1.35] text-black sm:mb-8"
                  style={{ fontSize: "clamp(18px, 4vw, 26px)" }}
                >
                  {typedText}
                  {!typingDone && (
                    <span className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-pulse bg-black align-middle" />
                  )}
                </p>

                <div
                  className={`transition-all duration-500 ${
                    ctaVisible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleEnterApp}
                    className="inline-flex items-center justify-center gap-2.5 rounded-full border border-black/15 bg-black px-8 py-4 text-[16px] font-medium text-white shadow-[0_12px_32px_rgba(0,0,0,0.2)] transition-all duration-200 hover:scale-[1.03] hover:bg-white hover:text-black sm:text-[17px]"
                  >
                    <span>{alreadyOnboarded ? "Open Dashboard" : "Get Started"}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Split-Screen Left Panel: Work-Email Login & Onboarding (matches uploaded screenshot!) */}
      <AnimatePresence>
        {isSplit && (
          <motion.div
            key="split-left"
            initial={{ opacity: 0, x: -48 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -48 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 flex min-h-screen w-full flex-col justify-between bg-[#F7F7F7] px-8 py-8 sm:px-14 md:w-1/2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <img
                  src="/vellum.png"
                  alt="Vellum"
                  className="h-7 w-7 rounded-md object-contain"
                />
                <button
                  type="button"
                  onClick={() => setStage("landing")}
                  className="font-mono text-xs text-[#6B7280] hover:text-[#191919]"
                >
                  ← Back
                </button>
              </div>
              <Link
                href="/policy"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#191919] hover:bg-[#F3F4F6]"
              >
                Fairness Policy
              </Link>
            </div>

            <div className="mx-auto w-full max-w-md py-12">
              <AnimatePresence mode="wait">
                {stage === "login" && (
                  <motion.form
                    key="form-login"
                    onSubmit={handleWorkEmailSubmit}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28 }}
                  >
                    <p className="font-mono text-xs text-[#9CA3AF]">
                      01 / Recruiter Access
                    </p>
                    <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#191919]">
                      Sign in
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">
                      Use your company work email to continue. Personal accounts
                      like Gmail are not accepted.
                    </p>

                    <div className="mt-10">
                      <label className="block text-xs font-medium text-[#191919]">
                        Work email
                      </label>
                      <input
                        autoFocus
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => {
                          setWorkEmail(e.target.value);
                          if (emailError) setEmailError(null);
                        }}
                        placeholder="you@company.com"
                        className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2.5 text-sm text-[#191919] placeholder-[#9CA3AF] transition-colors focus:border-[#191919] focus:outline-none"
                      />
                      {emailError && (
                        <p className="mt-2 text-xs text-[#DC2626]">{emailError}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#191919] px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#27272A] disabled:opacity-60"
                    >
                      {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <p className="mt-4 text-xs text-[#9CA3AF]">
                      Candidate reports will be sent automatically to this email.
                    </p>
                  </motion.form>
                )}

                {stage === "password" && (
                  <motion.form
                    key="form-password"
                    onSubmit={handlePasswordSubmit}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28 }}
                  >
                    <p className="font-mono text-xs text-[#9CA3AF]">
                      {accountExists ? "02 / Welcome Back" : "02 / Create Account"}
                    </p>
                    <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#191919]">
                      {accountExists ? "Enter password" : "Set a password"}
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">
                      {accountExists
                        ? `Sign in to ${workEmail.trim().toLowerCase()}`
                        : `Create a password for ${workEmail.trim().toLowerCase()} (min 6 characters).`}
                    </p>

                    <div className="mt-10">
                      <label className="block text-xs font-medium text-[#191919]">
                        Password
                      </label>
                      <input
                        autoFocus
                        type="password"
                        required
                        minLength={accountExists ? 1 : 6}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        placeholder={accountExists ? "Enter your password" : "At least 6 characters"}
                        className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2.5 text-sm text-[#191919] placeholder-[#9CA3AF] transition-colors focus:border-[#191919] focus:outline-none"
                      />
                      {passwordError && (
                        <p className="mt-2 text-xs text-[#DC2626]">{passwordError}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#191919] px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#27272A] disabled:opacity-60"
                    >
                      {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{accountExists ? "Sign in" : "Create account"}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStage("login");
                        setPassword("");
                        setPasswordError(null);
                      }}
                      className="mt-4 text-xs text-[#6B7280] underline underline-offset-4 hover:text-[#191919]"
                    >
                      Use a different work email
                    </button>
                  </motion.form>
                )}

                {stage === "onboard" && (
                  <motion.form
                    key="form-onboard"
                    onSubmit={handleOnboardSubmit}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28 }}
                  >
                    <p className="font-mono text-xs text-[#9CA3AF]">
                      02 / Setup · {workEmail}
                    </p>
                    <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#191919]">
                      Almost ready
                    </h1>
                    <p className="mt-2 text-sm text-[#6B7280]">
                      Add your details so we can personalize your console and
                      deliver reports.
                    </p>

                    <div className="mt-9 grid grid-cols-1 gap-6 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#191919]">
                          First name
                        </label>
                        <input
                          required
                          autoFocus
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="e.g. Anna"
                          className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#191919] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#191919]">
                          Last name
                        </label>
                        <input
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="e.g. Bradford"
                          className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#191919] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#191919]">
                          Company name *
                        </label>
                        <input
                          required
                          value={companyNameInput}
                          onChange={(e) => setCompanyNameInput(e.target.value)}
                          placeholder="e.g. Acme Labs"
                          className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#191919] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#191919]">
                          Company website
                        </label>
                        <input
                          value={companyWebsite}
                          onChange={(e) => setCompanyWebsite(e.target.value)}
                          placeholder="e.g. acme.com"
                          className="mt-2 w-full border-0 border-b border-[#D1D5DB] bg-transparent pb-2 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#191919] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="mt-6">
                      <label className="block text-xs font-medium text-[#191919]">
                        LinkedIn
                      </label>
                      <div className="mt-2 flex items-center border-b border-[#D1D5DB] pb-2 focus-within:border-[#191919]">
                        <span className="shrink-0 select-none text-xs text-[#9CA3AF]">
                          linkedin.com/in/
                        </span>
                        <input
                          value={recruiterLinkedin}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            const match = raw.match(/linkedin\.com\/in\/([^/?#]+)/i);
                            const cleaned = match
                              ? match[1]
                              : raw
                                  .replace(/^https?:\/\/(www\.)?/i, "")
                                  .replace(/^linkedin\.com\/in\//i, "")
                                  .replace(/^\/+/, "");
                            setRecruiterLinkedin(cleaned);
                          }}
                          placeholder="your-profile"
                          className="min-w-0 flex-1 bg-transparent pl-1 text-sm text-[#191919] placeholder-[#9CA3AF] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="mt-7">
                      <label className="block text-xs font-medium text-[#191919]">
                        Primary hiring track
                      </label>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {[
                          "Engineering roles",
                          "System design & AI",
                          "For my team",
                        ].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setHiringFocus(opt)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                              hiringFocus === opt
                                ? "border-[#191919] bg-[#191919] text-white"
                                : "border-[#D1D5DB] bg-white text-[#374151] hover:border-[#191919]"
                            }`}
                          >
                            {hiringFocus === opt && <Check className="h-3 w-3" />}
                            <span>{opt}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="mt-6 flex items-center gap-2.5 text-xs text-[#4B5563]">
                      <input
                        type="checkbox"
                        checked={fairnessAccepted}
                        onChange={(e) => setFairnessAccepted(e.target.checked)}
                        className="h-4 w-4 accent-[#191919]"
                      />
                      <span>Evidence-only rubric (zero demographic scoring)</span>
                    </label>

                    {onboardError && (
                      <p className="mt-3 text-xs text-[#DC2626]">{onboardError}</p>
                    )}

                    <div className="mt-8 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStage("login")}
                        className="rounded-lg border border-[#D1D5DB] bg-white px-5 py-3 text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6]"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={saving || !fairnessAccepted}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#191919] px-6 py-3 text-sm font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
                      >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>Enter Console</span>
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            <p className="text-xs text-[#9CA3AF]">
              Recruiter workspace · Verified technical interviews
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

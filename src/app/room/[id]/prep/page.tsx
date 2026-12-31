"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Camera,
  Check,
  FileUp,
  Loader2,
  Mic,
  Monitor,
} from "lucide-react";
import {
  BLUR_FADE_TRANSITION,
  BLUR_FADE_VARIANTS,
} from "@/components/motion-primitives";
import SignalOrb, { type SignalOrbState } from "@/components/SignalOrb";
import { InterviewExpiredView } from "@/components/interview-expired-view";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { getRoleBlueprint, getRoundTransitionVideo } from "@/lib/role-difficulty";
import { cn } from "@/lib/utils";

export default function CandidateOnboardingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [step, setStep] = useState(0);

  // Step 1: Details (locked readOnly when prefilled from invite link)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [nameLocked, setNameLocked] = useState(false);
  const [emailLocked, setEmailLocked] = useState(false);
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [about, setAbout] = useState("");

  // Step 2: Resume (send real binary PDF via FormData for server-side unpdf extraction)
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [resumeSaved, setResumeSaved] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftKeyRef = useRef(`vellum_cand_draft_${id}`);
  const hydratedRef = useRef(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Step 3: Required camera, mic & screen share
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [camReady, setCamReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  // Step 4: SignalOrb live preview + concurrent background preparation
  const [previewState, setPreviewState] = useState<SignalOrbState>("thinking");
  const [prepReady, setPrepReady] = useState(false);
  const [linkExpired, setLinkExpired] = useState(false);
  const prefetchedRef = useRef(false);

  useEffect(() => {
    // Prefill candidate email & name from unique invite token or query params
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const qEmail = sp.get("email");
    const qName = sp.get("name");
    const token = sp.get("token");
    const dKey = `vellum_cand_draft_${token || id}`;
    draftKeyRef.current = dKey;

    try {
      if (token) {
        if (window.localStorage.getItem(`vellum_done_token_${token}`) === "1") {
          setLinkExpired(true);
          return;
        }
        window.sessionStorage.setItem(`vellum_token_${id}`, token);
      } else if (window.localStorage.getItem(`vellum_done_${id}`) === "1") {
        setLinkExpired(true);
        return;
      }

      // Restore saved onboarding draft (fields, resume file/text, and exact step)
      const rawDraft = window.localStorage.getItem(dKey);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as {
          step?: number;
          name?: string;
          email?: string;
          linkedin?: string;
          github?: string;
          about?: string;
          resumeFileName?: string;
          resumeText?: string;
          resumeSaved?: boolean;
          resumeFileDataUrl?: string;
          resumeFileType?: string;
        };
        if (draft.name && !qName) setName(draft.name);
        if (draft.email && !qEmail) setEmail(draft.email);
        if (draft.linkedin) setLinkedin(draft.linkedin);
        if (draft.github) setGithub(draft.github);
        if (draft.about) setAbout(draft.about);
        if (draft.resumeFileName) setResumeFileName(draft.resumeFileName);
        if (draft.resumeText) setResumeText(draft.resumeText);
        if (draft.resumeSaved) setResumeSaved(true);
        if (draft.resumeFileDataUrl && draft.resumeFileName) {
          void fetch(draft.resumeFileDataUrl)
            .then((r) => r.blob())
            .then((blob) => {
              const restoredFile = new File([blob], draft.resumeFileName!, {
                type: draft.resumeFileType || blob.type || "application/pdf",
              });
              setResumeFile(restoredFile);
            })
            .catch(() => {});
        }
        if (typeof draft.step === "number" && draft.step > 0) {
          // Cap at step 2 because browsers require fresh permission gestures for cam/mic/screen
          setStep(Math.min(draft.step, 2));
        }
        if (
          draft.linkedin ||
          draft.github ||
          draft.about ||
          draft.resumeFileName ||
          draft.resumeText ||
          (draft.step ?? 0) > 0
        ) {
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      hydratedRef.current = true;
    }

    if (qEmail) {
      setEmail(qEmail);
      setEmailLocked(true);
    }
    if (qName) {
      setName(qName);
      setNameLocked(true);
    }

    if (token) {
      void fetch(`/api/invites/verify?token=${encodeURIComponent(token)}`)
        .then(async (r) => {
          const data = await r.json().catch(() => null);
          if (r.status === 410 || data?.expired === true) {
            setLinkExpired(true);
            return;
          }
          if (data?.ok && data.invite) {
            if (data.invite.candidateEmail) {
              setEmail(data.invite.candidateEmail);
              setEmailLocked(true);
            }
            if (data.invite.candidateName) {
              setName(data.invite.candidateName);
              setNameLocked(true);
            }
          }
        })
        .catch(() => {});
    }
  }, [id]);

  useEffect(() => {
    if (step === 2 && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [step]);

  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Persist draft continuously so accidental tab closes resume right where they left off
  useEffect(() => {
    if (!hydratedRef.current || linkExpired) return;
    try {
      const existingRaw = window.localStorage.getItem(draftKeyRef.current);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      const next = {
        ...existing,
        step: Math.min(step, 2),
        name,
        email,
        linkedin,
        github,
        about,
        resumeFileName,
        resumeText,
        resumeSaved,
        updatedAt: Date.now(),
      };
      window.localStorage.setItem(draftKeyRef.current, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, [step, name, email, linkedin, github, about, resumeFileName, resumeText, resumeSaved, linkExpired]);

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    setResumeFile(file);
    setResumeFileName(file.name);
    setResumeSaved(false);
    setParseError(null);
    // Also persist small resume binaries (<= 2.5 MB) locally so closing tab keeps the uploaded file
    if (file.size <= 2_500_000) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") return;
        try {
          const existingRaw = window.localStorage.getItem(draftKeyRef.current);
          const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
          window.localStorage.setItem(
            draftKeyRef.current,
            JSON.stringify({
              ...existing,
              resumeFileName: file.name,
              resumeFileType: file.type,
              resumeFileDataUrl: reader.result,
            })
          );
        } catch {
          // Ignore storage quota errors cleanly
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleParseResume = async () => {
    setParsing(true);
    setParseError(null);
    try {
      const form = new FormData();
      form.append("kitId", id);
      form.append("name", name.trim());
      form.append("email", email.trim());
      if (linkedin.trim()) form.append("linkedin", linkedin.trim());
      if (github.trim()) form.append("github", github.trim());
      if (about.trim()) form.append("about", about.trim());
      if (resumeText.trim()) form.append("resumeText", resumeText.trim());
      if (resumeFile) form.append("file", resumeFile, resumeFile.name);

      const res = await fetch("/api/resume/parse", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setParseError(data.error || "Could not process resume.");
        return;
      }
      try {
        if (data?.profile?.candidateId) {
          window.sessionStorage.setItem(
            `vellum_cand_id_${id}`,
            String(data.profile.candidateId)
          );
        }
        if (email.trim()) {
          window.sessionStorage.setItem(
            `vellum_cand_email_${id}`,
            email.trim().toLowerCase()
          );
        }
      } catch {
        // Ignore storage errors
      }
      setResumeSaved(true);
      setStep(2);
    } catch {
      setParseError("Connection error processing resume.");
    } finally {
      setParsing(false);
    }
  };

  const enableCamAndMic = async () => {
    setDeviceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamReady(stream.getVideoTracks().length > 0);
      setMicReady(stream.getAudioTracks().length > 0);
    } catch {
      setDeviceError("Camera and microphone are required.");
    }
  };

  const enableScreenShare = async () => {
    setDeviceError(null);
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "monitor",
        } as MediaTrackConstraints,
        audio: false,
      });
      const track = ds.getVideoTracks()[0];
      const settings = track?.getSettings?.() as MediaTrackSettings & {
        displaySurface?: string;
      };
      // Strictly require ENTIRE SCREEN (not a single tab or window!)
      if (settings?.displaySurface && settings.displaySurface !== "monitor") {
        ds.getTracks().forEach((t) => t.stop());
        setScreenReady(false);
        setDeviceError(
          "Only Entire Screen sharing is accepted. Please choose 'Entire Screen' instead of a tab or window."
        );
        return;
      }
      screenStreamRef.current = ds;
      setScreenReady(true);
      track?.addEventListener("ended", () => {
        setScreenReady(false);
      });
    } catch {
      setDeviceError("Entire Screen sharing is required.");
    }
  };

  const openOrbPreviewAndPrewarm = () => {
    setStep(3);
    if (prefetchedRef.current) return;
    prefetchedRef.current = true;
    // Concurrently pre-generate personalized Round 1 opening in background (non-blocking)
    void fetch("/api/interview/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kitId: id,
        round: 1,
        isOpening: true,
        history: [],
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.reply && typeof data.reply === "string") {
          try {
            window.sessionStorage.setItem(
              `vellum_prefetched_open_${id}`,
              data.reply
            );
          } catch {
            // Ignore storage errors
          }
          setPrepReady(true);
        }
      })
      .catch(() => {
        // Room still generates dynamically if prefetch fails
      });
  };

  const startInterview = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Room still enforces fullscreen warnings
    }
    let token = "";
    try {
      window.localStorage.removeItem(draftKeyRef.current);
      const sp = new URLSearchParams(window.location.search);
      token =
        sp.get("token") ||
        window.sessionStorage.getItem(`vellum_token_${id}`) ||
        "";
    } catch {
      token = "";
    }
    router.push(
      token ? `/room/${id}?token=${encodeURIComponent(token)}` : `/room/${id}`
    );
  };

  const allReady = camReady && micReady && screenReady;

  if (linkExpired) {
    return (
      <InterviewExpiredView
        heading="This interview is already done."
        subtext="Your session has been submitted and this link has permanently expired."
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#191919]">
      {/* Minimal top bar */}
      <header className="flex h-16 items-center justify-end px-8">
        <span className="font-mono text-xs text-[#9CA3AF]">
          Step {step + 1} of 4
        </span>
      </header>

      {/* Silently preload ONLY this role's exact round transition videos while candidate fills onboarding */}
      <div className="pointer-events-none fixed -left-[9999px] h-px w-px overflow-hidden opacity-0" aria-hidden="true">
        {Array.from(
          new Set(
            getRoleBlueprint(
              EXPANDED_ROLE_KITS.find((k) => k.id === id)?.role ?? "Software Engineer",
              EXPANDED_ROLE_KITS.find((k) => k.id === id)?.category
            )
              .rounds.slice(1)
              .map((r) => getRoundTransitionVideo(r.round, r.title))
          )
        ).map((src) => (
          <video key={src} src={src} preload="auto" muted playsInline />
        ))}
      </div>

      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-6 pb-20">
        {draftRestored && (
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-1.5 text-xs text-[#4B5563]">
            <Check className="h-3.5 w-3.5 text-[#059669]" />
            <span>Progress saved. Continuing from where you left off.</span>
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {/* Step 1: About You (Notion clean centered form) */}
          {step === 0 && (
            <motion.section
              key="c-0"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="w-full max-w-[400px]"
            >
              <div className="text-center">
                <h1 className="font-display text-[36px] font-bold tracking-tight text-[#191919]">
                  Welcome
                </h1>
                <p className="mt-1.5 text-sm text-[#6B7280]">
                  Tell us a bit about yourself before we start.
                </p>
              </div>

              <div className="mt-7 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    Full name
                  </label>
                  <input
                    value={name}
                    readOnly={nameLocked}
                    onChange={(e) => {
                      if (!nameLocked) setName(e.target.value);
                    }}
                    placeholder="Enter your full name..."
                    className={cn(
                      "mt-1 h-10 w-full rounded-md border border-[#D1D5DB] px-3 text-sm text-[#191919] placeholder-[#9CA3AF]",
                      nameLocked
                        ? "cursor-not-allowed bg-[#F3F4F6] text-[#4B5563]"
                        : "bg-[#FAFAFA] focus:border-[#2383E2] focus:bg-white"
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    readOnly={emailLocked}
                    onChange={(e) => {
                      if (!emailLocked) setEmail(e.target.value);
                    }}
                    placeholder="Enter your email address..."
                    className={cn(
                      "mt-1 h-10 w-full rounded-md border border-[#D1D5DB] px-3 text-sm text-[#191919] placeholder-[#9CA3AF]",
                      emailLocked
                        ? "cursor-not-allowed bg-[#F3F4F6] text-[#4B5563]"
                        : "bg-[#FAFAFA] focus:border-[#2383E2] focus:bg-white"
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    LinkedIn
                  </label>
                  <div className="mt-1 flex h-10 w-full overflow-hidden rounded-md border border-[#D1D5DB] bg-[#FAFAFA] focus-within:border-[#2383E2] focus-within:bg-white">
                    <span className="flex shrink-0 select-none items-center border-r border-[#E5E7EB] bg-[#F3F4F6] px-2.5 text-xs text-[#6B7280]">
                      linkedin.com/in/
                    </span>
                    <input
                      value={linkedin}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const match = raw.match(/linkedin\.com\/in\/([^/?#]+)/i);
                        const cleaned = match
                          ? match[1]
                          : raw
                              .replace(/^https?:\/\/(www\.)?/i, "")
                              .replace(/^linkedin\.com\/in\//i, "")
                              .replace(/^\/+/, "");
                        setLinkedin(cleaned);
                      }}
                      placeholder="your-profile"
                      className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[#191919] placeholder-[#9CA3AF]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    GitHub
                  </label>
                  <div className="mt-1 flex h-10 w-full overflow-hidden rounded-md border border-[#D1D5DB] bg-[#FAFAFA] focus-within:border-[#2383E2] focus-within:bg-white">
                    <span className="flex shrink-0 select-none items-center border-r border-[#E5E7EB] bg-[#F3F4F6] px-2.5 text-xs text-[#6B7280]">
                      github.com/
                    </span>
                    <input
                      value={github}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const match = raw.match(/github\.com\/([^/?#]+)/i);
                        const cleaned = match
                          ? match[1]
                          : raw
                              .replace(/^https?:\/\/(www\.)?/i, "")
                              .replace(/^github\.com\//i, "")
                              .replace(/^\/+/, "");
                        setGithub(cleaned);
                      }}
                      placeholder="your-username"
                      className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[#191919] placeholder-[#9CA3AF]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B7280]">
                    About you
                  </label>
                  <textarea
                    rows={3}
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    placeholder="What have you built recently?"
                    className="mt-1 w-full rounded-md border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#2383E2] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!name.trim() || !email.trim()}
                onClick={() => setStep(1)}
                className="mt-5 h-10 w-full rounded-md bg-[#2383E2] text-sm font-medium text-white transition-colors hover:bg-[#1D70C2] disabled:opacity-45"
              >
                Continue
              </button>
            </motion.section>
          )}

          {/* Step 2: Resume Upload */}
          {step === 1 && (
            <motion.section
              key="c-1"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="w-full max-w-[460px]"
            >
              <div className="text-center">
                <h1 className="font-display text-[32px] font-bold tracking-tight text-[#191919]">
                  Add your resume
                </h1>
                <p className="mt-1.5 text-sm text-[#6B7280]">
                  Questions will be tailored directly to your experience.
                </p>
              </div>

              <label className="mt-7 flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-6 py-8 text-center transition-colors hover:border-[#2383E2]">
                <FileUp className="h-6 w-6 text-[#6B7280]" />
                <p
                  title={resumeFileName || undefined}
                  className="mt-2 w-full max-w-full truncate whitespace-nowrap text-sm font-medium text-[#191919]"
                >
                  {resumeFileName || "Upload PDF, TXT, or MD resume"}
                </p>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">
                  Or paste key details below
                </p>
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.doc,.docx"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                />
              </label>

              <textarea
                rows={4}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your skills, projects, and highlights..."
                className="mt-3 w-full rounded-md border border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#191919] placeholder-[#9CA3AF] focus:border-[#2383E2] focus:bg-white focus:outline-none"
              />

              {parseError && (
                <p className="mt-2 text-xs text-[#DC2626]">{parseError}</p>
              )}

              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="h-10 rounded-md border border-[#E5E7EB] bg-white px-5 text-sm font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={parsing}
                  onClick={handleParseResume}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-[#2383E2] text-sm font-medium text-white transition-colors hover:bg-[#1D70C2] disabled:opacity-45"
                >
                  {parsing && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Continue</span>
                </button>
              </div>
            </motion.section>
          )}

          {/* Step 3: Mandatory Camera, Mic & Screen Share */}
          {step === 2 && (
            <motion.section
              key="c-2"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="w-full max-w-[600px]"
            >
              <div className="text-center">
                <h1 className="font-display text-[30px] font-bold tracking-tight text-[#191919]">
                  Device setup
                </h1>
                <p className="mt-1.5 text-sm text-[#6B7280]">
                  Camera, microphone, and screen sharing are required to join.
                </p>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F7F6F3]">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    "aspect-video w-full object-cover",
                    camReady ? "block" : "hidden"
                  )}
                />
                {!camReady && (
                  <div className="flex aspect-video items-center justify-center text-sm text-[#9CA3AF]">
                    Camera preview
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={enableCamAndMic}
                  className={cn(
                    "flex h-12 items-center justify-between rounded-lg border px-4 text-sm font-medium transition-colors",
                    camReady && micReady
                      ? "border-[#10B981] bg-[#ECFDF5] text-[#047857]"
                      : "border-[#E5E7EB] bg-white text-[#191919] hover:border-[#2383E2]"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Camera className="h-4 w-4" />
                    <Mic className="h-4 w-4" />
                    <span>Camera & Mic</span>
                  </span>
                  {camReady && micReady && <Check className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={enableScreenShare}
                  className={cn(
                    "flex h-12 items-center justify-between rounded-lg border px-4 text-sm font-medium transition-colors",
                    screenReady
                      ? "border-[#10B981] bg-[#ECFDF5] text-[#047857]"
                      : "border-[#E5E7EB] bg-white text-[#191919] hover:border-[#2383E2]"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Monitor className="h-4 w-4" />
                    <span>Share Screen</span>
                  </span>
                  {screenReady && <Check className="h-4 w-4" />}
                </button>
              </div>

              {deviceError && (
                <p className="mt-3 text-center text-xs text-[#DC2626]">
                  {deviceError}
                </p>
              )}

              <p className="mt-4 text-center text-xs text-[#9CA3AF]">
                The session opens in fullscreen. Leaving fullscreen, switching
                tabs, or extra displays trigger warnings (max 10).
              </p>

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="h-10 rounded-md border border-[#E5E7EB] bg-white px-5 text-sm font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!allReady}
                  onClick={openOrbPreviewAndPrewarm}
                  className="h-10 flex-1 rounded-md bg-[#2383E2] text-sm font-medium text-white transition-colors hover:bg-[#1D70C2] disabled:opacity-45"
                >
                  Start Interview
                </button>
              </div>
            </motion.section>
          )}

          {/* Step 4: Interactive SignalOrb Preview (runs personalized interview prep concurrently!) */}
          {step === 3 && (
            <motion.section
              key="c-3"
              initial={BLUR_FADE_VARIANTS.initial}
              animate={BLUR_FADE_VARIANTS.animate}
              exit={BLUR_FADE_VARIANTS.exit}
              transition={BLUR_FADE_TRANSITION}
              className="flex w-full max-w-[480px] flex-col items-center text-center"
            >
              <SignalOrb
                state={previewState}
                size={204}
                color="#2852f5"
                highlight="#7ec9ff"
              />

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {(["idle", "listening", "thinking", "speaking"] as SignalOrbState[]).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPreviewState(mode)}
                      className={cn(
                        "rounded-full border px-4 py-1.5 text-xs font-medium capitalize transition-colors",
                        previewState === mode
                          ? "border-[#191919] bg-[#191919] text-white"
                          : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#191919]"
                      )}
                    >
                      {mode}
                    </button>
                  )
                )}
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs text-[#6B7280]">
                {prepReady ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#059669]" />
                    <span>Questions ready</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2383E2]" />
                    <span>Preparing your tailored questions…</span>
                  </>
                )}
              </div>

              <div className="mt-7 flex w-full items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="h-10 rounded-md border border-[#E5E7EB] bg-white px-5 text-sm font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => void startInterview()}
                  className="h-10 flex-1 rounded-md bg-[#2383E2] text-sm font-medium text-white transition-colors hover:bg-[#1D70C2]"
                >
                  Enter Interview →
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Loader2,
  Mic,
  MicOff,
  PenTool,
  Play,
  Settings,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import BlurText from "@/components/BlurText";
import ShinyText from "@/components/ShinyText";
import { ExcalidrawPane, type BoardSummary } from "@/components/excalidraw-pane";
import { McqDrawer, type McqItem } from "@/components/mcq-drawer";
import {
  RoleWorkbenchDrawer,
  WORKBENCH_LIST,
} from "@/components/role-workbenches";
import type { WorkbenchKind } from "@/app/api/workbenches/generate/route";
import { InterviewExpiredView } from "@/components/interview-expired-view";
import SignalOrb, { type SignalOrbState } from "@/components/SignalOrb";
import {
  PageTransition,
  PageTransitionShared,
} from "@/components/animate-ui/components/page-transition";
import {
  BLUR_FADE_TRANSITION,
  BLUR_FADE_VARIANTS,
} from "@/components/motion-primitives";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { getRoleBlueprint, getRoundTransitionVideo } from "@/lib/role-difficulty";
import {
  DualVoiceMonitor,
  VisionProctorMonitor,
  detectVirtualDevices,
  type ProctoringWarningType,
} from "@/lib/proctoring-engine";
import { detectEndInterviewIntent } from "@/lib/interview-guardrails";
import {
  PHASE1_SHELL_KITS,
  type AgentStatus,
  type TranscriptTurn,
} from "@/lib/types";
import type { SandboxRunReport, StoredKit } from "@/lib/store";
import { cn } from "@/lib/utils";

const MAX_WARNINGS = 10;

const LANGUAGES = [
  { id: "javascript", label: "JavaScript", starter: "function solve(nums, k) {\n  const out = [];\n  for (let i = 0; i <= nums.length - k; i++) {\n    out.push(Math.max(...nums.slice(i, i + k)));\n  }\n  return out;\n}\n" },
  { id: "typescript", label: "TypeScript", starter: "function solve(nums: number[], k: number): number[] {\n  return [];\n}\n" },
  { id: "python", label: "Python", starter: "def solve(nums, k):\n    pass\n" },
  { id: "java", label: "Java", starter: "class Solution {\n    public int[] solve(int[] nums, int k) {\n        return new int[0];\n    }\n}\n" },
  { id: "cpp", label: "C++", starter: "#include <vector>\nusing namespace std;\nvector<int> solve(vector<int>& nums, int k) {\n    return {};\n}\n" },
  { id: "go", label: "Go", starter: "package main\nfunc solve(nums []int, k int) []int {\n    return nil\n}\n" },
] as const;

let globalActiveAudio: HTMLAudioElement | null = null;
let globalOpeningKitId: string | null = null;
let globalOpeningAt = 0;

function stopGlobalAudio() {
  if (globalActiveAudio) {
    globalActiveAudio.pause();
    globalActiveAudio.src = "";
    globalActiveAudio = null;
  }
}

const MonacoEditor = dynamic(
  () => import("@monaco-editor/react").then((mod) => mod.default),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-white font-mono text-xs text-[#9CA3AF]">
        Loading editor...
      </div>
    ),
  }
);

type ActiveDrawer = "none" | "code" | "whiteboard" | "settings" | "mcq" | "workbench";

function formatElapsed(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const m = Math.floor(safe / 60)
    .toString()
    .padStart(2, "0");
  const s = (safe % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
        checked
          ? "border-[#2383E2] bg-[#2383E2]"
          : "border-[#D1D5DB] bg-[#E5E7EB]"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}

export default function LiveRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const vadStreamRef = useRef<MediaStream | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const isAiBusyRef = useRef(false);
  const speakWatchdogRef = useRef<number | null>(null);
  const speakSeqRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const isRecordingRef = useRef(false);
  const mountedRef = useRef(true);
  const endedRef = useRef(false);
  const remainingRef = useRef<number>(480);
  const roundIdxRef = useRef(0);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const warningCooldownRef = useRef<Record<string, number>>({});
  const dualVoiceRef = useRef<DualVoiceMonitor | null>(null);
  const visionProctorRef = useRef<VisionProctorMonitor | null>(null);
  const visionActiveRef = useRef(false);
  const lastInputTimeRef = useRef(0);
  const lastInputLenRef = useRef(0);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const codeRef = useRef<string>("");
  const boardSummaryRef = useRef<string | undefined>(undefined);
  const boardSummaryObjRef = useRef<BoardSummary | null>(null);
  const warningsRef = useRef<number>(0);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const askedTitlesRef = useRef<string[]>([]);
  const askedCfIdsRef = useRef<string[]>([]);
  const bargeInEnabledRef = useRef(true);
  const strictProctorRef = useRef(true);
  const prevUpperLumRef = useRef<number | null>(null);

  const [kit, setKit] = useState<StoredKit | null>(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [interviewEnded, setInterviewEnded] = useState(false);
  const [endedByWarnings, setEndedByWarnings] = useState(false);
  const [finalRemaining, setFinalRemaining] = useState<number | null>(null);

  const [roundIdx, setRoundIdx] = useState(0);
  const [transitionRound, setTransitionRound] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    480
  );

  const [micOn, setMicOn] = useState(true);
  const [voiceOutputOn, setVoiceOutputOn] = useState(true);
  const [bargeInEnabled, setBargeInEnabled] = useState(true);
  const [autoOpenTools, setAutoOpenTools] = useState(true);
  const [strictProctor, setStrictProctor] = useState(true);
  const [ttsPace, setTtsPace] = useState(1.06);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const [camOn, setCamOn] = useState(false);
  const [status, setStatus] = useState<AgentStatus>("Thinking");
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");
  const [mcqItems, setMcqItems] = useState<McqItem[]>([]);
  const [mcqLoading, setMcqLoading] = useState(false);
  const [wbMenuOpen, setWbMenuOpen] = useState(false);
  const [wbKind, setWbKind] = useState<WorkbenchKind>("sql");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [wbData, setWbData] = useState<any>(null);
  const [wbLoading, setWbLoading] = useState(false);
  const [fsCountdown, setFsCountdown] = useState<number | null>(null);
  const fsCountdownActiveRef = useRef(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [turnError, setTurnError] = useState<string | null>(null);

  const [warnings, setWarnings] = useState(0);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [showEndConfirm, setShowEndConfirm] = useState(false);

  const [boardSummary, setBoardSummary] = useState<BoardSummary | null>(null);
  const [analyzingBoard, setAnalyzingBoard] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);

  const [language, setLanguage] = useState<string>("javascript");
  const [code, setCode] = useState<string>(LANGUAGES[0].starter);
  const [sandboxReport, setSandboxReport] = useState<SandboxRunReport | null>(null);
  const [sandboxReview, setSandboxReview] = useState<string>("");
  const [sandboxComplexity, setSandboxComplexity] = useState<string>("");
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [runningCode, setRunningCode] = useState(false);
  const [evaluatingEnd, setEvaluatingEnd] = useState(false);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [customProblem, setCustomProblem] = useState<{
    badge: string;
    difficulty: string;
    title: string;
    prompt: string;
    constraints: string[];
    examples: Array<{ input: string; output: string; explanation?: string }>;
    sourceTag?: string;
    cfIdsUsed?: string[];
    starterCode?: string;
  } | null>(null);

  const fallbackKit =
    EXPANDED_ROLE_KITS.find((k) => k.id === id) ??
    PHASE1_SHELL_KITS.find((k) => k.id === id) ??
    PHASE1_SHELL_KITS[0];
  const displayKit = kit ?? fallbackKit;
  const blueprint = useMemo(
    () => getRoleBlueprint(kit?.role ?? "Software Engineer", kit?.category),
    [kit?.role, kit?.category]
  );
  const roleRounds = blueprint.rounds;
  const activeRound = roleRounds[roundIdx] ?? roleRounds[0];
  const visibleRoundTools = useMemo(() => {
    const title = activeRound?.title ?? "";
    if (roundIdx === 0 || /intro|story|warm[- ]?up/i.test(title)) {
      return [] as string[];
    }
    const allowed = blueprint.allowedTools as string[];
    const pick: string[] = [];
    if (/sql|funnel/i.test(title)) pick.push("sql");
    if (/prompt|eval/i.test(title)) pick.push("prompt");
    if (/incident|triage|on-call/i.test(title)) pick.push("incident");
    if (/pr\s*(diff|security|audit)/i.test(title)) pick.push("pr_diff");
    if (/api\s*(&|and)?\s*contract|webhook/i.test(title)) pick.push("api");
    if (/case\s*canvas|product\s*case|strategy/i.test(title)) pick.push("case");
    if (/architecture|system\s*design|board|flow|threat/i.test(title)) pick.push("whiteboard");
    if (/code|coding|dsa|python|modeling|implementation|ui\s+/i.test(title)) pick.push("code");
    if (pick.length === 0) return allowed;
    const filtered = pick.filter((t) => allowed.includes(t));
    return filtered.length > 0 ? filtered : allowed;
  }, [activeRound?.title, blueprint.allowedTools, roundIdx]);

  // Re-attach webcam stream whenever switching between main stage and PiP code mode
  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [activeDrawer, camOn]);

  // Keep refs synced to avoid stale closures on end/warnings
  useEffect(() => {
    remainingRef.current = remainingSeconds;
  }, [remainingSeconds]);
  useEffect(() => {
    roundIdxRef.current = roundIdx;
  }, [roundIdx]);
  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);
  useEffect(() => {
    codeRef.current = code;
  }, [code]);
  useEffect(() => {
    boardSummaryRef.current = boardSummary?.summaryText;
    boardSummaryObjRef.current = boardSummary;
  }, [boardSummary]);
  useEffect(() => {
    if (!langMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [langMenuOpen]);
  useEffect(() => {
    warningsRef.current = warnings;
  }, [warnings]);
  useEffect(() => {
    bargeInEnabledRef.current = bargeInEnabled;
  }, [bargeInEnabled]);
  useEffect(() => {
    strictProctorRef.current = strictProctor;
  }, [strictProctor]);
  useEffect(() => {
    isSpeakingRef.current = status === "Speaking";
  }, [status]);

  // If the candidate exits/closes the window or tab, expire the link AND submit + email the recruiter report via sendBeacon
  useEffect(() => {
    if (alreadySubmitted || interviewEnded) return;
    const handlePageHide = () => {
      if (endedRef.current) return;
      endedRef.current = true;

      let savedToken = "";
      try {
        const sp = new URLSearchParams(window.location.search);
        savedToken =
          sp.get("token") ||
          window.sessionStorage.getItem(`vellum_token_${id}`) ||
          "";
        if (savedToken) {
          window.localStorage.setItem(`vellum_done_token_${savedToken}`, "1");
        } else {
          window.localStorage.setItem(`vellum_done_${id}`, "1");
        }
      } catch {
        // Ignore storage errors
      }

      const sendJsonBeacon = (url: string, payload: unknown) => {
        try {
          const blob = new Blob([JSON.stringify(payload)], {
            type: "application/json",
          });
          if (navigator.sendBeacon && navigator.sendBeacon(url, blob)) return;
          void fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            keepalive: true,
          });
        } catch {
          // Ignore network errors during unload
        }
      };

      if (savedToken) {
        sendJsonBeacon("/api/invites/expire", {
          token: savedToken,
          kitId: id,
          reason: "window_closed",
        });
      }

      sendJsonBeacon("/api/interview/event", {
        kitId: id,
        type: "interview_terminated_exit",
        detail: `Candidate exited window on Round ${roundIdxRef.current + 1} with ${formatElapsed(remainingRef.current)} left.`,
        warningCount: warningsRef.current,
      });

      sendJsonBeacon("/api/interview/evaluate", {
        kitId: id,
        transcript: transcriptRef.current.map((t) => ({
          speaker: t.speaker,
          text: t.text,
        })),
        code: codeRef.current,
        boardSummary: boardSummaryRef.current,
      });
    };

    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [id, alreadySubmitted, interviewEnded]);

  // One-time link lockout check (token-specific localStorage + MongoDB/server expiration)
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const token =
        sp.get("token") || window.sessionStorage.getItem(`vellum_token_${id}`);
      if (token) {
        if (window.localStorage.getItem(`vellum_done_token_${token}`) === "1") {
          setAlreadySubmitted(true);
          endedRef.current = true;
          return;
        }
        window.sessionStorage.setItem(`vellum_token_${id}`, token);
        void fetch(`/api/invites/verify?token=${encodeURIComponent(token)}`)
          .then(async (r) => {
            const data = await r.json().catch(() => null);
            if (r.status === 410 || data?.expired === true) {
              setAlreadySubmitted(true);
              endedRef.current = true;
            }
          })
          .catch(() => {});
      } else if (window.localStorage.getItem(`vellum_done_${id}`) === "1") {
        setAlreadySubmitted(true);
        endedRef.current = true;
      }
    } catch {
      // Ignore storage errors
    }
  }, [id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopGlobalAudio();
    };
  }, []);

  const clearSpeakWatchdog = () => {
    if (speakWatchdogRef.current !== null) {
      window.clearTimeout(speakWatchdogRef.current);
      speakWatchdogRef.current = null;
    }
  };

  const speakInstantLine = async (line: string, speaker: string) => {
    if (!mountedRef.current || endedRef.current) return;
    const seq = ++speakSeqRef.current;
    clearSpeakWatchdog();
    stopGlobalAudio();
    isAiBusyRef.current = true;
    setTranscript((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}-${seq}`,
        speaker: "ai",
        text: line,
        timestamp: new Date().toLocaleTimeString(),
      },
    ]);

    if (!voiceOutputOn) {
      isAiBusyRef.current = false;
      setStatus("Listening");
      return;
    }

    // Guaranteed watchdog so isAiBusyRef can NEVER get stuck true after coding or round changes
    const maxSpeakMs = Math.min(20000, Math.max(5500, line.length * 90));
    speakWatchdogRef.current = window.setTimeout(() => {
      if (seq !== speakSeqRef.current) return;
      speakWatchdogRef.current = null;
      isAiBusyRef.current = false;
      if (mountedRef.current && !endedRef.current) setStatus("Listening");
    }, maxSpeakMs);

    try {
      const ttsRes = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: line, speaker, pace: ttsPace }),
      });
      if (seq !== speakSeqRef.current || !mountedRef.current || endedRef.current) {
        return;
      }
      if (!ttsRes.ok) {
        clearSpeakWatchdog();
        isAiBusyRef.current = false;
        setStatus("Listening");
        return;
      }
      const ttsData = await ttsRes.json();
      if (seq !== speakSeqRef.current || !mountedRef.current || endedRef.current) {
        return;
      }
      if (ttsData.audioBase64) {
        stopGlobalAudio();
        const bin = atob(ttsData.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: ttsData.mimeType || "audio/wav" });
        const blobUrl = URL.createObjectURL(blob);
        const audio = new Audio(blobUrl);
        globalActiveAudio = audio;
        setStatus("Speaking");
        const cleanup = () => {
          URL.revokeObjectURL(blobUrl);
          if (seq !== speakSeqRef.current) return;
          clearSpeakWatchdog();
          if (globalActiveAudio === audio) globalActiveAudio = null;
          isAiBusyRef.current = false;
          if (mountedRef.current && !endedRef.current) setStatus("Listening");
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        await audio.play().catch(() => {
          cleanup();
        });
      } else {
        clearSpeakWatchdog();
        isAiBusyRef.current = false;
        setStatus("Listening");
      }
    } catch {
      if (seq !== speakSeqRef.current) return;
      clearSpeakWatchdog();
      isAiBusyRef.current = false;
      if (mountedRef.current) setStatus("Listening");
    }
  };

  // Backwards 8-minute countdown timer per round
  useEffect(() => {
    if (interviewEnded || alreadySubmitted || endedRef.current) return;
    const timer = window.setInterval(() => {
      if (endedRef.current) return;
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (roundIdxRef.current < roleRounds.length - 1) {
            void advanceToNextRound();
            return roleRounds[roundIdxRef.current + 1].maxSeconds;
          }
          void finishInterview(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interviewEnded, alreadySubmitted]);

  // Bottom wave ribbon: COMPLETELY FLAT when silent, vibrates smoothly ONLY when AI or user speaks!
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const aiTalking = status === "Speaking";
      const userTalking = audioLevel > 0.14;
      let energy = 0;
      if (aiTalking) {
        energy = Math.max(
          0.35,
          Math.min(
            1,
            0.62 +
              0.24 * Math.sin(t * 7.2) +
              0.14 * Math.sin(t * 13.7 + 0.8)
          )
        );
      } else if (userTalking) {
        energy = Math.min(1, audioLevel * 1.1);
      }

      const canvas = waveCanvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const layers = [
            { alpha: 0.14 + energy * 0.22, amp: energy * 32, freq: 0.0085, speed: 2.2, phase: 0, width: 2 },
            { alpha: 0.2 + energy * 0.3, amp: energy * 22, freq: 0.012, speed: 3.0, phase: 1.4, width: 1.5 },
            { alpha: 0.28 + energy * 0.42, amp: energy * 14, freq: 0.016, speed: 3.8, phase: 2.7, width: 1.25 },
          ];
          const midY = h * 0.56;
          for (const l of layers) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(35, 131, 226, ${l.alpha.toFixed(3)})`;
            ctx.lineWidth = l.width;
            for (let x = 0; x <= w; x += 6) {
              const norm = x / w;
              const envelope = Math.sin(norm * Math.PI);
              const y =
                midY +
                Math.sin(x * l.freq + t * l.speed + l.phase) * l.amp * envelope;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [status, audioLevel]);

  const stopAllMedia = () => {
    if (vadRafRef.current !== null) cancelAnimationFrame(vadRafRef.current);
    if (recorderRef.current && recorderRef.current.state === "recording") {
      recorderRef.current.stop();
    }
    if (vadCtxRef.current) {
      void vadCtxRef.current.close();
      vadCtxRef.current = null;
    }
    if (dualVoiceRef.current) {
      dualVoiceRef.current.stop();
      dualVoiceRef.current = null;
    }
    if (visionProctorRef.current) {
      visionProctorRef.current.stop();
      visionProctorRef.current = null;
      visionActiveRef.current = false;
    }
    vadStreamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current?.getTracks().forEach((t) => t.stop());
    stopGlobalAudio();
    isRecordingRef.current = false;
  };

  const finishInterview = async (terminatedByWarnings = false) => {
    if (endedRef.current || interviewEnded) return;
    endedRef.current = true;
    const snapRemaining = remainingRef.current;
    setFinalRemaining(snapRemaining);
    setEndedByWarnings(terminatedByWarnings);
    setWarningBanner(null);
    stopAllMedia();
    setEvaluatingEnd(true);

    let savedToken = "";
    try {
      const sp = new URLSearchParams(window.location.search);
      savedToken =
        sp.get("token") ||
        window.sessionStorage.getItem(`vellum_token_${id}`) ||
        "";
      if (savedToken) {
        window.localStorage.setItem(`vellum_done_token_${savedToken}`, "1");
      } else {
        window.localStorage.setItem(`vellum_done_${id}`, "1");
      }
    } catch {
      // Ignore storage error
    }

    try {
      // Permanently expire the invite token server-side so the link can never be reopened
      if (savedToken) {
        await fetch("/api/invites/expire", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: savedToken,
            kitId: id,
            reason: terminatedByWarnings ? "warning_limit" : "interview_ended",
          }),
        }).catch(() => {});
      }

      await fetch("/api/interview/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: displayKit.id,
          type: terminatedByWarnings
            ? "interview_terminated_warnings"
            : "interview_completed",
          detail: terminatedByWarnings
            ? `Auto-closed at ${MAX_WARNINGS} warnings.`
            : `Completed on Round ${roundIdxRef.current + 1} with ${formatElapsed(snapRemaining)} left.`,
          warningCount: warnings,
        }),
      });

      const candidateTurns = transcriptRef.current.filter(
        (t) => t.speaker === "candidate"
      );
      if (candidateTurns.length > 0) {
        await fetch("/api/interview/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kitId: displayKit.id,
            transcript: transcriptRef.current.map((t) => ({
              speaker: t.speaker,
              text: t.text,
            })),
            code,
            boardSummary: boardSummary?.summaryText,
            sandboxSummary: sandboxReport
              ? `Passed ${sandboxReport.passedCount}/${sandboxReport.totalCount} tests.`
              : undefined,
          }),
        });
      }
    } catch {
      // Finish cleanly
    } finally {
      setEvaluatingEnd(false);
      setInterviewEnded(true);
    }
  };

  const issueWarning = (type: ProctoringWarningType, message: string) => {
    if (endedRef.current || interviewEnded || !strictProctorRef.current) return;
    const now = Date.now();
    if (now - (warningCooldownRef.current[type] ?? 0) < 4000) return;
    warningCooldownRef.current[type] = now;

    setWarnings((prev) => {
      const next = prev + 1;
      setWarningBanner(`Warning ${next}/${MAX_WARNINGS}: ${message}`);
      window.setTimeout(() => {
        setWarningBanner((curr) =>
          curr?.startsWith(`Warning ${next}/`) ? null : curr
        );
      }, 4500);

      void fetch("/api/interview/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: id,
          type,
          detail: message,
          warningCount: next,
        }),
      });

      if (next >= MAX_WARNINGS) {
        void finishInterview(true);
      }
      return next;
    });
  };

  // Enhanced proctoring: fullscreen exit (with 15s red countdown), tab switch, multi-display, phone look-down / occlusion
  useEffect(() => {
    if (interviewEnded || alreadySubmitted) return;

    const triggerFsCountdown = () => {
      if (endedRef.current) return;
      if (!fsCountdownActiveRef.current) {
        fsCountdownActiveRef.current = true;
        setFsCountdown(15);
        issueWarning("warning_fullscreen", "Exited fullscreen mode. Return within 15 seconds.");
      }
    };

    const clearFsCountdown = () => {
      fsCountdownActiveRef.current = false;
      setFsCountdown(null);
    };

    const onFs = () => {
      const inFs = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null })
            .webkitFullscreenElement
      );
      if (!inFs) {
        triggerFsCountdown();
      } else {
        clearFsCountdown();
      }
    };

    const onVis = () => {
      if (document.hidden) {
        issueWarning("warning_tab_switch", "Switched away from interview tab.");
      }
    };
    const onBlur = () => {
      issueWarning("warning_tab_switch", "Interview window lost focus.");
    };

    // Immediate initial check in case interview opened outside fullscreen
    const initInFs = Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement
    );
    if (!initInFs) {
      triggerFsCountdown();
    }

    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 48;
    const ctx2d = canvas.getContext("2d");

    const interval = window.setInterval(() => {
      if (endedRef.current) return;
      // Heartbeat fullscreen check (catches missed browser events)
      const inFs = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null })
            .webkitFullscreenElement
      );
      if (!inFs) {
        triggerFsCountdown();
      } else if (fsCountdownActiveRef.current) {
        clearFsCountdown();
      }

      const s = window.screen as Screen & { isExtended?: boolean };
      if (s && s.isExtended === true) {
        issueWarning("warning_multi_display", "Multiple displays detected.");
      }
      if (
        !visionActiveRef.current &&
        videoRef.current &&
        camOn &&
        ctx2d &&
        videoRef.current.readyState >= 2
      ) {
        ctx2d.drawImage(videoRef.current, 0, 0, 64, 48);
        const full = ctx2d.getImageData(0, 0, 64, 48).data;
        let upperLum = 0;
        let upperCount = 0;
        let totalLum = 0;
        for (let y = 0; y < 48; y++) {
          for (let x = 0; x < 64; x++) {
            const idx = (y * 64 + x) * 4;
            const lum =
              0.299 * full[idx] +
              0.587 * full[idx + 1] +
              0.114 * full[idx + 2];
            totalLum += lum;
            if (y < 24 && x >= 16 && x < 48) {
              upperLum += lum;
              upperCount++;
            }
          }
        }
        const avgTotal = totalLum / (64 * 48);
        const avgUpper = upperLum / Math.max(1, upperCount);
        if (avgTotal < 14) {
          issueWarning(
            "warning_off_screen",
            "Camera blocked or no face visible."
          );
        } else if (
          prevUpperLumRef.current !== null &&
          Math.abs(avgUpper - prevUpperLumRef.current) > 42
        ) {
          issueWarning(
            "warning_off_screen",
            "Possible gaze or phone distraction detected. Keep eyes on screen."
          );
        }
        prevUpperLumRef.current = avgUpper;
      }
    }, 3500);

    const onKeyDown = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase();
      const devtoolsShortcut =
        ev.key === "F12" ||
        ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && (k === "i" || k === "j" || k === "c")) ||
        ((ev.ctrlKey || ev.metaKey) && k === "u");
      if (devtoolsShortcut) {
        ev.preventDefault();
        issueWarning(
          "warning_devtools",
          "Developer tools shortcut detected during interview."
        );
      }
    };

    const onPaste = (ev: ClipboardEvent) => {
      const pasted = ev.clipboardData?.getData("text") ?? "";
      if (pasted.trim().length >= 40) {
        issueWarning(
          "warning_copy_paste",
          `Large external paste detected (${pasted.trim().length} characters).`
        );
      }
    };

    const onInput = (ev: Event) => {
      const target = ev.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (!target || typeof target.value !== "string") return;
      const now = Date.now();
      const delta = target.value.length - lastInputLenRef.current;
      const dt = now - lastInputTimeRef.current;
      if (dt > 0 && dt < 650 && delta > 140) {
        issueWarning(
          "warning_typing_anomaly",
          "Sudden unnatural text burst detected."
        );
      }
      lastInputTimeRef.current = now;
      lastInputLenRef.current = target.value.length;
    };

    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("paste", onPaste, true);
    document.addEventListener("input", onInput, true);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("paste", onPaste, true);
      document.removeEventListener("input", onInput, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interviewEnded, alreadySubmitted, camOn]);

  // 15 -> 0 second red countdown while outside fullscreen; auto-ends interview at 0
  useEffect(() => {
    if (fsCountdown === null || interviewEnded || alreadySubmitted) return;
    if (fsCountdown <= 0) {
      fsCountdownActiveRef.current = false;
      setFsCountdown(null);
      void finishInterview(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setFsCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsCountdown, interviewEnded, alreadySubmitted]);

  const fetchNewQuestion = async (note?: string) => {
    setLoadingQuestion(true);
    setSandboxReport(null);
    setSandboxReview("");
    setSandboxComplexity("");
    setSandboxError(null);
    try {
      const difficulty =
        note && /\bhard\b/i.test(note)
          ? "hard"
          : note && /\beasy\b/i.test(note)
            ? "easy"
            : "medium";
      const res = await fetch("/api/questions/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: id,
          difficulty,
          excludeTitles: askedTitlesRef.current,
          excludeCfIds: askedCfIdsRef.current,
          requestNote: note,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.problem && mountedRef.current) {
        const p = data.problem;
        setCustomProblem(p);
        askedTitlesRef.current = [...askedTitlesRef.current, p.title];
        if (Array.isArray(p.cfIdsUsed)) {
          askedCfIdsRef.current = [...askedCfIdsRef.current, ...p.cfIdsUsed];
        }
        if (p.starterCode) setCode(p.starterCode);
        setActiveDrawer("code");
      }
    } catch {
      // Keep current problem on failure
    } finally {
      if (mountedRef.current) setLoadingQuestion(false);
    }
  };

  const openWorkbench = async (kind: WorkbenchKind, topic?: string) => {
    setWbMenuOpen(false);
    setWbKind(kind);
    setActiveDrawer("workbench");
    setWbLoading(true);
    setWbData(null);
    try {
      const res = await fetch("/api/workbenches/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          role: kit?.role ?? "Software Engineer",
          topic,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.data) {
        setWbData(data.data);
      }
    } finally {
      if (mountedRef.current) setWbLoading(false);
    }
  };

  const openMcqFallback = async (topic?: string) => {
    setActiveDrawer("mcq");
    setMcqLoading(true);
    setMcqItems([]);
    try {
      const res = await fetch("/api/questions/mcq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: kit?.role ?? "Software Engineer",
          category: kit?.category,
          topic,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.questions)) {
        setMcqItems(data.questions);
      }
    } finally {
      if (mountedRef.current) setMcqLoading(false);
    }
  };

  const executeToolActions = (actions?: string[], note?: string): boolean => {
    let advancedRound = false;
    if (!actions || actions.length === 0) return false;
    for (const act of actions) {
      if (act === "end_interview") {
        void finishInterview(false);
        return false;
      }
      if (act === "new_question") {
        void fetchNewQuestion(note);
        continue;
      }
      if (act === "open_mcq") {
        void openMcqFallback(note);
        continue;
      }
      if (act === "open_sql") { void openWorkbench("sql", note); continue; }
      if (act === "open_pr_diff") { void openWorkbench("pr_diff", note); continue; }
      if (act === "open_incident") { void openWorkbench("incident", note); continue; }
      if (act === "open_prompt_eval") { void openWorkbench("prompt_eval", note); continue; }
      if (act === "open_api") { void openWorkbench("api_inspector", note); continue; }
      if (act === "open_case") { void openWorkbench("product_case", note); continue; }
      if (act === "read_board") {
        const summaryText = boardSummaryRef.current || "Whiteboard is currently empty.";
        void askAi({
          candidateMessage:
            "Read my whiteboard architecture diagram and give me concise feedback plus one follow-up question.",
          overrideBoardSummary: summaryText,
        });
        continue;
      }
      if (!autoOpenTools) continue;
      if (act === "open_code") setActiveDrawer("code");
      if (act === "open_board") setActiveDrawer("whiteboard");
      if (act === "close_drawers") setActiveDrawer("none");
      if (act === "next_round") {
        advancedRound = true;
        void advanceToNextRound(false);
      }
    }
    return advancedRound;
  };

  const askAi = async ({
    candidateMessage,
    overrideRound,
    overrideBoardSummary,
    isOpening,
  }: {
    candidateMessage?: string;
    overrideRound?: number;
    overrideBoardSummary?: string;
    isOpening?: boolean;
  }) => {
    if (!mountedRef.current || endedRef.current) return;
    isAiBusyRef.current = true;
    setTurnError(null);
    setStatus("Thinking");

    const roundToUse = overrideRound ?? roleRounds[roundIdxRef.current]?.round ?? 1;
    const roundMeta =
      roleRounds.find((r) => r.round === roundToUse) ?? roleRounds[0];

    let nextHistory = transcriptRef.current;
    if (candidateMessage?.trim()) {
      // Immediately end interview if the candidate asks to end/stop/quit/wrap up
      if (detectEndInterviewIntent(candidateMessage)) {
        void finishInterview(false);
        return;
      }
      nextHistory = [
        ...transcriptRef.current,
        {
          id: `c-${Date.now()}`,
          speaker: "candidate",
          text: candidateMessage.trim(),
          timestamp: new Date().toLocaleTimeString(),
        },
      ];
      setTranscript(nextHistory);
    }

    try {
      const ctrl = new AbortController();
      const timeoutId = window.setTimeout(() => ctrl.abort(), 9000);
      let storedCandId: string | undefined;
      let storedCandEmail: string | undefined;
      try {
        storedCandId =
          window.sessionStorage.getItem(`vellum_cand_id_${id}`) || undefined;
        storedCandEmail =
          window.sessionStorage.getItem(`vellum_cand_email_${id}`) || undefined;
      } catch {
        // Ignore storage errors
      }
      const res = await fetch("/api/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          kitId: id,
          round: roundToUse,
          candidateId: storedCandId,
          candidateEmail: storedCandEmail,
          isOpening: isOpening ?? false,
          candidateMessage,
          codeSnippet: activeDrawer === "code" ? code : undefined,
          boardSummary: overrideBoardSummary ?? boardSummary?.summaryText,
          history: nextHistory
            .slice(-10)
            .map((t) => ({ speaker: t.speaker, text: t.text })),
        }),
      }).finally(() => window.clearTimeout(timeoutId));
      const data = await res.json().catch(() => ({}));
      if (!mountedRef.current || endedRef.current) return;
      if (!res.ok || !data.reply) {
        setTurnError(data.error || "Unable to reach AI interviewer.");
        isAiBusyRef.current = false;
        setStatus("Listening");
        return;
      }

      const endingNow =
        Array.isArray(data.actions) && data.actions.includes("end_interview");
      const advancedRound = Array.isArray(data.actions)
        ? executeToolActions(data.actions, candidateMessage)
        : false;
      if (endingNow) return;
      const activeSpeaker = advancedRound
        ? (roleRounds[roundIdxRef.current]?.speaker ?? roundMeta.speaker)
        : roundMeta.speaker;
      await speakInstantLine(data.reply, activeSpeaker);
    } catch {
      if (mountedRef.current) {
        setTurnError("Connection interrupted.");
        isAiBusyRef.current = false;
        setStatus("Listening");
      }
    }
  };

  // Next Round ALWAYS resets busy lock, transitions cleanly, and dynamically speaks the opener when triggered manually
  const advanceToNextRound = async (speakOpener = true) => {
    const curr = roundIdxRef.current;
    if (curr >= roleRounds.length - 1 || endedRef.current) return;
    clearSpeakWatchdog();
    stopGlobalAudio();
    speakSeqRef.current++;
    isAiBusyRef.current = false;
    isSpeakingRef.current = false;
    const nextIdx = curr + 1;
    const nextRound = roleRounds[nextIdx];

    roundIdxRef.current = nextIdx;
    setRoundIdx(nextIdx);
    setRemainingSeconds(nextRound.maxSeconds);
    remainingRef.current = nextRound.maxSeconds;
    setTransitionRound(nextRound.round);

    if (nextRound.round === 3) {
      setActiveDrawer("whiteboard");
    } else if (nextRound.round === 1 || nextRound.round === 4) {
      setActiveDrawer("none");
    }

    // Only fetch a dynamic opening when triggered by button/timer (not when AI tool action already returned data.reply)
    if (speakOpener) {
      window.setTimeout(() => {
        if (mountedRef.current && !endedRef.current) {
          void askAi({ isOpening: true, overrideRound: nextRound.round });
        }
      }, 180);
    }

    window.setTimeout(() => {
      if (mountedRef.current) setTransitionRound(null);
    }, 4200);
  };

  // Instant start: schedule opening on next tick so React StrictMode's throwaway mount never swallows it!
  useEffect(() => {
    if (alreadySubmitted) return;
    let cancelled = false;
    const openTimer = window.setTimeout(() => {
      if (cancelled || !mountedRef.current || endedRef.current) return;
      let prefetched: string | null = null;
      try {
        prefetched = window.sessionStorage.getItem(`vellum_prefetched_open_${id}`);
        if (prefetched) {
          window.sessionStorage.removeItem(`vellum_prefetched_open_${id}`);
        }
      } catch {
        prefetched = null;
      }
      if (prefetched && prefetched.trim()) {
        void speakInstantLine(prefetched.trim(), roleRounds[0].speaker);
      } else {
        void askAi({ isOpening: true, overrideRound: 1 });
      }
    }, 0);

    async function bootstrap() {
      // 1. Load kit metadata in parallel
      try {
        const res = await fetch("/api/kits");
        if (res.ok && mountedRef.current) {
          const d = await res.json();
          const found = (d.kits as StoredKit[] | undefined)?.find(
            (k) => k.id === id
          );
          if (found) {
            setKit(found);
            if (found.question?.starterCode) setCode(found.question.starterCode);
          }
        }
      } catch {
        // Fallback already set
      }

      // 3. Camera + mic + Wispr-Flow barge-in VAD
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (!mountedRef.current || endedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCamOn(stream.getVideoTracks().length > 0);

        // Anti-cheat: virtual camera/mic check
        const virtualDevs = detectVirtualDevices(stream);
        if (virtualDevs.length > 0) {
          const desc = virtualDevs.map((d) => `${d.kind}: ${d.label}`).join(", ");
          issueWarning(
            "warning_virtual_device",
            `Virtual media device detected (${desc}).`
          );
        }

        // Anti-cheat: dual-voice / nearby second speaker monitor with live AI callout
        const dualVoice = new DualVoiceMonitor();
        dualVoiceRef.current = dualVoice;
        dualVoice.start(stream, (detail) => {
          issueWarning("warning_dual_voice", detail);
          // Calm AI spoken/visible prompt reminding candidate to answer solo
          void fetch("/api/interview/event", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kitId: id,
              type: "answer",
              detail:
                "[Vellum Proctor] It sounds like someone else may be speaking nearby. Please continue the interview alone.",
            }),
          });
        });

        // Anti-cheat: real MediaPipe eye gaze, head-pose (phone look-down), multi-face & reading-sweep
        const vision = new VisionProctorMonitor();
        visionProctorRef.current = vision;
        void vision
          .start(
            () => videoRef.current,
            (wType, wDetail) => {
              issueWarning(wType, wDetail);
            }
          )
          .then((ok) => {
            visionActiveRef.current = ok;
          });

        const audioStream = new MediaStream(stream.getAudioTracks());
        vadStreamRef.current = audioStream;
        const ctx = new AudioContext();
        vadCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(audioStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const pcm = new Uint8Array(analyser.fftSize);

        let silenceStart: number | null = null;
        const SPEECH_START_RMS = 0.032;
        const BARGE_IN_RMS = 0.058;
        const SILENCE_RMS = 0.022;
        const AUTO_STOP_MS = 1350;

        const beginUtterance = () => {
          if (isRecordingRef.current || endedRef.current) return;
          const recorder = new MediaRecorder(audioStream);
          audioChunksRef.current = [];
          recorderRef.current = recorder;
          isRecordingRef.current = true;
          silenceStart = null;

          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };

          recorder.onstop = async () => {
            isRecordingRef.current = false;
            const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
            if (blob.size < 2500 || endedRef.current || !mountedRef.current) return;

            isAiBusyRef.current = true;
            setStatus("Thinking");
            try {
              const form = new FormData();
              form.append("file", blob, "utterance.webm");
              const sttRes = await fetch("/api/voice/stt", {
                method: "POST",
                body: form,
              });
              const sttData = await sttRes.json();
              if (!sttRes.ok || !sttData.transcript?.trim()) {
                isAiBusyRef.current = false;
                if (mountedRef.current && !endedRef.current) setStatus("Listening");
                return;
              }
              await askAi({ candidateMessage: sttData.transcript.trim() });
            } catch {
              isAiBusyRef.current = false;
              if (mountedRef.current && !endedRef.current) setStatus("Listening");
            }
          };
          recorder.start();
        };

        const monitor = () => {
          if (!mountedRef.current || endedRef.current) return;
          analyser.getByteTimeDomainData(pcm);
          let sumSq = 0;
          for (let i = 0; i < pcm.length; i++) {
            const norm = (pcm[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / pcm.length);
          setAudioLevel(Math.min(1, rms * 6));

          if (isSpeakingRef.current && bargeInEnabledRef.current && rms > BARGE_IN_RMS) {
            stopGlobalAudio();
            isAiBusyRef.current = false;
            isSpeakingRef.current = false;
            setStatus("Listening");
            beginUtterance();
          } else if (!isAiBusyRef.current) {
            if (!isRecordingRef.current && rms > SPEECH_START_RMS) {
              beginUtterance();
            } else if (isRecordingRef.current) {
              if (rms < SILENCE_RMS) {
                if (silenceStart === null) silenceStart = performance.now();
                else if (performance.now() - silenceStart >= AUTO_STOP_MS) {
                  silenceStart = null;
                  if (recorderRef.current?.state === "recording") {
                    recorderRef.current.stop();
                  }
                }
              } else {
                silenceStart = null;
              }
            }
          }
          vadRafRef.current = requestAnimationFrame(monitor);
        };
        vadRafRef.current = requestAnimationFrame(monitor);
      } catch {
        if (mountedRef.current) {
          setTurnError("Camera and microphone are required.");
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
      window.clearTimeout(openTimer);
      stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, alreadySubmitted]);

  const handleEvaluateBoard = async (summary: BoardSummary) => {
    setAnalyzingBoard(true);
    try {
      await askAi({
        candidateMessage:
          "Please evaluate my whiteboard architecture diagram and ask one concise follow-up question.",
        overrideBoardSummary: summary.summaryText,
      });
    } finally {
      setAnalyzingBoard(false);
    }
  };

  const handleLanguageChange = (nextLang: string) => {
    setLanguage(nextLang);
    setLangMenuOpen(false);
    const preset = LANGUAGES.find((l) => l.id === nextLang);
    if (preset) setCode(preset.starter);
  };

  const handleRunCode = async () => {
    setRunningCode(true);
    setSandboxError(null);
    setSandboxReview("");
    setSandboxComplexity("");
    try {
      const res = await fetch("/api/sandbox/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kitId: displayKit.id,
          code,
          language,
          questionTitle: problemMeta.title,
          questionPrompt: problemMeta.prompt,
          constraints: problemMeta.constraints,
          examples: problemMeta.examples.map((e) => ({
            input: e.input,
            output: e.output,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSandboxError(data.error || "Test execution failed.");
        return;
      }
      setSandboxReport(data.report);
      if (typeof data.review === "string") setSandboxReview(data.review);
      if (data.timeComplexity || data.spaceComplexity) {
        setSandboxComplexity(
          `Time: ${data.timeComplexity || "?"} · Space: ${data.spaceComplexity || "?"}`
        );
      }
    } catch {
      setSandboxError("Connection error running tests.");
    } finally {
      setRunningCode(false);
    }
  };

  if (alreadySubmitted || interviewEnded) {
    return (
      <InterviewExpiredView
        heading={
          alreadySubmitted && !interviewEnded
            ? "This interview is already done."
            : endedByWarnings
              ? "This interview has ended."
              : "Interview complete."
        }
        subtext={
          alreadySubmitted && !interviewEnded
            ? "This invite link has already been used and has permanently expired."
            : endedByWarnings
              ? `The session reached ${MAX_WARNINGS}/${MAX_WARNINGS} warnings, was submitted automatically, and this link has expired.`
              : `Completed on Round ${activeRound.round}/4 with ${formatElapsed(finalRemaining ?? remainingRef.current)} remaining. This link has now expired.`
        }
      />
    );
  }

  const isCodeMode = activeDrawer === "code";
  const isAiRole = /\b(ai|ml|data|inference|search|observability|rag)\b/i.test(
    `${displayKit.role} ${displayKit.title}`
  );
  const problemMeta = customProblem
    ? customProblem
    : isAiRole
      ? {
          badge: "Python · Pandas",
          difficulty: "Applied AI",
          sourceTag: "AI / Data Pipeline",
          title: `Data Pipeline: ${displayKit.title}`,
          prompt:
            "You are given a high-volume event log DataFrame containing user_id, event_time, latency_ms, and status columns collected across multiple edge regions. Build a clean, vectorized pipeline that computes each user's rolling 3-event p95 latency and flags any session where the error rate exceeds 20% over the trailing 5-minute window.\n\nYour implementation must gracefully handle duplicate event rows, missing/NaN latency values, out-of-order timestamps, and timezone-naive datetime strings without iterating row-by-row.",
          constraints: [
            "1 ≤ rows ≤ 2 × 10⁵",
            "Use vectorized Pandas operations (avoid row-by-row .iterrows())",
            "Handle NaN latencies, timezone-naive timestamps, and duplicate event_ids",
          ],
          examples: [
            {
              input: "df = [{user_id:'u1', event_time:'10:00', latency_ms:120, status:'ok'}, {user_id:'u1', event_time:'10:01', latency_ms:450, status:'err'}]",
              output: "Columns: ['user_id', 'rolling_p95_ms', 'error_rate_5m', 'flagged']",
              explanation: "After deduplicating and sorting by event_time per user, compute rolling 3-event p95 and 5-minute error rate.",
            },
            {
              input: "df with NaN latency_ms and duplicate event_id rows",
              output: "Duplicates dropped before rolling window; NaN ignored in percentile",
              explanation: "Ensures metrics are not skewed by retried events or missing telemetry.",
            },
          ],
        }
      : {
          badge: `${displayKit.category} · Codeforces Mix`,
          difficulty: "Medium / Hard",
          sourceTag: "CF Pattern Mix",
          title: displayKit.title,
          prompt: `${displayKit.description}\n\nDesign and implement an optimal solution that processes large input batches deterministically, enforces strict ordering constraints, and handles boundary edge cases cleanly without quadratic scans.`,
          constraints: [
            "1 ≤ n ≤ 10⁵",
            "Target O(n) or O(n log k) time complexity",
            "Handle edge cases: single element, negatives, empty input",
          ],
          examples: [
            {
              input: "nums = [1, 3, -1, -3, 5, 3, 6, 7], k = 3",
              output: "[3, 3, 5, 5, 6, 7]",
              explanation: "Each window of size 3 yields its maximum element.",
            },
            {
              input: "nums = [42], k = 1",
              output: "[42]",
              explanation: "Single-element window returns itself.",
            },
          ],
        };
  const latestAiText =
    [...transcript].reverse().find((t) => t.speaker === "ai")?.text ?? "";
  const currentLangLabel =
    LANGUAGES.find((l) => l.id === language)?.label ?? "JavaScript";
  const orbState: SignalOrbState =
    status === "Speaking"
      ? "speaking"
      : status === "Thinking"
        ? "thinking"
        : status === "Listening"
          ? "listening"
          : "idle";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#FFFFFF] text-[#191919]">
      {/* Urgent Red 15-Second Fullscreen Exit Countdown Overlay */}
      <AnimatePresence>
        {fsCountdown !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 px-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-md rounded-2xl border border-[#FCA5A5] bg-white p-8 text-center shadow-2xl"
            >
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#DC2626]">
                Fullscreen Required
              </p>
              <div className="mt-3 font-mono text-6xl font-bold tabular-nums text-[#DC2626]">
                {fsCountdown}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#374151]">
                Return to fullscreen within <strong className="text-[#DC2626]">{fsCountdown}s</strong> or your interview will be ended and submitted automatically.
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await document.documentElement.requestFullscreen?.();
                    fsCountdownActiveRef.current = false;
                    setFsCountdown(null);
                  } catch {
                    // User can press F11 or click again
                  }
                }}
                className="mt-6 w-full rounded-xl bg-[#DC2626] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C]"
              >
                Return to Fullscreen
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Bar */}
      <header className="relative z-20 flex h-16 items-center justify-between px-6">
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#374151]">
          <Clock className="h-3.5 w-3.5 text-[#6B7280]" />
          <span>{formatElapsed(remainingSeconds)}</span>
          <span className="hidden rounded-full border border-[#E5E7EB] bg-[#F7F6F3] px-3 py-0.5 text-[11px] font-medium text-[#191919] sm:inline-block">
            Round {activeRound.round}/4 · {activeRound.title}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {roundIdx < roleRounds.length - 1 && (
            <button
              type="button"
              onClick={() => void advanceToNextRound()}
              className="rounded-full border border-[#2383E2]/40 bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#2383E2] hover:text-white"
            >
              Next Round →
            </button>
          )}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs transition-colors",
              warnings >= 8
                ? "border-[#EF4444] bg-[#FEE2E2] font-semibold text-[#991B1B]"
                : warnings > 0
                  ? "border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]"
                  : "border-[#E5E7EB] bg-[#F7F6F3] text-[#4B5563]"
            )}
          >
            <AlertTriangle className="h-3 w-3" />
            <span>
              {warnings}/{MAX_WARNINGS}
            </span>
          </span>

          <button
            type="button"
            disabled={evaluatingEnd}
            onClick={() => setShowEndConfirm(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[#191919] bg-white px-4 py-1.5 text-xs font-medium text-[#191919] transition-colors hover:bg-[#191919] hover:text-white disabled:opacity-60"
          >
            {evaluatingEnd && <Loader2 className="h-3 w-3 animate-spin" />}
            <span>End interview</span>
          </button>
        </div>
      </header>

      {/* Warning Toast */}
      <AnimatePresence>
        {warningBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={cn(
              "relative z-30 mx-auto mt-1 flex max-w-xl items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium",
              warnings >= 8
                ? "border-[#EF4444] bg-[#FEE2E2] text-[#991B1B]"
                : "border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]"
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{warningBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage */}
      <main className="relative z-10 flex w-full flex-1 flex-col justify-center px-6 pb-28">
        {!isCodeMode ? (
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="flex flex-col items-center text-center lg:col-span-5">
              <div className="mb-6 flex items-center justify-center">
                <SignalOrb
                  state={orbState}
                  size={108}
                  level={orbState === "listening" ? audioLevel : undefined}
                  color="#2852f5"
                  highlight="#7ec9ff"
                />
              </div>

              <div className="min-h-[120px] max-w-lg text-[21px] leading-[1.55] font-normal text-[#191919]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={latestAiText}
                    initial={BLUR_FADE_VARIANTS.initial}
                    animate={BLUR_FADE_VARIANTS.animate}
                    exit={BLUR_FADE_VARIANTS.exit}
                    transition={BLUR_FADE_TRANSITION}
                  >
                    <BlurText
                      text={latestAiText}
                      animateBy="words"
                      delay={18}
                      stepDuration={0.2}
                      blur={5}
                      distance={6}
                      trigger="load"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {turnError && (
                <p className="mt-5 max-w-md rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-mono text-xs text-[#991B1B]">
                  {turnError}
                </p>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F7F6F3] shadow-[0_20px_50px_-20px_rgba(17,24,39,0.18)]">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    "h-full w-full object-cover transition-opacity duration-300",
                    camOn ? "opacity-100" : "opacity-0"
                  )}
                />
                {!camOn && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#9CA3AF]">
                    <CameraOff className="h-6 w-6" />
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid h-[calc(100vh-11rem)] w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(360px,42%)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                      {problemMeta.badge}
                    </span>
                    <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                      {problemMeta.difficulty}
                    </span>
                    {problemMeta.sourceTag && (
                      <span className="font-mono text-[10px] text-[#9CA3AF]">
                        {problemMeta.sourceTag}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={loadingQuestion}
                    onClick={() => void fetchNewQuestion()}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4B5563] hover:border-[#191919] hover:text-[#191919] disabled:opacity-50"
                  >
                    {loadingQuestion && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>New question</span>
                  </button>
                </div>

                <h2 className="mt-4 font-display text-[22px] font-bold leading-snug tracking-tight text-[#191919]">
                  {problemMeta.title}
                </h2>
                <div className="mt-3 space-y-3 whitespace-pre-line text-[14px] leading-relaxed text-[#374151]">
                  {problemMeta.prompt}
                </div>

                {/* Clean hairline divider between Question and Examples (no background box!) */}
                <div className="my-6 h-px w-full bg-[#E5E7EB]" />

                <div className="space-y-5">
                  {problemMeta.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="border-l-2 border-[#E5E7EB] pl-4 font-mono text-[12.5px] leading-relaxed"
                    >
                      <p className="font-sans text-xs font-semibold text-[#191919]">
                        Example {idx + 1}:
                      </p>
                      <p className="mt-1.5 text-[#374151]">
                        <span className="font-semibold text-[#191919]">Input:</span>{" "}
                        {ex.input}
                      </p>
                      <p className="mt-1 text-[#047857]">
                        <span className="font-semibold text-[#191919]">Output:</span>{" "}
                        {ex.output}
                      </p>
                      {ex.explanation && (
                        <p className="mt-1 font-sans text-xs text-[#6B7280]">
                          <span className="font-medium text-[#374151]">Explanation:</span>{" "}
                          {ex.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="my-6 h-px w-full bg-[#E5E7EB]" />

                <div>
                  <p className="font-sans text-xs font-semibold text-[#191919]">
                    Constraints:
                  </p>
                  <ul className="mt-2.5 space-y-1.5 text-[13px] text-[#374151]">
                    {problemMeta.constraints.map((c) => (
                      <li key={c} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2383E2]" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
              <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-[#F7F6F3] px-4">
                {/* Custom Language Dropdown (closes when clicking outside!) */}
                <div className="relative" ref={langMenuRef}>
                  <button
                    type="button"
                    onClick={() => setLangMenuOpen((o) => !o)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-medium text-[#191919] hover:border-[#2383E2]"
                  >
                    <span>{currentLangLabel}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
                  </button>
                  <AnimatePresence>
                    {langMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        className="absolute left-0 top-10 z-50 w-40 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xl"
                      >
                        {LANGUAGES.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => handleLanguageChange(l.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-[#191919] hover:bg-[#F3F4F6]"
                          >
                            <span>{l.label}</span>
                            {language === l.id && (
                              <Check className="h-3.5 w-3.5 text-[#2383E2]" />
                            )}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  disabled={runningCode}
                  onClick={handleRunCode}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2383E2] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1D70C2] disabled:opacity-50"
                >
                  {runningCode ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>Run Tests</span>
                </button>
              </div>

              <div className="min-h-0 flex-1">
                <MonacoEditor
                  height="100%"
                  language={language}
                  theme="light"
                  value={code}
                  onChange={(v) => setCode(v ?? "")}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    scrollBeyondLastLine: false,
                    padding: { top: 12 },
                  }}
                />
              </div>

              <div className="max-h-44 overflow-y-auto border-t border-[#E5E7EB] bg-[#F7F6F3] p-3 font-mono text-xs text-[#374151]">
                {sandboxError && <p className="text-[#DC2626]">{sandboxError}</p>}
                {sandboxReport ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-[#191919]">
                        Passed {sandboxReport.passedCount}/{sandboxReport.totalCount} tests
                      </p>
                      {sandboxComplexity && (
                        <span className="text-[11px] text-[#6B7280]">
                          {sandboxComplexity}
                        </span>
                      )}
                    </div>
                    {sandboxReport.results.map((r) => (
                      <div key={r.name} className="space-y-0.5">
                        <div className="flex justify-between gap-2">
                          <span className="truncate">{r.name}</span>
                          <span className={r.passed ? "font-semibold text-[#059669]" : "font-semibold text-[#DC2626]"}>
                            {r.passed ? "PASS" : "FAIL"}
                          </span>
                        </div>
                        {!r.passed && r.error && (
                          <p className="font-sans text-[11px] text-[#B91C1C]">
                            {r.error}
                          </p>
                        )}
                      </div>
                    ))}
                    {sandboxReview && (
                      <p className="mt-2 border-t border-[#E5E7EB] pt-2 font-sans text-[11.5px] leading-relaxed text-[#374151]">
                        {sandboxReview}
                      </p>
                    )}
                  </div>
                ) : (
                  !sandboxError && <p>Click Run Tests to evaluate strictly against this question.</p>
                )}
              </div>
            </div>

            {/* Smaller floating webcam window in bottom-right corner during DSA/coding mode */}
            <div className="fixed bottom-24 right-6 z-40 aspect-video w-52 overflow-hidden rounded-xl border-2 border-white bg-[#191919] shadow-2xl">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={cn(
                  "h-full w-full object-cover transition-opacity duration-300",
                  camOn ? "opacity-100" : "opacity-0"
                )}
              />
              {!camOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-[#9CA3AF]">
                  <CameraOff className="h-5 w-5" />
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* End Interview Warning Confirmation Popup */}
      <AnimatePresence>
        {showEndConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
            onClick={() => setShowEndConfirm(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center gap-2.5 text-[#92400E]">
                <AlertTriangle className="h-5 w-5" />
                <h2 className="font-display text-lg font-semibold text-[#191919]">
                  End interview?
                </h2>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6B7280]">
                Once ended, your responses will be submitted and this unique
                link will close permanently. You won&apos;t be able to rejoin.
              </p>
              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEndConfirm(false)}
                  className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
                >
                  Keep Going
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEndConfirm(false);
                    void finishInterview(false);
                  }}
                  className="rounded-xl bg-[#191919] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
                >
                  Yes, End & Submit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smooth Flat-When-Silent Wave Ribbon */}
      <canvas
        ref={waveCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-40 w-full"
      />

      {/* Full-bleed Video Round Transition: slide in from right → play → slide out left */}
      <AnimatePresence>
        {transitionRound !== null && (() => {
          const videoSrc = getRoundTransitionVideo(activeRound.round, activeRound.title);
          return (
            <motion.div
              key={`round-video-${activeRound.round}`}
              initial={{ x: "100%" }}
              animate={{ x: "0%" }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black"
            >
              <video
                src={videoSrc}
                autoPlay
                muted
                playsInline
                preload="auto"
                onEnded={() => {
                  if (mountedRef.current) setTransitionRound(null);
                }}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ delay: 0.2, duration: 0.35 }}
                className="pointer-events-none absolute bottom-12 left-8 right-8 text-left text-white sm:left-14"
              >
                <p className="font-mono text-xs font-medium uppercase tracking-widest text-white/75">
                  Round 0{activeRound.round} of 04
                </p>
                <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-6xl">
                  {activeRound.title}
                </h2>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Frosted Light Floating Pill Bubble Dock */}
      <div className="fixed inset-x-0 bottom-7 z-30 flex justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={BLUR_FADE_TRANSITION}
          className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white/85 px-3 py-2 shadow-[0_18px_45px_-12px_rgba(17,24,39,0.22)] backdrop-blur-xl"
        >
          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() => {
              const next = !micOn;
              setMicOn(next);
              streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
            }}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              micOn ? "bg-[#F3F4F6] text-[#191919]" : "bg-[#EF4444] text-white"
            )}
            aria-label="Toggle mic"
          >
            {micOn ? <Mic className="h-[18px] w-[18px]" /> : <MicOff className="h-[18px] w-[18px]" />}
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() => setVoiceOutputOn((v) => !v)}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              voiceOutputOn ? "bg-[#F3F4F6] text-[#191919]" : "bg-[#191919] text-white"
            )}
            aria-label="Toggle AI voice"
          >
            {voiceOutputOn ? (
              <Volume2 className="h-[18px] w-[18px]" />
            ) : (
              <VolumeX className="h-[18px] w-[18px]" />
            )}
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() => {
              const next = !camOn;
              streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
              setCamOn(next);
              if (!next) issueWarning("warning_camera_off", "Camera turned off.");
            }}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              camOn ? "bg-[#F3F4F6] text-[#191919]" : "bg-[#EF4444] text-white"
            )}
            aria-label="Toggle camera"
          >
            {camOn ? (
              <Camera className="h-[18px] w-[18px]" />
            ) : (
              <CameraOff className="h-[18px] w-[18px]" />
            )}
          </motion.button>

          {visibleRoundTools.length > 0 && (
            <span className="mx-1 h-6 w-px bg-[#E5E7EB]" />
          )}

          {visibleRoundTools.includes("code") && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={() => setActiveDrawer((d) => (d === "code" ? "none" : "code"))}
              className={cn(
                "flex h-11 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors",
                activeDrawer === "code"
                  ? "bg-[#2383E2] text-white"
                  : "bg-[#F3F4F6] text-[#191919]"
              )}
            >
              <Code2 className="h-4 w-4" />
              <span className="hidden sm:inline">Code</span>
            </motion.button>
          )}

          {visibleRoundTools.includes("whiteboard") && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={() =>
                setActiveDrawer((d) => (d === "whiteboard" ? "none" : "whiteboard"))
              }
              className={cn(
                "flex h-11 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors",
                activeDrawer === "whiteboard"
                  ? "bg-[#2383E2] text-white"
                  : "bg-[#F3F4F6] text-[#191919]"
              )}
            >
              <PenTool className="h-4 w-4" />
              <span className="hidden sm:inline">Board</span>
            </motion.button>
          )}

          {WORKBENCH_LIST.filter((item) =>
            visibleRoundTools.includes(item.kind)
          ).map((item) => {
            const WbIcon = item.icon;
            const isOpen = activeDrawer === "workbench" && wbKind === item.kind;
            return (
              <motion.button
                key={item.kind}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() =>
                  isOpen
                    ? setActiveDrawer("none")
                    : void openWorkbench(item.kind)
                }
                className={cn(
                  "flex h-11 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors",
                  isOpen
                    ? "bg-[#111827] text-white"
                    : "bg-[#F3F4F6] text-[#191919]"
                )}
              >
                <WbIcon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </motion.button>
            );
          })}

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() =>
              setActiveDrawer((d) => (d === "settings" ? "none" : "settings"))
            }
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              activeDrawer === "settings"
                ? "bg-[#2383E2] text-white"
                : "bg-[#F3F4F6] text-[#4B5563]"
            )}
            aria-label="Settings"
          >
            <Settings className="h-[18px] w-[18px]" />
          </motion.button>
        </motion.div>
      </div>

      {/* Whiteboard & Polished Settings Drawer */}
      <AnimatePresence>
        {(activeDrawer === "whiteboard" ||
          activeDrawer === "settings" ||
          activeDrawer === "mcq" ||
          activeDrawer === "workbench") && (
          <motion.aside
            initial={BLUR_FADE_VARIANTS.initial}
            animate={BLUR_FADE_VARIANTS.animate}
            exit={BLUR_FADE_VARIANTS.exit}
            transition={BLUR_FADE_TRANSITION}
            className={cn(
              "fixed bottom-24 right-4 top-16 z-30 flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl",
              activeDrawer === "whiteboard"
                ? "w-[calc(100vw-2rem)] max-w-4xl"
                : activeDrawer === "mcq" || activeDrawer === "workbench"
                  ? "w-[calc(100vw-2rem)] max-w-2xl"
                  : "w-[calc(100vw-2rem)] max-w-sm"
            )}
          >
            {activeDrawer !== "workbench" && (
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-[#F7F6F3] px-4">
                <span className="text-xs font-semibold text-[#191919]">
                  {activeDrawer === "whiteboard"
                    ? "Whiteboard"
                    : activeDrawer === "mcq"
                      ? "Quick Concept Check"
                      : "Settings"}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDrawer("none")}
                  className="text-[#6B7280] hover:text-[#191919]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {activeDrawer === "workbench" && (
              <div className="min-h-0 flex-1">
                <RoleWorkbenchDrawer
                  kind={wbKind}
                  data={wbData}
                  loading={wbLoading}
                  onClose={() => setActiveDrawer("none")}
                  onSubmitToAi={(summary) => {
                    void askAi({ candidateMessage: summary });
                  }}
                />
              </div>
            )}

            {activeDrawer === "whiteboard" && (
              <div className="min-h-0 flex-1">
                <ExcalidrawPane
                  onBoardChange={setBoardSummary}
                  onAnalyzeBoard={handleEvaluateBoard}
                  analyzing={analyzingBoard}
                />
              </div>
            )}

            {activeDrawer === "mcq" && (
              <div className="min-h-0 flex-1">
                <McqDrawer
                  role={kit?.role ?? "Software Engineer"}
                  questions={mcqItems}
                  loading={mcqLoading}
                  onClose={() => setActiveDrawer("none")}
                  onComplete={(score, total) => {
                    void askAi({
                      candidateMessage: `I completed the quick MCQ concept check and scored ${score} out of ${total}. Let's continue.`,
                    });
                  }}
                />
              </div>
            )}

            {activeDrawer === "settings" && (
              <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm text-[#374151]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#191919]">Interrupt AI</p>
                    <p className="text-xs text-[#6B7280]">
                      Stop AI instantly when you speak
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={bargeInEnabled}
                    onChange={setBargeInEnabled}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#191919]">Auto-open tools</p>
                    <p className="text-xs text-[#6B7280]">
                      Open code or board when prompted
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={autoOpenTools}
                    onChange={setAutoOpenTools}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#191919]">Eye & gaze checks</p>
                    <p className="text-xs text-[#6B7280]">
                      Flag phone look-downs and exits
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={strictProctor}
                    onChange={setStrictProctor}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#191919]">
                    Voice speed ({ttsPace.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={0.85}
                    max={1.3}
                    step={0.05}
                    value={ttsPace}
                    onChange={(e) => setTtsPace(Number(e.target.value))}
                    className="mt-2 w-full accent-[#2383E2]"
                  />
                </div>

                <div className="relative">
                  <label className="block font-medium text-[#191919]">
                    Default code language
                  </label>
                  <button
                    type="button"
                    onClick={() => setLangMenuOpen((o) => !o)}
                    className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] px-3.5 py-2.5 text-xs font-medium text-[#191919] hover:border-[#2383E2]"
                  >
                    <span>{currentLangLabel}</span>
                    <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                  </button>
                  {langMenuOpen && (
                    <div className="mt-1 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-lg">
                      {LANGUAGES.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => handleLanguageChange(l.id)}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#191919] hover:bg-[#F3F4F6]"
                        >
                          <span>{l.label}</span>
                          {language === l.id && (
                            <Check className="h-3.5 w-3.5 text-[#2383E2]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F6F3] p-3.5 text-xs">
                  <p className="font-medium text-[#191919]">Session</p>
                  <p className="mt-1 text-[#6B7280]">
                    Round {activeRound.round}/4 · Voice: {activeRound.speaker}
                  </p>
                  <p className="text-[#6B7280]">
                    Warnings: {warnings}/{MAX_WARNINGS}
                  </p>
                </div>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

"use client";

/**
 * Client-side anti-cheat & integrity engine for Vellum's live interview room.
 * Runs 100% in-browser with zero server media overhead and strict cooldowns
 * to minimize false positives.
 */

export type ProctoringWarningType =
  | "warning_fullscreen"
  | "warning_tab_switch"
  | "warning_multi_display"
  | "warning_camera_off"
  | "warning_off_screen"
  | "warning_dual_voice"
  | "warning_multi_face"
  | "warning_gaze_away"
  | "warning_copy_paste"
  | "warning_devtools"
  | "warning_virtual_device"
  | "warning_screenshare_stopped"
  | "warning_typing_anomaly";

const VIRTUAL_CAM_RE =
  /\b(obs|virtual\s*cam|manycam|snap\s*camera|mmhmm|camtwist|xsplit|splitcam|youcam|droidcam|iriun|nvidia\s*broadcast)\b/i;

const VIRTUAL_MIC_RE =
  /\b(vb-?cable|virtual\s*cable|blackhole|stereo\s*mix|voicemeeter|soundflower|loopback|obs\s*audio)\b/i;

export function detectVirtualDevices(stream: MediaStream): Array<{
  kind: "camera" | "microphone";
  label: string;
}> {
  const flagged: Array<{ kind: "camera" | "microphone"; label: string }> = [];
  for (const track of stream.getVideoTracks()) {
    if (track.label && VIRTUAL_CAM_RE.test(track.label)) {
      flagged.push({ kind: "camera", label: track.label });
    }
  }
  for (const track of stream.getAudioTracks()) {
    if (track.label && VIRTUAL_MIC_RE.test(track.label)) {
      flagged.push({ kind: "microphone", label: track.label });
    }
  }
  return flagged;
}

/**
 * Dual-voice / second-speaker detector using AudioContext spectral centroid
 * variance and sudden pitch-band jumps during live speech.
 */
export class DualVoiceMonitor {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private baselineCentroid: number | null = null;
  private lastSampleTime = 0;
  private anomalyStreak = 0;
  private lastWarnAt = 0;
  private timer: number | null = null;

  start(
    stream: MediaStream,
    onDualVoice: (detail: string) => void
  ): void {
    this.stop();
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;

    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    try {
      const ctx = new AudioCtor();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser);

      this.ctx = ctx;
      this.analyser = analyser;
      this.data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      this.timer = window.setInterval(() => {
        if (!this.analyser || !this.data || !this.ctx) return;
        this.analyser.getByteFrequencyData(this.data);

        const nyquist = this.ctx.sampleRate / 2;
        const binHz = nyquist / this.data.length;

        let energy = 0;
        let weightedHz = 0;
        let lowBand = 0; // 85 - 260 Hz (lower male/fundamental voice)
        let midHighBand = 0; // 300 - 1100 Hz (higher/second voice harmonics)

        for (let i = 1; i < this.data.length; i++) {
          const hz = i * binHz;
          if (hz < 80 || hz > 3400) continue;
          const v = this.data[i];
          energy += v;
          weightedHz += v * hz;
          if (hz >= 85 && hz <= 260) lowBand += v;
          if (hz >= 300 && hz <= 1100) midHighBand += v;
        }

        // Ignore silence and very quiet room noise
        if (energy < 1400) {
          this.anomalyStreak = Math.max(0, this.anomalyStreak - 1);
          return;
        }

        const centroid = weightedHz / energy;
        const now = Date.now();

        if (this.baselineCentroid === null) {
          this.baselineCentroid = centroid;
          this.lastSampleTime = now;
          return;
        }

        const shift = Math.abs(centroid - this.baselineCentroid);
        const dualEnergyOverlap = lowBand > 520 && midHighBand > 1400;
        const rapidSwitch =
          now - this.lastSampleTime < 1400 && shift > 360 && dualEnergyOverlap;

        if (rapidSwitch) {
          this.anomalyStreak += 1;
        } else {
          this.anomalyStreak = Math.max(0, this.anomalyStreak - 1);
          // Gently adapt baseline to candidate's natural voice
          this.baselineCentroid = this.baselineCentroid * 0.92 + centroid * 0.08;
        }
        this.lastSampleTime = now;

        if (this.anomalyStreak >= 4 && now - this.lastWarnAt > 28000) {
          this.lastWarnAt = now;
          this.anomalyStreak = 0;
          onDualVoice(
            "Possible second voice detected nearby. Please ensure you are alone in the room."
          );
        }
      }, 320);
    } catch {
      this.stop();
    }
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.data = null;
    this.baselineCentroid = null;
    this.anomalyStreak = 0;
  }
}

interface Landmark {
  x: number;
  y: number;
  z?: number;
}

interface FaceLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => { faceLandmarks?: Landmark[][] };
  close?: () => void;
}

/**
 * Loads MediaPipe Face Landmarker dynamically from CDN (zero Next.js bundle bloat)
 * to provide real multi-face, no-face, head-pose gaze (phone/side monitor),
 * and horizontal reading-sweep detection.
 */
export class VisionProctorMonitor {
  private landmarker: FaceLandmarkerLike | null = null;
  private timer: number | null = null;
  private missingStreak = 0;
  private gazeStreak = 0;
  private multiFaceStreak = 0;
  private prevGazeX = 0.5;
  private prevDir = 0;
  private sweepTimestamps: number[] = [];
  private lastWarnMap: Record<string, number> = {};
  private disposed = false;

  private canWarn(key: string, cooldownMs: number): boolean {
    const now = Date.now();
    if (now - (this.lastWarnMap[key] || 0) < cooldownMs) return false;
    this.lastWarnMap[key] = now;
    return true;
  }

  async start(
    getVideo: () => HTMLVideoElement | null,
    onWarning: (type: ProctoringWarningType, detail: string) => void
  ): Promise<boolean> {
    this.disposed = false;
    try {
      const visionUrl =
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs";
      // Dynamic runtime import bypassing webpack bundling
      const mod = await (new Function("u", "return import(u)")(
        visionUrl
      ) as Promise<{
        FilesetResolver: {
          forVisionTasks: (baseUrl: string) => Promise<unknown>;
        };
        FaceLandmarker: {
          createFromOptions: (
            fileset: unknown,
            opts: Record<string, unknown>
          ) => Promise<FaceLandmarkerLike>;
        };
      }>);
      if (this.disposed) return false;

      const fileset = await mod.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
      );
      if (this.disposed) return false;

      this.landmarker = await mod.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        },
        runningMode: "VIDEO",
        numFaces: 3,
      });

      if (this.disposed) {
        this.landmarker?.close?.();
        this.landmarker = null;
        return false;
      }

      this.timer = window.setInterval(() => {
        const video = getVideo();
        if (!video || !this.landmarker || video.readyState < 2) return;

        try {
          const res = this.landmarker.detectForVideo(video, performance.now());
          const faces = res.faceLandmarks ?? [];

          // 1. Multi-face detection (second person in room)
          if (faces.length > 1) {
            this.multiFaceStreak += 1;
            if (this.multiFaceStreak >= 2 && this.canWarn("multi_face", 18000)) {
              this.multiFaceStreak = 0;
              onWarning(
                "warning_multi_face",
                `Multiple faces (${faces.length}) detected in camera frame.`
              );
            }
          } else {
            this.multiFaceStreak = 0;
          }

          // 2. Face missing from camera
          if (faces.length === 0) {
            this.missingStreak += 1;
            this.gazeStreak = 0;
            if (this.missingStreak >= 3 && this.canWarn("no_face", 15000)) {
              this.missingStreak = 0;
              onWarning(
                "warning_off_screen",
                "No face visible in camera. Please stay centered in frame."
              );
            }
            return;
          }

          this.missingStreak = 0;
          const lm = faces[0];
          const nose = lm[1];
          const leftEyeOuter = lm[33];
          const rightEyeOuter = lm[263];
          const chin = lm[152];
          const forehead = lm[10];

          if (!nose || !leftEyeOuter || !rightEyeOuter || !chin || !forehead) {
            return;
          }

          const eyeMidX = (leftEyeOuter.x + rightEyeOuter.x) / 2;
          const eyeMidY = (leftEyeOuter.y + rightEyeOuter.y) / 2;
          const faceWidth = Math.max(
            0.05,
            Math.abs(rightEyeOuter.x - leftEyeOuter.x)
          );
          const faceHeight = Math.max(0.05, Math.abs(chin.y - forehead.y));

          // Normalized head yaw (left/right) and pitch (down at phone / up)
          const yawOffset = (nose.x - eyeMidX) / faceWidth;
          const pitchRatio = (nose.y - eyeMidY) / faceHeight;

          const lookingSideways = Math.abs(yawOffset) > 0.24;
          const lookingDownPhone = pitchRatio > 0.37;

          if (lookingSideways || lookingDownPhone) {
            this.gazeStreak += 1;
            if (this.gazeStreak >= 3 && this.canWarn("gaze_away", 16000)) {
              this.gazeStreak = 0;
              onWarning(
                "warning_gaze_away",
                lookingDownPhone
                  ? "Sustained downward gaze detected (possible phone or notes)."
                  : "Sustained off-screen gaze detected. Please keep eyes on the interview."
              );
            }
          } else {
            this.gazeStreak = Math.max(0, this.gazeStreak - 1);
          }

          // 3. Horizontal reading-sweep detector (teleprompter / overlay reading)
          const deltaX = yawOffset - this.prevGazeX;
          this.prevGazeX = yawOffset;
          const now = Date.now();
          if (Math.abs(deltaX) > 0.045) {
            const dir = deltaX > 0 ? 1 : -1;
            if (this.prevDir !== 0 && dir !== this.prevDir) {
              this.sweepTimestamps.push(now);
            }
            this.prevDir = dir;
          }
          this.sweepTimestamps = this.sweepTimestamps.filter(
            (ts) => now - ts < 4500
          );
          if (
            this.sweepTimestamps.length >= 4 &&
            this.canWarn("reading_sweep", 30000)
          ) {
            this.sweepTimestamps = [];
            onWarning(
              "warning_gaze_away",
              "Repeated horizontal eye-sweep pattern detected (possible reading from another window)."
            );
          }
        } catch {
          // Ignore single frame errors
        }
      }, 1100);

      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    this.disposed = true;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.landmarker?.close?.();
    this.landmarker = null;
  }
}

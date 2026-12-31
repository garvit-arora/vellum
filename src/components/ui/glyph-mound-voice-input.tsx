"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react"
import { ArrowUp, Loader2, Mic, Square } from "lucide-react"

export type GlyphMoundVariant = "glyph" | "dots"

export interface GlyphMoundVoiceInputProps {
  variant?: GlyphMoundVariant
  value?: string
  onChange?: (value: string) => void
  onSubmit?: (text: string) => void
  placeholder?: string
  disabled?: boolean
  loading?: boolean
  height?: string | number
  className?: string
  autoFocus?: boolean
}

const hn = (a: number, b: number, c: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return s - Math.floor(s)
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

const TIER_FAINT = ".,:;~-=+'"
const TIER_LOW = "()/|1?ijltfrxvnuczj"
const TIER_MID = "JUYXCLQ0Zmwqpdbkhao"
const TIER_HIGH = "*#%&8$BMW@"

function pickChar(v: number) {
  const tier =
    v < 0.12 ? TIER_FAINT : v < 0.38 ? TIER_LOW : v < 0.62 ? TIER_MID : TIER_HIGH
  return tier[(Math.random() * tier.length) | 0]
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
}

export default function GlyphMoundVoiceInput({
  variant = "glyph",
  value,
  onChange,
  onSubmit,
  placeholder = "Ask Vellum AI anything...",
  disabled = false,
  loading = false,
  height = 122,
  className = "",
  autoFocus = false,
}: GlyphMoundVoiceInputProps) {
  const [internal, setInternal] = useState("")
  const text = value !== undefined ? value : internal
  const setText = useCallback(
    (next: string) => {
      if (value === undefined) setInternal(next)
      onChange?.(next)
    },
    [onChange, value]
  )

  const cardRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const mediaRecRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const [focused, setFocused] = useState(false)
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)

  const eng = useRef({
    clock: 0,
    energy: 0.22,
    targetEnergy: 0.22,
    lastKeyAt: -10,
    chars: [] as string[],
    sparks: [] as Spark[],
    loading: false,
    focused: false,
    listening: false,
    variant: "glyph" as GlyphMoundVariant,
    reduced: false,
  })

  useEffect(() => {
    eng.current.loading = loading || transcribing
  }, [loading, transcribing])

  useEffect(() => {
    eng.current.focused = focused
  }, [focused])

  useEffect(() => {
    eng.current.listening = listening
  }, [listening])

  useEffect(() => {
    eng.current.variant = variant
  }, [variant])

  const cleanupAudio = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    analyserRef.current = null
  }, [])

  const spawnBurst = useCallback((count = 10) => {
    const card = cardRef.current
    if (!card || eng.current.reduced) return
    const w = card.clientWidth
    const h = card.clientHeight
    const cx = w * (0.5 + (Math.random() - 0.5) * 0.34)
    for (let i = 0; i < count; i++) {
      eng.current.sparks.push({
        x: cx + (Math.random() - 0.5) * 80,
        y: h - 18 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 60,
        vy: -42 - Math.random() * 72,
        age: 0,
        life: 0.45 + Math.random() * 0.45,
        size: 1.4 + Math.random() * 1.1,
      })
    }
  }, [])

  const handleInputChange = (next: string) => {
    setMicError(null)
    setText(next)
    eng.current.lastKeyAt = eng.current.clock
    eng.current.energy = Math.min(1, eng.current.energy + 0.4)
    spawnBurst(9)
  }

  const toggleMic = async () => {
    setMicError(null)
    if (listening) {
      try {
        mediaRecRef.current?.stop()
      } catch {
        cleanupAudio()
        setListening(false)
      }
      return
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone not available in this browser.")
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // Connect live audio analyser so the glyph mound dances to your real voice
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (AudioCtor) {
        const ctx = new AudioCtor()
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        src.connect(analyser)
        audioCtxRef.current = ctx
        analyserRef.current = analyser
      }

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : ""
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      chunksRef.current = []
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      rec.onstop = async () => {
        setListening(false)
        cleanupAudio()
        const blob = new Blob(chunksRef.current, {
          type: mimeType || "audio/webm",
        })
        chunksRef.current = []
        if (blob.size < 200) return

        setTranscribing(true)
        try {
          const fd = new FormData()
          fd.append("file", blob, "voice-prompt.webm")
          const res = await fetch("/api/voice/stt", { method: "POST", body: fd })
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean
            transcript?: string
            data?: { transcript?: string }
            error?: string
          }
          const heard = (
            data.transcript ||
            data.data?.transcript ||
            ""
          ).trim()
          if (heard) {
            const combined = text.trim() ? `${text.trim()} ${heard}` : heard
            setText(combined)
            eng.current.lastKeyAt = eng.current.clock
            eng.current.energy = 1
            spawnBurst(20)
            inputRef.current?.focus()
          } else {
            setMicError(data.error || "Could not transcribe audio. Try again.")
          }
        } catch {
          setMicError("Voice transcription failed. Check connection.")
        } finally {
          setTranscribing(false)
        }
      }

      mediaRecRef.current = rec
      setListening(true)
      eng.current.energy = 0.85
      spawnBurst(14)
      rec.start()
    } catch {
      cleanupAudio()
      setListening(false)
      setMicError("Allow microphone access to use voice input.")
    }
  }

  const triggerSubmit = useCallback(() => {
    if (listening) {
      try {
        mediaRecRef.current?.stop()
      } catch {
        // Ignore
      }
      return
    }
    const cleaned = text.trim()
    if (!cleaned || disabled || loading || transcribing) return
    eng.current.energy = 1
    spawnBurst(26)
    onSubmit?.(cleaned)
  }, [disabled, listening, loading, onSubmit, spawnBurst, text, transcribing])

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      triggerSubmit()
    }
  }

  useEffect(() => {
    const card = cardRef.current
    const canvas = canvasRef.current
    if (!card || !canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const e = eng.current
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    e.reduced = mq.matches
    const onMq = () => (e.reduced = mq.matches)
    mq.addEventListener?.("change", onMq)

    let w = 0
    let h = 0
    let dpr = 1
    const resize = () => {
      const r = card.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = w + "px"
      canvas.style.height = h + "px"
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(card)

    const moundCentre = (t: number) =>
      w * (0.5 + 0.05 * Math.sin(t * 0.9) + 0.03 * Math.sin(t * 2.1 + 1))

    const shape = (x: number, t: number, still: boolean) => {
      const c = still ? w * 0.5 : moundCentre(t)
      const dx = Math.abs(x - c) / (w * 0.38)
      const tri = dx < 1 ? (1 - dx) ** 1.12 : 0
      const gau = Math.exp(-(((x - c) / (w * 0.18)) ** 2))
      const so = still ? w * 0.09 : w * 0.12 * Math.sin(t * 1.3 + 1)
      const sec = 0.3 * Math.exp(-(((x - c - so) / (w * 0.08)) ** 2))
      const loud = still
        ? 1
        : 0.72 +
          0.22 *
            (0.5 + 0.5 * Math.sin(t * 8.4)) *
            (0.5 + 0.5 * Math.sin(t * 2.9 + 1)) +
          0.09 * Math.sin(t * 11.4 + x * 0.03)
      return ((0.56 * tri + 0.44 * gau + sec) / 1.04) * loud
    }

    const freqData = new Uint8Array(64)
    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (document.hidden || w === 0) return

      e.clock += dt
      const t = e.clock
      const typingActive = t - e.lastKeyAt < 1.25

      if (e.listening && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData)
        let sum = 0
        for (let i = 0; i < freqData.length; i++) sum += freqData[i]
        const norm = Math.min(1, sum / (freqData.length * 85))
        e.targetEnergy = 0.42 + norm * 0.75
      } else if (e.listening) {
        e.targetEnergy = 0.95
      } else if (e.loading) {
        e.targetEnergy = 0.88
      } else if (typingActive) {
        e.targetEnergy = 0.95
      } else if (e.focused) {
        e.targetEnergy = 0.42
      } else {
        e.targetEnergy = 0.22
      }

      const rate = e.targetEnergy > e.energy ? 9.5 : 2.2
      e.energy += (e.targetEnergy - e.energy) * Math.min(1, dt * rate)
      const env = e.energy

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const base = h - 4
      const still = e.reduced
      const col = "244,244,244"

      if (e.variant === "glyph") {
        const cw = 5.4
        const rh = 7.4
        const cols = Math.floor((w - 16) / cw)
        const x0 = (w - cols * cw) / 2
        const rows = 10
        if (e.chars.length !== cols * rows) {
          e.chars = new Array(cols * rows).fill("")
        }
        ctx.font =
          "500 7.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        const c = still ? w * 0.5 : moundCentre(t)

        for (let ci = 0; ci < cols; ci++) {
          const x = x0 + (ci + 0.5) * cw
          const hp = env * 58 * shape(x, t, still)
          const floor = env * Math.exp(-(((x - c) / (w * 0.37)) ** 8))
          for (let r = 0; r < rows; r++) {
            const yc = r * rh + rh / 2
            const d = hp - yc
            let lv = d > 0 ? clamp01(d / (26 * Math.max(0.45, env)) + 0.28) : -1
            if (r === 0 && floor > 0.14) lv = Math.max(lv, 0.18 + 0.3 * floor)

            let alpha: number
            if (lv < 0) {
              if (d < -12 || still || Math.abs(x - c) > w * 0.38) continue
              const idx = ci * rows + r
              const seed =
                Math.sin(idx * 12.9898 + Math.floor(t * 9) * 78.233) * 43758.5453
              if (seed - Math.floor(seed) > 0.1 * env) continue
              lv = 0.05
              alpha = 0.32 * env
            } else {
              const n = still ? 0.7 : hn(ci, r, Math.floor(t * 12))
              if (r > 0 && n < 0.1 * (1 - lv)) continue
              lv = clamp01(lv * (0.72 + 0.45 * n))
              alpha = (0.18 + 0.72 * lv) * Math.min(1, env * 2.4)
            }
            const idx = ci * rows + r
            if (!e.chars[idx] || (!still && Math.random() < 0.28)) {
              e.chars[idx] = pickChar(lv)
            }
            ctx.fillStyle = `rgba(${col},${alpha.toFixed(3)})`
            ctx.fillText(e.chars[idx], x, base - yc + 2)
          }
        }
      }

      if (!still && e.sparks.length > 0) {
        const keep: Spark[] = []
        for (const s of e.sparks) {
          s.age += dt
          if (s.age >= s.life) continue
          s.x += s.vx * dt
          s.y += s.vy * dt
          s.vy += 40 * dt
          const alpha = (1 - s.age / s.life) * 0.9
          ctx.fillStyle = `rgba(${col},${alpha.toFixed(3)})`
          ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
          keep.push(s)
        }
        e.sparks = keep
      }

      if ("filter" in ctx) {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalCompositeOperation = "lighter"
        ctx.globalAlpha = 0.56
        ctx.filter = `blur(${(2.6 * dpr).toFixed(1)}px)`
        ctx.drawImage(canvas, 0, 0)
        ctx.restore()
      }
    }

    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      cleanupAudio()
      mq.removeEventListener?.("change", onMq)
    }
  }, [cleanupAudio])

  return (
    <div
      className={`relative w-full ${className}`}
      style={
        {
          "--color-background": "#0b0b0b",
          "--color-foreground": "#f4f4f4",
          "--color-muted-foreground": "#8a8a8a",
          colorScheme: "dark",
        } as CSSProperties
      }
    >
      <div
        ref={cardRef}
        onClick={() => inputRef.current?.focus()}
        className="relative w-full cursor-text overflow-hidden transition-shadow duration-300"
        style={{
          minHeight: height,
          color: "#f4f4f4",
          borderRadius: 22,
          background: "#111111",
          boxShadow:
            focused || listening
              ? "inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.22), 0 22px 48px -16px rgba(0,0,0,0.5)"
              : "inset 0 1px 0 rgba(255,255,255,0.07), 0 0 0 1px rgba(255,255,255,0.08), 0 18px 40px -16px rgba(0,0,0,0.42)",
        }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden
          className="pointer-events-none absolute inset-0"
        />

        <div className="relative z-10 flex h-full min-h-[inherit] flex-col justify-between px-6 pb-4 pt-4">
          <textarea
            ref={inputRef}
            rows={2}
            value={text}
            autoFocus={autoFocus}
            disabled={disabled || transcribing}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              listening
                ? "Listening… click stop when done"
                : transcribing
                  ? "Transcribing voice…"
                  : placeholder
            }
            className="w-full resize-none bg-transparent pr-24 text-[15px] leading-relaxed text-[#f4f4f4] placeholder:text-[#8a8a8a] focus:outline-none disabled:opacity-60"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-[11.5px] text-red-300">
              {micError || ""}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void toggleMic()
                }}
                disabled={transcribing}
                aria-label={listening ? "Stop voice input" : "Start voice input"}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-95 disabled:opacity-40 ${
                  listening
                    ? "bg-[#f4f4f4] text-[#111111]"
                    : "bg-white/12 text-[#f4f4f4] hover:bg-white/20"
                }`}
              >
                {transcribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : listening ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  triggerSubmit()
                }}
                disabled={!text.trim() || disabled || loading || transcribing}
                aria-label="Send prompt"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f4f4f4] text-[#111111] transition-all hover:scale-105 active:scale-95 disabled:opacity-30 disabled:hover:scale-100"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

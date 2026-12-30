"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

export interface LiquidDragItem {
  title: string;
  subtitle?: string;
  background?: string;
  color?: string;
}

const DEFAULT_ITEMS: LiquidDragItem[] = [
  { title: "Round 1 · Intro", subtitle: "Story & background", background: "#dbeafe", color: "#1e3a8a" },
  { title: "Round 2 · DSA", subtitle: "Problem solving", background: "#ede9fe", color: "#4c1d95" },
  { title: "Round 3 · Design", subtitle: "Architecture & scale", background: "#d1fae5", color: "#064e3b" },
  { title: "Round 4 · Bar Raiser", subtitle: "AI & judgment", background: "#ffedd5", color: "#7c2d12" },
];

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D titleA, titleB;
uniform vec3 bgA, bgB;
uniform float aspect, progress, velocity, pointerY;

float bell(float x) { return exp(-x * x); }

vec3 sampleFit(sampler2D tex, vec2 p, float split, vec3 base) {
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return base;
  vec4 c = texture(tex, p);
  if (split < 0.00005) return c.rgb + base * (1.0 - c.a);
  vec4 r = texture(tex, clamp(p - vec2(split, 0.0), 0.0, 1.0));
  vec4 b = texture(tex, clamp(p + vec2(split, 0.0), 0.0, 1.0));
  return vec3(r.r, c.g, b.b) + base * (1.0 - vec3(r.a, c.a, b.a));
}

vec3 slide(vec2 p, float offset, vec3 bg, sampler2D tex, float split) {
  vec2 light = (p - vec2(0.5 - offset * 0.2, 0.35)) * vec2(aspect, 1.0);
  vec3 color = bg + 0.08 * exp(-2.2 * dot(light, light));
  // Centered safe box so text NEVER clips or smears at edges
  vec2 box = vec2(0.86, 0.42);
  vec2 q = (p - vec2(0.5 - offset * 0.14, 0.5)) / box + 0.5;
  return sampleFit(tex, q, split, color);
}

void main() {
  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.12 - 1.24 * progress + amount * (curl + 0.03 * speed - 0.16 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.14 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 0.9 * lens - 0.003 * sin(x * 48.0) * band + 0.01 * speed * band) * amount;
  p.y += (y * 0.018 * lens + 0.01 * sin(uv.y * 7.5 + x * 21.0) * band) * amount;
  float split = (0.005 * lens + 0.0015 * band) * amount;
  float mixEdge = smoothstep(-0.016, 0.016, d);
  vec3 color;
  if (mixEdge < 1.0) color = slide(p, progress, bgA, titleA, split);
  if (mixEdge > 0.0) {
    vec3 other = slide(p, progress - 1.0, bgB, titleB, split);
    color = mixEdge == 1.0 ? other : mix(color, other, mixEdge);
  }
  float ridge = x + 0.02 * cos(uv.y * 6.28) + 0.008;
  float gleam = 0.16 * bell(ridge * 58.0) + 0.08 * bell(ridge * 30.0);
  color += amount * (gleam * (1.0 - color * 0.58) + 0.09 * band * (0.55 - color));
  fragColor = vec4(color, 1.0);
}`;

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export default function LiquidDrag({
  items = DEFAULT_ITEMS,
  fromIndex = 0,
  toIndex = 1,
  duration = 1.05,
  className = "",
  style,
}: {
  items?: LiquidDragItem[];
  fromIndex?: number;
  toIndex?: number;
  duration?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  const surface = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = root.current;
    const canvas = surface.current;
    if (!host || !canvas || items.length < 2) return;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      depth: false,
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setFallback(true);
      return;
    }
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const sh = gl.createShader(type);
      if (!sh) continue;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setFallback(true);
      return;
    }
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "titleA"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "titleB"), 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const uniforms = {
      aspect: gl.getUniformLocation(program, "aspect"),
      progress: gl.getUniformLocation(program, "progress"),
      velocity: gl.getUniformLocation(program, "velocity"),
      pointerY: gl.getUniformLocation(program, "pointerY"),
      bgA: gl.getUniformLocation(program, "bgA"),
      bgB: gl.getUniformLocation(program, "bgB"),
    };

    const buffer = document.createElement("canvas");
    const ctx = buffer.getContext("2d");
    const swatch = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx || !swatch) return;
    swatch.canvas.width = swatch.canvas.height = 1;

    const makeSlide = (item: LiquidDragItem) => {
      const tex = gl.createTexture();
      buffer.width = 1600;
      buffer.height = 520;
      ctx.clearRect(0, 0, buffer.width, buffer.height);

      swatch.fillStyle = item.background || "#dbeafe";
      swatch.fillRect(0, 0, 1, 1);
      const rgb = Array.from(swatch.getImageData(0, 0, 1, 1).data.slice(0, 3)).map(
        (v) => v / 255
      );

      // Dynamically fit font so title NEVER clips or smears at edges!
      const maxWidth = buffer.width * 0.84;
      let fontSize = 112;
      ctx.font = `600 ${fontSize}px "Space Grotesk", "Helvetica Neue", Arial, sans-serif`;
      while (ctx.measureText(item.title).width > maxWidth && fontSize > 42) {
        fontSize -= 4;
        ctx.font = `600 ${fontSize}px "Space Grotesk", "Helvetica Neue", Arial, sans-serif`;
      }

      ctx.fillStyle = item.color || "#171923";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.title, buffer.width / 2, item.subtitle ? 220 : 260);

      if (item.subtitle) {
        ctx.font = `400 38px "Inter", "Helvetica Neue", Arial, sans-serif`;
        ctx.globalAlpha = 0.72;
        ctx.fillText(item.subtitle, buffer.width / 2, 325);
        ctx.globalAlpha = 1;
      }

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);

      return { tex, rgb };
    };

    const a = makeSlide(items[clamp(fromIndex, 0, items.length - 1)]);
    const b = makeSlide(items[clamp(toIndex, 0, items.length - 1)]);
    const start = performance.now();
    const lengthMs = Math.max(300, duration * 1000);
    let raf = 0;

    const tick = (now: number) => {
      const t = clamp((now - start) / lengthMs, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const speed = Math.sin(t * Math.PI) * 2.1;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform3fv(uniforms.bgA, a.rgb);
      gl.uniform3fv(uniforms.bgB, b.rgb);
      gl.uniform1f(uniforms.aspect, w / h);
      gl.uniform1f(uniforms.progress, ease);
      gl.uniform1f(uniforms.velocity, speed);
      gl.uniform1f(uniforms.pointerY, 0.5);
      gl.viewport(0, 0, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      gl.deleteTexture(a.tex);
      gl.deleteTexture(b.tex);
      gl.deleteProgram(program);
    };
  }, [items, fromIndex, toIndex, duration]);

  const target = items[clamp(toIndex, 0, items.length - 1)] ?? items[0];

  return (
    <div
      ref={root}
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{ background: target.background || "#dbeafe", ...style }}
    >
      <canvas
        ref={surface}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ visibility: fallback ? "hidden" : "visible" }}
      />
      {fallback && (
        <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
          <p
            className="font-display text-5xl font-semibold"
            style={{ color: target.color || "#171923" }}
          >
            {target.title}
          </p>
          {target.subtitle && (
            <p className="mt-2 text-lg opacity-75" style={{ color: target.color }}>
              {target.subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

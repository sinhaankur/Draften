/**
 * export — take a Clip out of Draften as real, usable motion code.
 *
 * "Designs in your repo" extends to motion: an animation authored on the canvas
 * should leave as something a developer can paste. We emit three targets from one
 * Clip by SAMPLING it at N evenly-spaced steps (which handles keyframe AND
 * oscillator tracks uniformly, and bakes the house ease into the values):
 *   • CSS      — @keyframes + an animation shorthand
 *   • Framer   — a <motion.div> with keyframe arrays + times + transition
 *   • Lottie   — a minimal valid Bodymovin JSON (transform keyframes)
 *
 * Transform channels (x/y/scale/rotate/opacity) export everywhere. Shader uniforms
 * (`u:*`) are canvas-only, so they're skipped with a note — CSS/Framer/Lottie have
 * no concept of them.
 */

import type { Clip, AnimState, Channel } from "./clip";
import { sampleClip } from "./clip";

/** How finely to sample. 24 steps reproduces eased/oscillating motion smoothly. */
const DEFAULT_STEPS = 24;

const TRANSFORM_CHANNELS: Channel[] = ["x", "y", "scale", "rotate", "opacity"];

/** Which transform channels this clip actually animates (ignores u:* uniforms). */
function animatedChannels(clip: Clip): Channel[] {
  const set = new Set(clip.tracks.map((t) => t.channel));
  return TRANSFORM_CHANNELS.filter((c) => set.has(c));
}

/** Sample the clip at `steps`+1 points (0..1 inclusive) → [{p, state}]. */
function sampleFrames(clip: Clip, steps = DEFAULT_STEPS): Array<{ p: number; st: AnimState }> {
  const out: Array<{ p: number; st: AnimState }> = [];
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    out.push({ p, st: sampleClip(clip, p * clip.durationMs) });
  }
  return out;
}

/** Build the CSS `transform` value for a sampled state (omit identity parts). */
function transformOf(st: AnimState): string {
  const parts: string[] = [];
  if (st.x != null || st.y != null) parts.push(`translate(${round(st.x ?? 0)}px, ${round(st.y ?? 0)}px)`);
  if (st.rotate != null) parts.push(`rotate(${round(st.rotate)}deg)`);
  if (st.scale != null) parts.push(`scale(${round(st.scale, 4)})`);
  return parts.join(" ");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "anim";
function round(n: number, dp = 2): number { const f = 10 ** dp; return Math.round(n * f) / f; }

// ── CSS ──────────────────────────────────────────────────────────────────────

/** Emit `@keyframes` + a `.class { animation: … }` rule for the clip. */
export function toCss(clip: Clip, steps = DEFAULT_STEPS): string {
  const name = slug(clip.name);
  const frames = sampleFrames(clip, steps);
  const chans = animatedChannels(clip);
  const uniformNote = clip.tracks.some((t) => String(t.channel).startsWith("u:"))
    ? `/* note: shader uniforms (fire/halo) are canvas-only and omitted in CSS */\n` : "";

  const body = frames.map(({ p, st }) => {
    const decls: string[] = [];
    const tf = transformOf(st);
    if (tf) decls.push(`transform: ${tf};`);
    if (st.opacity != null) decls.push(`opacity: ${round((st.opacity) / 100, 3)};`);
    return `  ${round(p * 100, 2)}% { ${decls.join(" ")} }`;
  }).join("\n");

  const iter = clip.loop ? "infinite" : "1";
  const fill = clip.loop ? "" : " forwards";
  // we baked easing into the sampled values, so the timing function is linear
  const anim = `${name} ${round(clip.durationMs / 1000, 3)}s linear ${iter}${fill}`;
  void chans;
  return `${uniformNote}@keyframes ${name} {\n${body}\n}\n\n.${name} {\n  animation: ${anim};\n}`;
}

// ── Framer Motion ─────────────────────────────────────────────────────────────

/** Emit a Framer Motion snippet: `animate` keyframe arrays + `transition` times. */
export function toFramer(clip: Clip, steps = DEFAULT_STEPS): string {
  const frames = sampleFrames(clip, steps);
  const chans = animatedChannels(clip);
  if (chans.length === 0) return `// This clip has no transform channels to export (shader-only).`;

  // Framer keyframes: each prop is an array of values; `times` aligns them 0..1.
  const animate: Record<string, number[]> = {};
  for (const c of chans) {
    const key = c === "rotate" ? "rotate" : c === "scale" ? "scale" : c === "x" ? "x" : c === "y" ? "y" : "opacity";
    animate[key] = frames.map(({ st }) => {
      if (c === "opacity") return round((st.opacity ?? 100) / 100, 3);
      return round(st[c] ?? (c === "scale" ? 1 : 0), 4);
    });
  }
  const times = frames.map(({ p }) => round(p, 4));

  const animateStr = Object.entries(animate)
    .map(([k, v]) => `        ${k}: [${v.join(", ")}]`).join(",\n");

  const transition =
    `        duration: ${round(clip.durationMs / 1000, 3)},\n` +
    `        times: [${times.join(", ")}],\n` +
    `        ease: "linear",` + // easing is baked into the sampled values
    (clip.loop ? `\n        repeat: Infinity,` : "");

  return (
`import { motion } from "framer-motion";

export function Animated({ children }: { children?: React.ReactNode }) {
  return (
    <motion.div
      animate={{
${animateStr}
      }}
      transition={{
${transition}
      }}
    >
      {children}
    </motion.div>
  );
}`
  );
}

// ── Lottie (Bodymovin) ────────────────────────────────────────────────────────

/**
 * Bake the clip into a minimal, valid Lottie animation. One solid layer whose
 * transform (position / scale / rotation / opacity) is keyframed from the samples.
 * Validates against the same structural check used to import Lottie (isLottie).
 */
export function toLottie(clip: Clip, size = { w: 200, h: 200 }, steps = DEFAULT_STEPS): object {
  const fr = 60; // frames per second
  const op = Math.max(1, Math.round((clip.durationMs / 1000) * fr)); // out point
  const frames = sampleFrames(clip, steps);
  const cx = size.w / 2, cy = size.h / 2;

  // Build keyframe lists for each transform property.
  const kf = (valueAt: (st: AnimState) => number[]) =>
    frames.map(({ p, st }, i) => {
      const t = round(p * op, 3);
      const base: Record<string, unknown> = { t, s: valueAt(st) };
      if (i < frames.length - 1) { base.i = { x: [1], y: [1] }; base.o = { x: [0], y: [0] }; } // linear (values pre-eased)
      return base;
    });

  const layer = {
    ddd: 0, ind: 1, ty: 4, nm: clip.name, sr: 1,
    ks: {
      o: { a: 1, k: kf((st) => [st.opacity ?? 100]) },                      // opacity 0..100
      r: { a: 1, k: kf((st) => [st.rotate ?? 0]) },                         // rotation deg
      p: { a: 1, k: kf((st) => [cx + (st.x ?? 0), cy + (st.y ?? 0), 0]) },  // position
      a: { a: 0, k: [cx, cy, 0] },                                          // anchor = center
      s: { a: 1, k: kf((st) => { const s = (st.scale ?? 1) * 100; return [s, s, 100]; }) }, // scale %
    },
    ao: 0,
    shapes: [{
      ty: "rc", // a rounded rect so the layer is visible
      d: 1, s: { a: 0, k: [size.w * 0.6, size.h * 0.6] }, p: { a: 0, k: [cx, cy] }, r: { a: 0, k: 8 }, nm: "rect",
    }],
    ip: 0, op, st: 0, bm: 0,
  };

  return {
    v: "5.7.0", fr, ip: 0, op, w: size.w, h: size.h, nm: clip.name, ddd: 0,
    assets: [], layers: [layer],
  };
}

/** Pretty JSON for download/copy. */
export function toLottieString(clip: Clip, size?: { w: number; h: number }, steps?: number): string {
  return JSON.stringify(toLottie(clip, size, steps), null, 2);
}

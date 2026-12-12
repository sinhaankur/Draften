/**
 * The animation model — a Clip is a looping timeline of Tracks, each a pure
 * function of loop phase. Sampling a clip at a time yields the animated props.
 *
 * This is the pure core (no React/DOM/canvas): it's the same role `model/node.ts`
 * plays for geometry. Overlays and the inspector consume `sampleClip`; this file
 * depends only on `ui/motion` for the house ease curve. See ./README.md.
 */

import { EASE } from "../ui/motion";

// ── eases ────────────────────────────────────────────────────────────────────

/** Named easing. `house` is sinhaankur.com's curve (from ui/motion EASE). */
export type EaseName = "house" | "linear" | "in" | "out" | "inOut";

export type Cubic = readonly [number, number, number, number];

/** An ease is a named preset OR a custom cubic-bezier (the graph editor writes these). */
export type Ease = EaseName | { cubic: Cubic };

const CUBICS: Record<Exclude<EaseName, "linear">, Cubic> = {
  house: EASE,
  in: [0.4, 0, 1, 1],
  out: [0, 0, 0.2, 1],
  inOut: [0.4, 0, 0.2, 1],
};

/** The control points behind an ease — for the graph editor to draw/edit handles. */
export function easeCubic(e: Ease | undefined): Cubic {
  if (!e || e === "house") return CUBICS.house;
  if (e === "linear") return [0, 0, 1, 1];
  if (typeof e === "object") return e.cubic;
  return CUBICS[e];
}

/**
 * Evaluate an ease at t∈[0,1]. Accepts a named ease or a custom cubic. Solves
 * x(t)=t for the bezier's param via a few Newton iterations (standard CSS
 * timing-function approach).
 */
export function ease(e: Ease, t: number): number {
  const x = clamp01(t);
  if (e === "linear") return x;
  const [x1, y1, x2, y2] = easeCubic(e);
  // find parameter u such that bezierX(u) = x, then return bezierY(u)
  let u = x;
  for (let i = 0; i < 5; i++) {
    const cx = bezier(u, x1, x2) - x;
    const dx = bezierDeriv(u, x1, x2);
    if (Math.abs(dx) < 1e-6) break;
    u = clamp01(u - cx / dx);
  }
  return bezier(u, y1, y2);
}

function bezier(u: number, a: number, b: number): number {
  const v = 1 - u;
  // P0=0, P1=a, P2=b, P3=1
  return 3 * v * v * u * a + 3 * v * u * u * b + u * u * u;
}
function bezierDeriv(u: number, a: number, b: number): number {
  const v = 1 - u;
  return 3 * v * v * a + 6 * v * u * (b - a) + 3 * u * u * (1 - b);
}

// ── tracks ───────────────────────────────────────────────────────────────────

/** Transform channels every node understands, plus free-form shader uniforms. */
export type Channel = "opacity" | "x" | "y" | "scale" | "rotate" | `u:${string}`;

/** A keyframe at loop position `at`∈[0,1]; `ease` governs the segment AFTER it. */
export interface Keyframe {
  at: number;
  value: number;
  ease?: Ease;
}

/** Closed-form loop shapes — seamless for free (great for breathe/flicker). */
export type OscShape = "sine" | "pulse" | "drift";

export type Track =
  | {
      channel: Channel;
      kind: "keys";
      /** keyframes; need not be sorted — sampler sorts. First/last wrap for loop. */
      keys: Keyframe[];
    }
  | {
      channel: Channel;
      kind: "osc";
      shape: OscShape;
      /** output = center ± amplitude */
      center: number;
      amplitude: number;
      /** whole cycles per loop keeps the seam seamless (use integers to loop). */
      cycles: number;
      /** phase offset in turns (0..1) */
      offset?: number;
    };

/** A clip: a named timeline a node carries (customData.anim). */
export interface Clip {
  name: string;
  durationMs: number;
  loop: boolean;
  tracks: Track[];
}

/** Resolved animated state at a moment: channel → number. */
export type AnimState = Partial<Record<Channel, number>>;

// ── sampling ─────────────────────────────────────────────────────────────────

/** Loop phase p∈[0,1) for a time, given a duration. One-shot clamps at the end. */
export function phaseAt(clip: Clip, tMs: number): number {
  const d = Math.max(1, clip.durationMs);
  if (!clip.loop) return clamp01(tMs / d);
  const p = (tMs % d) / d;
  return p < 0 ? p + 1 : p;
}

/** Sample every track at time `tMs` → the node's animated props. Pure. */
export function sampleClip(clip: Clip, tMs: number): AnimState {
  const p = phaseAt(clip, tMs);
  const out: AnimState = {};
  for (const tr of clip.tracks) out[tr.channel] = sampleTrack(tr, p);
  return out;
}

const TAU = Math.PI * 2;

/** Sample one track at loop phase p∈[0,1]. */
export function sampleTrack(tr: Track, p: number): number {
  if (tr.kind === "osc") {
    const ph = (p + (tr.offset ?? 0)) * tr.cycles;
    switch (tr.shape) {
      case "sine": // smooth, symmetric
        return tr.center + tr.amplitude * Math.sin(ph * TAU);
      case "pulse": // 0→up→0 once per cycle (always ≥ center)
        return tr.center + tr.amplitude * (0.5 - 0.5 * Math.cos(ph * TAU));
      case "drift": // triangle-ish rise then reset — seamless if cycles is whole
        return tr.center + tr.amplitude * (2 * Math.abs(frac(ph) - 0.5) - 0.5) * 2;
    }
  }
  return sampleKeys(tr.keys, p);
}

/**
 * Interpolate keyframes around loop phase p. Wraps: the segment after the last
 * key runs back to the first (so a loop is continuous). Ease belongs to the key
 * that STARTS the segment.
 */
export function sampleKeys(keys: Keyframe[], p: number): number {
  if (keys.length === 0) return 0;
  if (keys.length === 1) return keys[0].value;
  const ks = [...keys].sort((a, b) => a.at - b.at);
  // before first / after last → the wrap segment (last → first across the seam)
  const first = ks[0], last = ks[ks.length - 1];
  if (p < first.at || p >= last.at) {
    const span = 1 - last.at + first.at; // wrap distance across the seam
    const into = p >= last.at ? p - last.at : 1 - last.at + p;
    const t = span <= 0 ? 0 : ease(last.ease ?? "house", into / span);
    return lerp(last.value, first.value, t);
  }
  // find the bracketing pair
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1];
    if (p >= a.at && p < b.at) {
      const t = ease(a.ease ?? "house", (p - a.at) / (b.at - a.at));
      return lerp(a.value, b.value, t);
    }
  }
  return last.value;
}

// ── utils ────────────────────────────────────────────────────────────────────

function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function frac(x: number): number { return x - Math.floor(x); }

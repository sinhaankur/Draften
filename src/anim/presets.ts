/**
 * Clip presets — ready-made motion a skill or the inspector can drop onto a node.
 *
 * These encode the "motion follows meaning" recipes from the living-image skill
 * as concrete Clips: a living image breathes via a slow halo pulse + a fire
 * intensity oscillation + a gentle camera push-in, all phased to whole cycles so
 * the loop is seamless. The WebGL overlay reads the `u:*` uniforms; `scale`
 * drives the push-in.
 */

import type { Clip } from "./clip";

/** Tunables surfaced to the UI (the Framer-style controls). */
export interface LivingImageOptions {
  /** loop length; longer = calmer, harder to catch repeating */
  durationMs?: number;
  /** 0..1 — overall fire energy (maps to shader uniform) */
  intensity?: number;
  /** camera push-in amount (0 = none) */
  pushIn?: number;
}

/**
 * The default "living image" fire clip. Mirrors the standalone shader's motion:
 *   - u:fire       oscillates around `intensity` (flicker/energy envelope)
 *   - u:halo       one slow pulse per loop (the radiance breathing)
 *   - scale        a single eased push-in and back (camera parallax)
 * All osc `cycles` are whole numbers → seamless seam by construction.
 */
export function livingImageClip(opts: LivingImageOptions = {}): Clip {
  const intensity = clamp01(opts.intensity ?? 0.7);
  const pushIn = Math.max(0, opts.pushIn ?? 0.03);
  return {
    name: "Living image · fire",
    durationMs: opts.durationMs ?? 10_000,
    loop: true,
    tracks: [
      // fire energy envelope — a gentle swell, 2 cycles per loop
      { channel: "u:fire", kind: "osc", shape: "sine", center: intensity, amplitude: 0.12, cycles: 2 },
      // halo radiance — one calm pulse per loop
      { channel: "u:halo", kind: "osc", shape: "pulse", center: 0.5, amplitude: 0.5, cycles: 1 },
      // camera push-in — swell to 1+pushIn and settle, once per loop
      { channel: "scale", kind: "osc", shape: "pulse", center: 1 + pushIn / 2, amplitude: pushIn / 2, cycles: 1 },
    ],
  };
}

// ── UI micro-animations (Framer-Motion-style, for canvas nodes) ──────────────

/** The catalogue of named micro-animations the inspector/skill can attach. */
export type MotionPreset = "attention" | "float" | "pulse" | "fadeInUp" | "spin" | "bounce";

export const MOTION_PRESETS: { id: MotionPreset; label: string; hint: string }[] = [
  { id: "attention", label: "Attention", hint: "A one-shot scale nudge" },
  { id: "float", label: "Float", hint: "Gentle up-and-down drift" },
  { id: "pulse", label: "Pulse", hint: "Soft breathing scale" },
  { id: "fadeInUp", label: "Fade in up", hint: "Rise + fade in once" },
  { id: "spin", label: "Spin", hint: "Continuous rotation" },
  { id: "bounce", label: "Bounce", hint: "Springy vertical bounce" },
];

/** Build a micro-animation clip by name. Loop presets are seamless by construction. */
export function motionClip(preset: MotionPreset, durationMs?: number): Clip {
  switch (preset) {
    case "attention":
      return { name: "Attention", durationMs: durationMs ?? 600, loop: false, tracks: [
        { channel: "scale", kind: "keys", keys: [
          { at: 0, value: 1, ease: "out" }, { at: 0.4, value: 1.06, ease: "inOut" }, { at: 1, value: 1 },
        ] },
      ] };
    case "float":
      return { name: "Float", durationMs: durationMs ?? 3000, loop: true, tracks: [
        { channel: "y", kind: "osc", shape: "sine", center: 0, amplitude: 6, cycles: 1 },
      ] };
    case "pulse":
      return { name: "Pulse", durationMs: durationMs ?? 1600, loop: true, tracks: [
        { channel: "scale", kind: "osc", shape: "sine", center: 1, amplitude: 0.03, cycles: 1 },
      ] };
    case "fadeInUp":
      return { name: "Fade in up", durationMs: durationMs ?? 700, loop: false, tracks: [
        { channel: "opacity", kind: "keys", keys: [{ at: 0, value: 0, ease: "out" }, { at: 1, value: 100 }] },
        { channel: "y", kind: "keys", keys: [{ at: 0, value: 16, ease: "out" }, { at: 1, value: 0 }] },
      ] };
    case "spin":
      return { name: "Spin", durationMs: durationMs ?? 4000, loop: true, tracks: [
        // 0 → 360° linearly, wraps seamlessly (the keyframe sampler loops last→first)
        { channel: "rotate", kind: "keys", keys: [{ at: 0, value: 0, ease: "linear" }, { at: 0.999, value: 359.64, ease: "linear" }] },
      ] };
    case "bounce":
      return { name: "Bounce", durationMs: durationMs ?? 1200, loop: true, tracks: [
        { channel: "y", kind: "keys", keys: [
          { at: 0, value: 0, ease: "out" }, { at: 0.5, value: -14, ease: "in" }, { at: 1, value: 0 },
        ] },
      ] };
  }
}

/** Back-compat alias — the original one-shot attention nudge. */
export function attentionPulse(durationMs = 600): Clip { return motionClip("attention", durationMs); }

function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }

/**
 * Motion — micro-animations (Framer-Motion-style) for ordinary canvas nodes.
 *
 * Where living-image animates an image via a WebGL overlay, motion animates a
 * node's OWN geometry: position (x/y), rotation and opacity, plus a visual scale.
 * A node carries its animation in `customData.motion` (an anim/ Clip); the runner
 * (ui/MotionRunner) samples the clip each frame and writes the animated transform
 * onto the live Excalidraw element — with captureUpdate:"NEVER" so playback never
 * pollutes undo history. The node's resting values are the clip's baseline.
 *
 * This module is the pure part: the meta type + the helper that turns a sampled
 * AnimState into an element patch relative to a stored base transform.
 */

import type { Clip, AnimState } from "../anim/clip";
import { sampleClip } from "../anim/clip";
import type { MotionPreset } from "../anim/presets";
import { motionClip } from "../anim/presets";

/** What a node carries to be animated. `base` captures the resting transform so
 *  offsets are applied relative to where the node actually sits. */
export type MotionMeta = {
  preset: MotionPreset;
  name: string;
  clip: Clip;
  playing: boolean;
  /** resting transform, captured when motion is attached (animation is relative). */
  base: { x: number; y: number; angle: number; opacity: number };
};

/** Build motion meta for a node, capturing its current transform as the baseline. */
export function makeMotionMeta(
  preset: MotionPreset,
  base: { x: number; y: number; angle: number; opacity: number },
  durationMs?: number,
): MotionMeta {
  const clip = motionClip(preset, durationMs);
  return { preset, name: clip.name, clip, playing: true, base };
}

/** The element fields motion writes. `scale` is folded into width/height by the
 *  runner (which knows the node's natural size); here we expose the raw transform. */
export interface MotionPatch {
  x: number;
  y: number;
  angle: number;   // radians (Excalidraw)
  opacity: number; // 0..100
  scale: number;   // 1 = natural
}

/**
 * Resolve a node's animated transform at time `tMs`, relative to its base. Pure —
 * the runner applies the result to the live element. `x/y` tracks are pixel
 * offsets; `rotate` is degrees; `opacity` is absolute 0..100; `scale` multiplies.
 */
export function motionPatchAt(meta: MotionMeta, tMs: number): MotionPatch {
  const st: AnimState = sampleClip(meta.clip, tMs);
  const dx = st.x ?? 0;
  const dy = st.y ?? 0;
  const rotDeg = st.rotate ?? 0;
  const scale = st.scale ?? 1;
  // opacity: if the clip animates it, it's absolute; else keep the base.
  const opacity = st.opacity != null ? st.opacity : meta.base.opacity;
  return {
    x: meta.base.x + dx,
    y: meta.base.y + dy,
    angle: meta.base.angle + (rotDeg * Math.PI) / 180,
    opacity: clamp(opacity, 0, 100),
    scale,
  };
}

/** The transform to restore when motion is paused/removed — the resting state. */
export function restPatch(meta: MotionMeta): MotionPatch {
  return { x: meta.base.x, y: meta.base.y, angle: meta.base.angle, opacity: meta.base.opacity, scale: 1 };
}

function clamp(x: number, lo: number, hi: number): number { return x < lo ? lo : x > hi ? hi : x; }

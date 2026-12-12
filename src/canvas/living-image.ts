/**
 * Living image support — animate a still image on the Draften canvas.
 *
 * Mirrors the Lottie approach (canvas/lottie.ts): a still picture becomes a
 * normal placeholder RECTANGLE node carrying its data in `customData.livingImage`
 * — so it selects, moves, resizes, and z-orders like any layer — and a
 * canvas-anchored overlay (LivingImageOverlay) paints a live WebGL fire loop over
 * it, driven by an animation Clip from `anim/`. Static design tool, live motion
 * on top; no new document concepts.
 *
 * This module is the pure part: the meta type + the element factory. The WebGL
 * player lives in ui/LivingImageOverlay.tsx; the motion lives in anim/.
 */

import type { Clip } from "../anim/clip";
import { livingImageClip, type LivingImageOptions } from "../anim/presets";

/** What we stash on the node so the overlay can render + the inspector can edit. */
export type LivingImageMeta = {
  name: string;
  /** image asset as a data URI (same as an ImageNode src) */
  src: string;
  /** natural pixel size of the source, to preserve aspect */
  srcWidth: number;
  srcHeight: number;
  /** the animation driving the shader uniforms + transform */
  clip: Clip;
  /** playback state (editable from the inspector) */
  playing: boolean;
};

/** Size the placeholder node from the image, clamped so it doesn't fill the board. */
export function livingImageSize(w: number, h: number, max = 520): { width: number; height: number } {
  const ww = Math.max(1, w), hh = Math.max(1, h);
  const scale = Math.min(1, max / Math.max(ww, hh));
  return { width: Math.round(ww * scale), height: Math.round(hh * scale) };
}

/**
 * Build the living-image meta for a loaded image. `opts` tunes the default fire
 * clip (intensity, loop length, push-in) — the values the inspector will expose.
 */
export function makeLivingImageMeta(
  name: string,
  src: string,
  srcWidth: number,
  srcHeight: number,
  opts?: LivingImageOptions,
): LivingImageMeta {
  return {
    name,
    src,
    srcWidth,
    srcHeight,
    clip: livingImageClip(opts),
    playing: true,
  };
}

/**
 * Build the placeholder scene element. A transparent rectangle carrying the meta
 * in customData; LivingImageOverlay paints over it. Returns a partial Excalidraw
 * element (the canvas fills defaults), exactly like makeLottieElement.
 */
export function makeLivingImageElement(meta: LivingImageMeta, x: number, y: number) {
  const { width, height } = livingImageSize(meta.srcWidth, meta.srcHeight);
  const id = `living-${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    type: "rectangle" as const,
    x, y, width, height,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid" as const,
    roughness: 0,
    roundness: null,
    customData: { name: meta.name, livingImage: meta },
  };
}

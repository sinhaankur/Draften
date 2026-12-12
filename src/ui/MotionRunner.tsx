/**
 * MotionRunner — plays micro-animations (customData.motion) on canvas nodes.
 *
 * Headless (renders nothing). It polls the scene for nodes carrying a MotionMeta
 * and, on each animation frame, writes their animated transform (x/y/rotation/
 * opacity + a center-anchored scale) back onto the live Excalidraw elements with
 * captureUpdate:"NEVER" so playback stays out of undo history. When a node pauses
 * or loses its motion, it's restored to its resting transform exactly once.
 *
 * This is the "write to the real element" counterpart to the overlay approach the
 * media players use — right for transform/opacity, which are real element props.
 */
import { useEffect } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { MotionMeta } from "../canvas/motion";
import { motionPatchAt, restPatch } from "../canvas/motion";

type NaturalSize = { w: number; h: number };

export function MotionRunner({ api }: { api: ExcalidrawImperativeAPI | null }) {
  useEffect(() => {
    if (!api) return;
    let raf = 0;
    const start = performance.now();
    // per-node: the clip start time, natural (unscaled) size, and last-applied rest
    const clocks = new Map<string, { t0: number; size: NaturalSize }>();
    const restored = new Set<string>();

    const frame = () => {
      let elements: unknown[];
      try { elements = api.getSceneElements() as unknown[]; }
      catch { raf = requestAnimationFrame(frame); return; }

      let changed = false;
      const next = elements.map((raw) => {
        const e = raw as ExcalEl;
        const meta = e.customData?.motion;
        if (!meta) return raw;

        if (!clocks.has(e.id)) {
          // capture natural size on first sight (base x/y came from attach time)
          clocks.set(e.id, { t0: performance.now(), size: { w: e.width, h: e.height } });
        }
        const clock = clocks.get(e.id)!;

        if (!meta.playing) {
          // restore to rest once, then leave it alone
          if (!restored.has(e.id)) {
            restored.add(e.id);
            const r = restPatch(meta);
            changed = true;
            return applyPatch(e, r, clock.size, meta);
          }
          return raw;
        }
        restored.delete(e.id);

        const tMs = performance.now() - clock.t0;
        const p = motionPatchAt(meta, tMs);
        changed = true;
        return applyPatch(e, p, clock.size, meta);
      });

      if (changed) {
        try {
          (api.updateScene as (s: unknown) => void)({
            elements: next,
            captureUpdate: "NEVER",
          });
        } catch { /* older api without captureUpdate — fall back */
          try { (api.updateScene as (s: unknown) => void)({ elements: next }); } catch { /* ignore */ }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); void start; };
  }, [api]);

  return null;
}

type ExcalEl = {
  id: string; width: number; height: number; x: number; y: number; angle?: number; opacity?: number;
  version?: number;
  customData?: { motion?: MotionMeta } | null;
};

/** Apply a motion patch to an element, folding scale into width/height about the
 *  node's center (so it grows in place, not from the corner). */
function applyPatch(e: ExcalEl, p: { x: number; y: number; angle: number; opacity: number; scale: number }, size: NaturalSize, _meta: MotionMeta): ExcalEl {
  const w = size.w * p.scale, h = size.h * p.scale;
  // keep the (base-positioned) center fixed while scaling about it
  const cx = p.x + size.w / 2, cy = p.y + size.h / 2;
  return {
    ...e,
    x: cx - w / 2,
    y: cy - h / 2,
    width: w,
    height: h,
    angle: p.angle,
    opacity: p.opacity,
    version: (e.version ?? 1) + 1,
  };
}

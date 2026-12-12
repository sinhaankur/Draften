import { describe, it, expect } from "vitest";
import { makeMotionMeta, motionPatchAt, restPatch } from "./motion";

const base = { x: 100, y: 200, angle: 0, opacity: 100 };

describe("motion meta + patch", () => {
  it("float offsets y around the base and returns to it over the loop", () => {
    const m = makeMotionMeta("float", base);
    const start = motionPatchAt(m, 0);
    // sine starts at center → y offset ≈ 0, so y ≈ base.y
    expect(start.y).toBeCloseTo(base.y, 3);
    expect(start.x).toBe(base.x);
    // quarter loop → peak offset; stays within amplitude (6px)
    const q = motionPatchAt(m, m.clip.durationMs * 0.25);
    expect(Math.abs(q.y - base.y)).toBeLessThanOrEqual(6.001);
    // seamless: end ≈ start
    const end = motionPatchAt(m, m.clip.durationMs - 0.01);
    expect(end.y).toBeCloseTo(start.y, 2);
  });

  it("spin rotates through a full turn and wraps seamlessly", () => {
    const m = makeMotionMeta("spin", base);
    expect(motionPatchAt(m, 0).angle).toBeCloseTo(0, 3);
    // mid-loop it's rotated roughly halfway (π)
    const mid = motionPatchAt(m, m.clip.durationMs * 0.5);
    expect(mid.angle).toBeGreaterThan(Math.PI * 0.6);
    // just before the last key it's near a full turn (359.64° ≈ 2π)
    const nearFull = motionPatchAt(m, m.clip.durationMs * 0.999);
    expect(nearFull.angle).toBeGreaterThan(Math.PI * 1.9);
    // across the seam it wraps back toward 0 (continuous loop, not a jump)
    const end = motionPatchAt(m, m.clip.durationMs - 0.01);
    expect(end.angle).toBeLessThan(0.1);
  });

  it("fadeInUp ramps opacity 0→100 and y 16→0 once", () => {
    const m = makeMotionMeta("fadeInUp", base);
    const s = motionPatchAt(m, 0);
    expect(s.opacity).toBeCloseTo(0, 1);
    expect(s.y).toBeCloseTo(base.y + 16, 1);
    const e = motionPatchAt(m, m.clip.durationMs);
    expect(e.opacity).toBeCloseTo(100, 1);
    expect(e.y).toBeCloseTo(base.y, 1);
  });

  it("pulse scales around 1 within amplitude", () => {
    const m = makeMotionMeta("pulse", base);
    for (let t = 0; t < m.clip.durationMs; t += m.clip.durationMs / 8) {
      const p = motionPatchAt(m, t);
      expect(Math.abs(p.scale - 1)).toBeLessThanOrEqual(0.0301);
    }
  });

  it("restPatch returns the exact resting transform", () => {
    const m = makeMotionMeta("bounce", base);
    const r = restPatch(m);
    expect(r).toEqual({ x: 100, y: 200, angle: 0, opacity: 100, scale: 1 });
  });

  it("base is captured at attach time (animation is relative)", () => {
    const m = makeMotionMeta("float", { x: 50, y: 60, angle: 0.1, opacity: 80 });
    expect(m.base).toEqual({ x: 50, y: 60, angle: 0.1, opacity: 80 });
    // opacity not animated by float → patch keeps base opacity
    expect(motionPatchAt(m, 123).opacity).toBe(80);
  });
});

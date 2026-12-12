import { describe, it, expect } from "vitest";
import { livingImageClip } from "./presets";
import { sampleClip } from "./clip";

// Mirror the inspector's readLivingOpts inverse, to prove the edit round-trips.
function readOpts(clip: ReturnType<typeof livingImageClip>) {
  const fire = clip.tracks.find((t) => t.channel === "u:fire");
  const scale = clip.tracks.find((t) => t.channel === "scale");
  return {
    intensity: fire && fire.kind === "osc" ? fire.center : 0.7,
    pushIn: scale && scale.kind === "osc" ? scale.amplitude * 2 : 0.03,
    durationMs: clip.durationMs,
  };
}

describe("living-image inspector round-trip", () => {
  it("intensity/pushIn/duration survive clip rebuild", () => {
    const clip = livingImageClip({ intensity: 0.42, pushIn: 0.08, durationMs: 7000 });
    const opts = readOpts(clip);
    expect(opts.intensity).toBeCloseTo(0.42, 6);
    expect(opts.pushIn).toBeCloseTo(0.08, 6);
    expect(opts.durationMs).toBe(7000);
  });
  it("editing one tunable and rebuilding preserves the others", () => {
    const a = livingImageClip({ intensity: 0.5, pushIn: 0.06, durationMs: 9000 });
    const edited = livingImageClip({ ...readOpts(a), intensity: 0.9 }); // user drags Fire up
    const o = readOpts(edited);
    expect(o.intensity).toBeCloseTo(0.9, 6);
    expect(o.pushIn).toBeCloseTo(0.06, 6);   // untouched
    expect(o.durationMs).toBe(9000);          // untouched
  });
  it("stays a seamless loop after an edit", () => {
    const clip = livingImageClip({ intensity: 0.9, pushIn: 0.1, durationMs: 6000 });
    const first = sampleClip(clip, 0);
    const last = sampleClip(clip, clip.durationMs - 0.01);
    for (const k of Object.keys(first) as (keyof typeof first)[]) {
      expect(last[k]).toBeCloseTo(first[k]!, 2);
    }
  });
});

import { describe, it, expect } from "vitest";
import {
  ease, phaseAt, sampleClip, sampleTrack, sampleKeys,
  type Clip, type Track,
} from "./clip";
import { livingImageClip, attentionPulse } from "./presets";

describe("ease", () => {
  it("pins endpoints and is monotonic", () => {
    for (const name of ["house", "linear", "in", "out", "inOut"] as const) {
      expect(ease(name, 0)).toBeCloseTo(0, 5);
      expect(ease(name, 1)).toBeCloseTo(1, 5);
      let prev = -Infinity;
      for (let t = 0; t <= 1.0001; t += 0.1) {
        const v = ease(name, t);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-6);
        prev = v;
      }
    }
  });
  it("linear is identity", () => {
    expect(ease("linear", 0.37)).toBeCloseTo(0.37, 6);
  });
});

describe("phaseAt", () => {
  const clip: Clip = { name: "c", durationMs: 1000, loop: true, tracks: [] };
  it("wraps to [0,1) and is seamless across the seam", () => {
    expect(phaseAt(clip, 0)).toBeCloseTo(0, 6);
    expect(phaseAt(clip, 500)).toBeCloseTo(0.5, 6);
    expect(phaseAt(clip, 1000)).toBeCloseTo(0, 6); // wrapped
    expect(phaseAt(clip, 1500)).toBeCloseTo(0.5, 6);
  });
  it("one-shot clamps at the end", () => {
    const once: Clip = { ...clip, loop: false };
    expect(phaseAt(once, 2000)).toBe(1);
  });
});

describe("oscillator tracks loop seamlessly", () => {
  // the core guarantee: with whole `cycles`, value at p=0 == value as p→1
  const shapes = ["sine", "pulse", "drift"] as const;
  for (const shape of shapes) {
    it(`${shape} is seamless with whole cycles`, () => {
      const tr: Track = { channel: "u:fire", kind: "osc", shape, center: 0.5, amplitude: 0.3, cycles: 2 };
      const atStart = sampleTrack(tr, 0);
      const nearEnd = sampleTrack(tr, 0.99999);
      expect(nearEnd).toBeCloseTo(atStart, 3);
    });
  }
  it("sine oscillates around center within amplitude", () => {
    const tr: Track = { channel: "x", kind: "osc", shape: "sine", center: 10, amplitude: 4, cycles: 1 };
    const q = sampleTrack(tr, 0.25); // sin peak
    expect(q).toBeCloseTo(14, 5);
    expect(sampleTrack(tr, 0.75)).toBeCloseTo(6, 5); // trough
  });
  it("pulse never dips below center", () => {
    const tr: Track = { channel: "u:halo", kind: "osc", shape: "pulse", center: 0.5, amplitude: 0.5, cycles: 1 };
    for (let p = 0; p < 1; p += 0.05) expect(sampleTrack(tr, p)).toBeGreaterThanOrEqual(0.5 - 1e-9);
  });
});

describe("keyframe tracks", () => {
  it("interpolates between keys and hits exact key values", () => {
    const keys = [
      { at: 0, value: 0, ease: "linear" as const },
      { at: 0.5, value: 10, ease: "linear" as const },
    ];
    expect(sampleKeys(keys, 0)).toBeCloseTo(0, 6);
    expect(sampleKeys(keys, 0.25)).toBeCloseTo(5, 6); // linear midpoint
    expect(sampleKeys(keys, 0.5)).toBeCloseTo(10, 6);
  });
  it("wraps across the seam (last → first)", () => {
    const keys = [
      { at: 0, value: 0, ease: "linear" as const },
      { at: 0.5, value: 10, ease: "linear" as const },
    ];
    // between 0.5 and 1.0 it runs 10 → 0; at 0.75 that's halfway
    expect(sampleKeys(keys, 0.75)).toBeCloseTo(5, 6);
    // seam continuity: p→1 approaches the p=0 value
    expect(sampleKeys(keys, 0.9999)).toBeCloseTo(0, 2);
  });
  it("single key is constant", () => {
    expect(sampleKeys([{ at: 0.3, value: 7 }], 0.8)).toBe(7);
  });
});

describe("sampleClip", () => {
  it("resolves every channel", () => {
    const clip: Clip = {
      name: "c", durationMs: 1000, loop: true,
      tracks: [
        { channel: "opacity", kind: "osc", shape: "sine", center: 0.5, amplitude: 0.5, cycles: 1 },
        { channel: "u:fire", kind: "keys", keys: [{ at: 0, value: 0.2 }, { at: 0.5, value: 0.9 }] },
      ],
    };
    const s = sampleClip(clip, 0);
    expect(s).toHaveProperty("opacity");
    expect(s).toHaveProperty("u:fire");
    expect(s["u:fire"]).toBeCloseTo(0.2, 6);
  });
});

describe("presets", () => {
  it("living image clip is a seamless 10s loop with fire+halo+scale", () => {
    const clip = livingImageClip({ intensity: 0.7 });
    expect(clip.loop).toBe(true);
    expect(clip.durationMs).toBe(10_000);
    const channels = clip.tracks.map((t) => t.channel);
    expect(channels).toContain("u:fire");
    expect(channels).toContain("u:halo");
    expect(channels).toContain("scale");
    // seam: state at p=0 ≈ state at p→1 for every track
    const a = sampleClip(clip, 0);
    const b = sampleClip(clip, clip.durationMs - 0.01);
    for (const ch of Object.keys(a) as (keyof typeof a)[]) {
      expect(b[ch]).toBeCloseTo(a[ch]!, 2);
    }
  });
  it("intensity option drives the fire center", () => {
    const low = livingImageClip({ intensity: 0.2 });
    const fire = low.tracks.find((t) => t.channel === "u:fire");
    expect(fire && fire.kind === "osc" && fire.center).toBeCloseTo(0.2, 6);
  });
  it("attention pulse is a one-shot that returns to 1", () => {
    const clip = attentionPulse();
    expect(clip.loop).toBe(false);
    expect(sampleClip(clip, 0).scale).toBeCloseTo(1, 6);
    expect(sampleClip(clip, clip.durationMs).scale).toBeCloseTo(1, 6);
  });
});

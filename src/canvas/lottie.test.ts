import { describe, expect, it } from "vitest";

import { isLottie, lottieSize, makeLottieElement, parseLottie } from "./lottie";

const sample = { v: "5.7.4", fr: 30, ip: 0, op: 60, w: 400, h: 300, layers: [{ ty: 4 }] };

describe("lottie parse/validate", () => {
  it("accepts a real Bodymovin animation", () => {
    const data = parseLottie(JSON.stringify(sample));
    expect(data.w).toBe(400);
    expect(data.layers).toHaveLength(1);
  });

  it("isLottie needs layers + dimensions", () => {
    expect(isLottie(sample)).toBe(true);
    expect(isLottie({ w: 10, h: 10 })).toBe(false); // no layers
    expect(isLottie({ layers: [] })).toBe(false); // no dimensions
    expect(isLottie(null)).toBe(false);
    expect(isLottie("x")).toBe(false);
  });

  it("rejects non-JSON with a readable message", () => {
    expect(() => parseLottie("not json")).toThrow(/valid JSON/i);
  });

  it("rejects JSON that isn't a Lottie", () => {
    expect(() => parseLottie(JSON.stringify({ hello: "world" }))).toThrow(/Lottie/i);
  });
});

describe("lottie sizing + node", () => {
  it("returns the natural size when under the cap", () => {
    expect(lottieSize({ w: 200, h: 150 })).toEqual({ width: 200, height: 150 });
  });

  it("scales a large comp down proportionally within the cap", () => {
    const { width, height } = lottieSize({ w: 1920, h: 1080 }, 480);
    expect(Math.max(width, height)).toBeLessThanOrEqual(480);
    expect(width / height).toBeCloseTo(1920 / 1080, 1); // aspect preserved
  });

  it("builds a transparent placeholder node carrying the lottie meta", () => {
    const el = makeLottieElement({ name: "Spinner", data: sample, loop: true, autoplay: true }, 10, 20);
    expect(el.type).toBe("rectangle");
    expect(el.x).toBe(10);
    expect(el.backgroundColor).toBe("transparent");
    expect(el.customData.name).toBe("Spinner");
    expect(el.customData.lottie.data.w).toBe(400);
    expect(el.id).toMatch(/^lottie-/);
  });

  it("survives a save→open JSON round-trip with its animation + play state intact", () => {
    // "your files are yours": the node is plain JSON, so serialising the scene
    // and reading it back must preserve the animation and loop/autoplay.
    const el = makeLottieElement({ name: "Spinner", data: sample, loop: false, autoplay: true }, 0, 0);
    const roundTripped = JSON.parse(JSON.stringify(el));
    const meta = roundTripped.customData.lottie;
    expect(meta.name).toBe("Spinner");
    expect(meta.loop).toBe(false);
    expect(meta.autoplay).toBe(true);
    // the full animation data (layers) is preserved for the player to reload
    expect(parseLottie(JSON.stringify(meta.data)).layers).toHaveLength(1);
  });
});

import { describe, expect, it } from "vitest";

import { flattenPathD } from "./to-canvas";

/**
 * flattenPathD parses untrusted SVG path `d` strings (from PDF extraction, paste,
 * imported files). Malformed/partial path data must not throw, hang, or emit NaN
 * coordinates — a NaN point makes Excalidraw render nothing or error.
 */
const hasNaN = (pts: Array<[number, number]>) => pts.some(([x, y]) => Number.isNaN(x) || Number.isNaN(y));

describe("flattenPathD — malformed path data stays finite", () => {
  it("empty string returns no points", () => {
    expect(flattenPathD("")).toEqual([]);
  });

  it("garbage string doesn't throw", () => {
    expect(() => flattenPathD("hello world this is not a path")).not.toThrow();
  });

  it("a command with missing numbers doesn't emit NaN", () => {
    const pts = flattenPathD("M L C Z");
    expect(hasNaN(pts)).toBe(false);
  });

  it("partial coordinates (odd number of values) stay finite", () => {
    const pts = flattenPathD("M 10 L 20 30 40");
    expect(hasNaN(pts)).toBe(false);
  });

  it("a cubic with too few control points stays finite", () => {
    const pts = flattenPathD("M 0 0 C 10 10");
    expect(hasNaN(pts)).toBe(false);
  });

  it("scientific notation and negatives parse", () => {
    const pts = flattenPathD("M -1.5e2 2.0 L 3 -4");
    expect(hasNaN(pts)).toBe(false);
    expect(pts[0]).toEqual([-150, 2]);
  });

  it("a very long path doesn't hang (completes quickly)", () => {
    const segs = Array.from({ length: 2000 }, (_, i) => `L ${i} ${i}`).join(" ");
    const pts = flattenPathD(`M 0 0 ${segs}`);
    expect(pts.length).toBeGreaterThan(2000);
    expect(hasNaN(pts)).toBe(false);
  });

  it("Z with no prior M doesn't throw", () => {
    expect(() => flattenPathD("Z")).not.toThrow();
  });
});

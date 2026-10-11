import { describe, expect, it } from "vitest";

import { booleanCombine, elementToRing, type GeomEl } from "./boolean-ops";

/**
 * Boolean ops run polygon-clipping on user geometry — a classic crash magnet for
 * degenerate shapes (zero area, duplicate points, identical overlaps). A failed
 * combine must return null (the UI ignores it), never throw.
 */
const rect = (id: string, x: number, y: number, w: number, h: number): GeomEl =>
  ({ id, type: "rectangle", x, y, width: w, height: h } as GeomEl);

describe("booleanCombine — degenerate geometry never throws", () => {
  it("zero-area rectangle (width 0) doesn't crash", () => {
    expect(() => booleanCombine([rect("a", 0, 0, 0, 50), rect("b", 0, 0, 50, 50)], "union")).not.toThrow();
  });

  it("two identical overlapping rects union cleanly", () => {
    expect(() => booleanCombine([rect("a", 0, 0, 50, 50), rect("b", 0, 0, 50, 50)], "union")).not.toThrow();
  });

  it("negative dimensions don't throw", () => {
    expect(() => booleanCombine([rect("a", 0, 0, -50, -50), rect("b", 0, 0, 50, 50)], "intersect")).not.toThrow();
  });

  it("subtract a shape from itself doesn't throw (result may be null/empty)", () => {
    expect(() => booleanCombine([rect("a", 0, 0, 50, 50), rect("b", 0, 0, 50, 50)], "subtract")).not.toThrow();
  });

  it("exclude of two shapes doesn't throw", () => {
    expect(() => booleanCombine([rect("a", 0, 0, 50, 50), rect("b", 25, 25, 50, 50)], "exclude")).not.toThrow();
  });

  it("a single shape returns null (needs two)", () => {
    expect(booleanCombine([rect("a", 0, 0, 50, 50)], "union")).toBeNull();
  });

  it("an empty list returns null", () => {
    expect(booleanCombine([], "union")).toBeNull();
  });

  it("elementToRing on a tiny ellipse still returns a usable ring", () => {
    const ring = elementToRing({ id: "e", type: "ellipse", x: 0, y: 0, width: 1, height: 1 } as GeomEl);
    expect(Array.isArray(ring)).toBe(true);
    expect(ring.length).toBeGreaterThanOrEqual(3); // a polygon needs at least 3 points
  });
});

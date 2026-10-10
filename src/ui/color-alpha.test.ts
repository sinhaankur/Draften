import { describe, expect, it } from "vitest";

import { alphaFromHex, alphaHex, baseHex, withAlpha } from "./color-alpha";

describe("hex alpha helpers", () => {
  it("baseHex strips alpha and expands shorthand", () => {
    expect(baseHex("#3d6b5f")).toBe("#3d6b5f");
    expect(baseHex("#3d6b5f80")).toBe("#3d6b5f");
    expect(baseHex("#abc")).toBe("#aabbcc");
    expect(baseHex("garbage")).toBe("#000000");
  });

  it("alphaFromHex reads percent, defaulting to 100 when opaque", () => {
    expect(alphaFromHex("#3d6b5f")).toBe(100);
    expect(alphaFromHex("#3d6b5fff")).toBe(100);
    expect(alphaFromHex("#3d6b5f80")).toBe(50);
    expect(alphaFromHex("#3d6b5f00")).toBe(0);
  });

  it("alphaHex returns the alpha pair only when translucent", () => {
    expect(alphaHex("#3d6b5f")).toBe("");
    expect(alphaHex("#3d6b5fff")).toBe("");
    expect(alphaHex("#3d6b5f80")).toBe("80");
  });

  it("withAlpha writes alpha and drops it at 100%", () => {
    expect(withAlpha("#3d6b5f", 100)).toBe("#3d6b5f");
    expect(withAlpha("#3d6b5f", 50)).toBe("#3d6b5f80");
    expect(withAlpha("#3d6b5f80", 100)).toBe("#3d6b5f"); // alpha removed
    expect(withAlpha("#3d6b5f", 0)).toBe("#3d6b5f00");
  });

  it("round-trips a percent through withAlpha → alphaFromHex", () => {
    for (const pct of [0, 25, 50, 75]) {
      expect(alphaFromHex(withAlpha("#112233", pct))).toBe(pct);
    }
  });

  it("clamps out-of-range percent", () => {
    expect(withAlpha("#112233", 150)).toBe("#112233");
    expect(withAlpha("#112233", -20)).toBe("#11223300");
  });
});

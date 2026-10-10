import { describe, expect, it } from "vitest";

import { bestContrast, contrastRatio, wcagGrade } from "./contrast";

describe("contrast helpers (Leonardo-backed)", () => {
  it("black on white is the maximum 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });

  it("same colour has no contrast (1:1)", () => {
    expect(contrastRatio("#3d6b5f", "#3d6b5f")).toBeCloseTo(1, 1);
  });

  it("returns 0 for unparseable input rather than throwing", () => {
    expect(contrastRatio("not-a-color", "#ffffff")).toBe(0);
    expect(contrastRatio("#fff", "")).toBe(0);
  });

  it("accepts 3-digit hex", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 0);
  });

  it("grades ratios to WCAG bands", () => {
    expect(wcagGrade(21)).toBe("AAA");
    expect(wcagGrade(7)).toBe("AAA");
    expect(wcagGrade(4.5)).toBe("AA");
    expect(wcagGrade(3)).toBe("AA Large");
    expect(wcagGrade(2.9)).toBe("Fail");
  });

  it("bestContrast picks the more readable surface", () => {
    // a dark colour reads best on white
    const dark = bestContrast("#1d1d1b");
    expect(dark.on).toBe("#ffffff");
    expect(dark.grade).toBe("AAA");
    // a light colour reads best on black
    const light = bestContrast("#f3f9f2");
    expect(light.on).toBe("#000000");
  });
});

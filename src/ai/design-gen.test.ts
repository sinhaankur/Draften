import { describe, expect, it } from "vitest";
import { contrast } from "@adobe/leonardo-contrast-colors";

import { byAtomicLevel } from "../model/design-system";
import { generateSystem, generateTokens } from "./design-gen";

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace(/^#/, "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

describe("deterministic design-system generator (model-free core)", () => {
  it("produces a coherent token set from a brand brief", () => {
    const tokens = generateTokens({ brand: "Northwind" });
    // full brand ramp 50..900
    for (const stop of ["50", "100", "500", "900"]) {
      expect(tokens.colors[`brand.${stop}`]).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(tokens.typography["heading.lg"].fontSize).toBeGreaterThan(
      tokens.typography["body.md"].fontSize,
    );
    expect(tokens.spacing["4"]).toBe(16);
  });

  it("is deterministic — same brand → same primary color", () => {
    const a = generateTokens({ brand: "Acme" });
    const b = generateTokens({ brand: "Acme" });
    expect(a.colors["brand.500"]).toBe(b.colors["brand.500"]);
  });

  it("different brands get different hues", () => {
    const a = generateTokens({ brand: "Acme" });
    const b = generateTokens({ brand: "Zenith" });
    expect(a.colors["brand.500"]).not.toBe(b.colors["brand.500"]);
  });

  it("style vibe changes radii (brutalist → sharp, playful → round)", () => {
    expect(generateTokens({ brand: "X", style: "brutalist" }).radii.md).toBe(0);
    expect(generateTokens({ brand: "X", style: "playful" }).radii.md).toBeGreaterThan(8);
  });

  it("semantic text tokens are WCAG-legible against the surface (Leonardo)", () => {
    // Generation guarantees contrast by target, not guessed lightness. Check a
    // spread of brands so it holds across hues, not just one lucky palette.
    for (const brand of ["Northwind", "Acme", "Zenith", "Lumen", "Harbor"]) {
      const { colors } = generateTokens({ brand });
      const bg = rgb(colors["surface.base"]);
      const body = Math.abs(contrast(rgb(colors["text.primary"]), bg));
      const muted = Math.abs(contrast(rgb(colors["text.muted"]), bg));
      expect(body).toBeGreaterThanOrEqual(4.5); // AA for body text
      expect(muted).toBeGreaterThanOrEqual(3); // AA for large/secondary text
    }
  });

  it("generates a full atomic ladder with real code + props", () => {
    const sys = generateSystem({ brand: "Northwind" });
    const byLevel = byAtomicLevel(sys.components);
    expect(byLevel.atom.length).toBeGreaterThanOrEqual(3);
    expect(byLevel.molecule.length).toBeGreaterThanOrEqual(1);
    expect(byLevel.organism.length).toBeGreaterThanOrEqual(1);
    for (const c of sys.components) {
      expect(c.code?.react).toContain("export function");
      expect(c.origin).toBe("ai");
      expect(c.version).toBe("0.1.0");
    }
    // organisms compose from lower levels
    const org = byLevel.organism[0];
    expect(org.composedOf?.length).toBeGreaterThan(0);
  });
});

import { generateDesignSystem } from "./design-gen";

describe("generateDesignSystem (store bridge)", () => {
  it("returns a full DesignSystem with brand, tokens, and components", () => {
    const ds = generateDesignSystem({ brand: "Northwind", style: "calm" });
    expect(ds.brand.name).toBe("Northwind");
    expect(ds.brand.primaryColorTokens?.length).toBeGreaterThan(0);
    expect(Object.keys(ds.tokens.colors).length).toBeGreaterThan(10);
    expect(ds.components.length).toBeGreaterThanOrEqual(5);
    // the brand's referenced primary tokens resolve to real colors
    for (const key of ds.brand.primaryColorTokens ?? []) {
      expect(ds.tokens.colors[key]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

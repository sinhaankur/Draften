import { describe, expect, it } from "vitest";

import { auditContrast, backgroundBehind, suggestAccessibleColor, type AuditEl } from "./contrast-audit";
import { contrastRatio } from "../ui/contrast";

const rect = (id: string, x: number, y: number, w: number, h: number, bg: string): AuditEl =>
  ({ id, type: "rectangle", x, y, width: w, height: h, backgroundColor: bg });
const text = (id: string, x: number, y: number, color: string, fontSize = 16, extra: Partial<AuditEl> = {}): AuditEl =>
  ({ id, type: "text", x, y, width: 80, height: 20, strokeColor: color, fontSize, ...extra });

describe("contrast audit (Leonardo-backed)", () => {
  it("flags low-contrast text over a filled shape", () => {
    // light grey text on white card → ~1.6:1, well under AA
    const els = [rect("card", 0, 0, 200, 100, "#ffffff"), text("t", 20, 40, "#cccccc")];
    const flags = auditContrast(els);
    expect(flags).toHaveLength(1);
    expect(flags[0].id).toBe("t");
    expect(flags[0].need).toBe(4.5);
    expect(flags[0].ratio).toBeLessThan(4.5);
  });

  it("passes high-contrast text (no flag)", () => {
    const els = [rect("card", 0, 0, 200, 100, "#ffffff"), text("t", 20, 40, "#1d1d1b")];
    expect(auditContrast(els)).toHaveLength(0);
  });

  it("uses the 3:1 threshold for large text (≥24px)", () => {
    // a mid grey ~3.3:1 on white: fails as body (needs 4.5) but passes as large (needs 3)
    const grey = "#949494";
    const asBody = auditContrast([rect("c", 0, 0, 200, 100, "#fff"), text("t", 10, 40, grey, 16)]);
    const asLarge = auditContrast([rect("c", 0, 0, 200, 100, "#fff"), text("t", 10, 40, grey, 28)]);
    expect(asBody).toHaveLength(1);
    expect(asLarge).toHaveLength(0);
  });

  it("skips text with no shape behind it (nothing to judge against)", () => {
    expect(auditContrast([text("t", 10, 10, "#cccccc")])).toHaveLength(0);
  });

  it("judges against the TOP-most overlapping shape (z-order)", () => {
    // white card at back, dark card on top; grey text over both → judged on dark
    const els = [
      rect("back", 0, 0, 200, 100, "#ffffff"),
      rect("front", 0, 0, 200, 100, "#111111"),
      text("t", 20, 40, "#cccccc"), // light grey on near-black = good contrast
    ];
    expect(backgroundBehind(els[2], els)).toBe("#111111");
    expect(auditContrast(els)).toHaveLength(0);
  });

  it("ignores too-sheer shapes (opacity < 60) as backgrounds", () => {
    const els = [
      { ...rect("ghost", 0, 0, 200, 100, "#000000"), opacity: 20 },
      text("t", 20, 40, "#111111"),
    ];
    // the only candidate bg is too transparent → skipped → no reliable bg → no flag
    expect(backgroundBehind(els[1], els)).toBeUndefined();
    expect(auditContrast(els)).toHaveLength(0);
  });

  it("labels a flag by layer name, else its text", () => {
    const named = auditContrast([rect("c", 0, 0, 200, 100, "#fff"), text("t", 10, 40, "#ccc", 16, { customData: { name: "Caption" } })]);
    expect(named[0].label).toBe("Caption");
    const bytext = auditContrast([rect("c", 0, 0, 200, 100, "#fff"), { ...text("t", 10, 40, "#ccc"), text: "Hello world" } as AuditEl]);
    expect(bytext[0].label).toBe("Hello world");
  });

  it("ignores deleted elements", () => {
    const els = [rect("c", 0, 0, 200, 100, "#fff"), { ...text("t", 10, 40, "#ccc"), isDeleted: true }];
    expect(auditContrast(els)).toHaveLength(0);
  });
});

describe("suggestAccessibleColor (Leonardo auto-fix)", () => {
  it("darkens light text on white until it clears AA", () => {
    const fixed = suggestAccessibleColor("#cccccc", "#ffffff", 4.5);
    expect(fixed).not.toBe("#cccccc");
    expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5 - 0.1);
  });

  it("lightens dark text on a dark background", () => {
    const fixed = suggestAccessibleColor("#333333", "#111111", 4.5);
    expect(contrastRatio(fixed, "#111111")).toBeGreaterThanOrEqual(4.5 - 0.1);
  });

  it("leaves an already-accessible colour unchanged", () => {
    expect(suggestAccessibleColor("#1d1d1b", "#ffffff", 4.5)).toBe("#1d1d1b");
  });

  it("roughly preserves hue — a blue stays blue-ish", () => {
    const fixed = suggestAccessibleColor("#6aa0ff", "#ffffff", 4.5); // light blue, fails on white
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(fixed.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r); // still blue-dominant
    expect(b).toBeGreaterThan(g);
    expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5 - 0.1);
  });

  it("honours the large-text target (3:1)", () => {
    const fixed = suggestAccessibleColor("#aaaaaa", "#ffffff", 3);
    expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(3 - 0.1);
  });

  it("returns the original for unparseable input", () => {
    expect(suggestAccessibleColor("nope", "#ffffff")).toBe("nope");
  });
});

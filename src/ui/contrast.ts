/**
 * Contrast helpers — a thin, UI-facing wrapper over Adobe Leonardo's `contrast`.
 *
 * Leonardo generates our token ramps to hit WCAG targets (see ai/design-gen.ts);
 * these helpers let the UI *show* the achieved ratio live as you edit a colour,
 * so accessibility is visible in the Styles panel and the colour picker rather
 * than buried in AI notes.
 */
import { contrast } from "@adobe/leonardo-contrast-colors";

export type WcagGrade = "AAA" | "AA" | "AA Large" | "Fail";

/** #rgb / #rrggbb(aa) → [r,g,b] 0..255. Ignores alpha for the ratio. */
function hexToRgb(hex: string): [number, number, number] | null {
  let h = hex.replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** WCAG contrast ratio (1..21) between two hex colours; 0 if either won't parse. */
export function contrastRatio(a: string, b: string): number {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return 0;
  // Leonardo returns a signed ratio (±) depending on light/dark ordering.
  return Math.abs(contrast(ca, cb));
}

/**
 * WCAG grade of `ratio` for normal body text:
 *   ≥7 AAA · ≥4.5 AA · ≥3 AA Large (large text / UI) · else Fail.
 */
export function wcagGrade(ratio: number): WcagGrade {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA Large";
  return "Fail";
}

/**
 * The best grade a colour achieves against EITHER white or black — i.e. "is
 * there a surface this colour is readable on?". Returns the winning ratio + the
 * surface it was measured against, for a compact "4.6:1 AA on #fff" badge.
 */
export function bestContrast(color: string): { ratio: number; grade: WcagGrade; on: "#ffffff" | "#000000" } {
  const onWhite = contrastRatio(color, "#ffffff");
  const onBlack = contrastRatio(color, "#000000");
  return onWhite >= onBlack
    ? { ratio: onWhite, grade: wcagGrade(onWhite), on: "#ffffff" }
    : { ratio: onBlack, grade: wcagGrade(onBlack), on: "#000000" };
}

/**
 * Contrast audit — pure logic for the live WCAG text check.
 *
 * Scans scene elements and returns a flag for every text layer that fails WCAG
 * AA against the shape behind it. Kept free of React/Excalidraw so it can drive
 * both the canvas overlay (badges) and the Review panel (count + jump list), and
 * be unit-tested. Contrast is computed with Adobe Leonardo (see ui/contrast.ts).
 */
import { BackgroundColor, Color, Theme } from "@adobe/leonardo-contrast-colors";

import { contrastRatio } from "../ui/contrast";

/** The slice of an element the audit reads. */
export type AuditEl = {
  id: string;
  type: string;
  x: number; y: number; width: number; height: number;
  isDeleted?: boolean;
  strokeColor?: string;
  backgroundColor?: string;
  fontSize?: number;
  opacity?: number;
  customData?: { name?: string } | null;
};

/** One failing text layer. */
export type ContrastFlag = {
  id: string;
  /** scene-space anchor (the text's top-left) for the overlay badge */
  x: number; y: number;
  width: number; height: number;
  /** achieved contrast ratio and the ratio its size requires */
  ratio: number;
  need: number;
  /** the text + background colours judged, for the Review list */
  fg: string;
  bg: string;
  /** a human label for the Review list (layer name or the text itself) */
  label: string;
};

/** WCAG: ≥24px (or ≥18.66px bold) counts as "large text" → 3:1, else 4.5:1. */
export const LARGE_TEXT_PX = 24;

/**
 * The colour directly behind a text element: the top-most (last-drawn) filled,
 * opaque shape whose box contains the text's centre; else undefined (caller
 * skips — no reliable background to judge against). Z-order = array order, so we
 * iterate from the end.
 */
export function backgroundBehind(text: AuditEl, els: AuditEl[]): string | undefined {
  const cx = text.x + text.width / 2;
  const cy = text.y + text.height / 2;
  for (let i = els.length - 1; i >= 0; i--) {
    const e = els[i];
    if (e.id === text.id || e.type === "text" || e.type === "arrow" || e.type === "line") continue;
    const fill = e.backgroundColor;
    if (!fill || fill === "transparent") continue;
    if ((e.opacity ?? 100) < 60) continue; // too sheer to judge against
    if (cx >= e.x && cx <= e.x + e.width && cy >= e.y && cy <= e.y + e.height) {
      return fill.length >= 7 ? fill.slice(0, 7) : fill; // ignore any alpha for the ratio
    }
  }
  return undefined;
}

/** Short label for a text layer: its name, else a trimmed snippet of its text. */
function flagLabel(t: AuditEl & { text?: string }): string {
  const name = t.customData?.name?.trim();
  if (name) return name;
  const text = (t as { text?: string }).text?.trim();
  if (text) return text.length > 24 ? text.slice(0, 24) + "…" : text;
  return "Text";
}

/**
 * Suggest an accessible replacement for `foreground` that clears `target`
 * contrast against `background`, staying as close to the original hue as
 * possible — Adobe Leonardo finds the nearest colour on the ratio contour, so a
 * blue stays blue, just darker/lighter. Returns a #rrggbb string, or the
 * original if it already passes or Leonardo can't improve it.
 *
 * `target` defaults to AA for body text (4.5:1). Pass 3 for large text.
 */
export function suggestAccessibleColor(foreground: string, background: string, target = 4.5): string {
  const fg = normaliseHex(foreground);
  const bg = normaliseHex(background);
  if (!fg || !bg) return foreground;
  if (contrastRatio(fg, bg) >= target) return fg; // already fine

  try {
    const color = new Color({ name: "fix", colorKeys: [fg as `#${string}`], ratios: [target], colorSpace: "CAM02" });
    const bgc = new BackgroundColor({ name: "bg", colorKeys: [bg as `#${string}`], ratios: [2] });
    const theme = new Theme({ colors: [color], backgroundColor: bgc, lightness: 100 });
    const set = theme.contrastColors[1] as { values: Array<{ value: string }> } | undefined;
    const out = set?.values?.[0]?.value;
    if (out && /^#[0-9a-f]{6}$/i.test(out) && contrastRatio(out, bg) >= target - 0.05) {
      return out.toLowerCase();
    }
  } catch { /* fall through to the deterministic fallback */ }

  // Fallback: march lightness toward whichever pole (black/white) the background
  // isn't, until the ratio clears. Guarantees a result even if Leonardo bails.
  return marchToContrast(fg, bg, target);
}

/** Normalise #rgb / #rrggbb(aa) → #rrggbb, or "" if unparseable. */
function normaliseHex(c: string): string {
  let h = c.replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  if (h.length === 8) h = h.slice(0, 6);
  return /^[0-9a-f]{6}$/i.test(h) ? "#" + h.toLowerCase() : "";
}

/** Deterministic fallback: blend fg toward black or white until it clears target. */
function marchToContrast(fg: string, bg: string, target: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(fg.slice(i, i + 2), 16));
  // background luminance decides direction: dark bg → lighten text, light bg → darken
  const bgLum = (parseInt(bg.slice(1, 3), 16) + parseInt(bg.slice(3, 5), 16) + parseInt(bg.slice(5, 7), 16)) / 3;
  const toward = bgLum > 128 ? 0 : 255;
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const mix = (c: number) => Math.round(c + (toward - c) * t);
    const hex = "#" + [mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, "0")).join("");
    if (contrastRatio(hex, bg) >= target) return hex;
  }
  return toward === 0 ? "#000000" : "#ffffff";
}

/**
 * Audit a scene: every text layer that fails WCAG AA against what's behind it.
 * Pure — pass a plain array of elements (filter deleted yourself or not; we skip
 * them here too).
 */
export function auditContrast(elements: AuditEl[]): ContrastFlag[] {
  const els = elements.filter((e) => !e.isDeleted);
  const flags: ContrastFlag[] = [];
  for (const t of els) {
    if (t.type !== "text" || !t.strokeColor) continue;
    const fg = t.strokeColor;
    const bg = backgroundBehind(t, els);
    if (!bg) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio <= 0) continue;
    const need = (t.fontSize ?? 16) >= LARGE_TEXT_PX ? 3 : 4.5;
    if (ratio < need) {
      flags.push({
        id: t.id, x: t.x, y: t.y, width: t.width, height: t.height,
        ratio, need, fg, bg, label: flagLabel(t),
      });
    }
  }
  return flags;
}

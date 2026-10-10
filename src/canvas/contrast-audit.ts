/**
 * Contrast audit — pure logic for the live WCAG text check.
 *
 * Scans scene elements and returns a flag for every text layer that fails WCAG
 * AA against the shape behind it. Kept free of React/Excalidraw so it can drive
 * both the canvas overlay (badges) and the Review panel (count + jump list), and
 * be unit-tested. Contrast is computed with Adobe Leonardo (see ui/contrast.ts).
 */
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

/**
 * Hex alpha helpers — translate between a colour's #rrggbbaa alpha and a 0..100
 * opacity percent, so the inspector's fill/stroke rows can show and edit a
 * truthful opacity instead of a hardcoded "100%".
 *
 * Note: this is the colour's OWN alpha (a Figma "fill opacity"), distinct from
 * the element's layer opacity (Excalidraw's `opacity` field) — the two compose.
 */

/** Normalise any supported hex to #rrggbb (drops alpha, expands #rgb). */
export function baseHex(c: string): string {
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)) return c.slice(0, 7);
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + c.slice(1).split("").map((x) => x + x).join("");
  return "#000000";
}

/** Alpha of a colour as 0..100 percent (100 when no alpha channel present). */
export function alphaFromHex(c: string): number {
  const m = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(c);
  return m ? Math.round((parseInt(m[1], 16) / 255) * 100) : 100;
}

/** The two-char alpha hex of a colour, or "" when fully opaque / absent. */
export function alphaHex(c: string): string {
  const m = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(c);
  return m && m[1].toLowerCase() !== "ff" ? m[1].toLowerCase() : "";
}

/** Rewrite a colour's alpha to `pct` (0..100). Drops the alpha at 100%. */
export function withAlpha(c: string, pct: number): string {
  const base = baseHex(c);
  const clamped = Math.min(100, Math.max(0, pct));
  if (clamped >= 100) return base;
  const a = Math.round((clamped / 100) * 255).toString(16).padStart(2, "0");
  return base + a;
}

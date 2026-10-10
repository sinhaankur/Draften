/**
 * ContrastBadge — a small live WCAG readout for a colour.
 *
 * Shows the achieved contrast ratio + grade (AAA / AA / AA Large / Fail),
 * colour-coded. Pass an explicit `against` surface (e.g. the artboard fill) or
 * leave it off to grade the colour against whichever of white/black it reads
 * best on. This is what makes Leonardo's accessibility work *visible* while you
 * edit, not just at generation time.
 */
import { bestContrast, contrastRatio, wcagGrade, type WcagGrade } from "./contrast";

type Props = {
  /** the colour being graded, as hex */
  color: string;
  /** optional surface to grade against; omit to use best of white/black */
  against?: string;
  /** compact form — just "AA", no ratio (for tight rows) */
  compact?: boolean;
};

const TONE: Record<WcagGrade, { fg: string; bg: string }> = {
  AAA: { fg: "#1f7a4d", bg: "rgba(31,122,77,.12)" },
  AA: { fg: "#1f7a4d", bg: "rgba(31,122,77,.12)" },
  "AA Large": { fg: "#8a6d1f", bg: "rgba(138,109,31,.14)" },
  Fail: { fg: "#b23b3b", bg: "rgba(178,59,59,.12)" },
};

export function ContrastBadge({ color, against, compact }: Props) {
  const { ratio, grade } = against
    ? (() => {
        const r = contrastRatio(color, against);
        return { ratio: r, grade: wcagGrade(r) };
      })()
    : bestContrast(color);

  if (ratio <= 0) return null;
  const tone = TONE[grade];
  const label = grade === "Fail" ? "Fail" : grade;
  const title = against
    ? `Contrast ${ratio.toFixed(2)}:1 against ${against} — WCAG ${label}`
    : `Best contrast ${ratio.toFixed(2)}:1 — WCAG ${label}`;

  return (
    <span
      title={title}
      style={{
        display: "inline-flex", alignItems: "center", gap: 4,
        fontSize: 10, fontWeight: 600, lineHeight: 1,
        padding: "2px 5px", borderRadius: 4,
        color: tone.fg, background: tone.bg,
        fontFamily: "var(--font-mono, monospace)", flex: "none",
      }}
    >
      {!compact && <span>{ratio.toFixed(1)}:1</span>}
      <span>{label}</span>
    </span>
  );
}

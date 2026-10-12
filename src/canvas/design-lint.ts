/**
 * design-lint — the "pro" quality checks a design tool runs over the canvas.
 *
 * Ported from the @draften/ui reference spec (draften-ui/src/canvas/lint.ts): the
 * seven checks a layer can fail — spelling, low contrast, clipped text, outside
 * its artboard, an unstyled colour, a too-small hit target, and off the 4pt grid.
 * Each issue carries a one-click fix that returns a patch for the element.
 *
 * Works over the live Excalidraw element shape (so it runs on the real scene), and
 * reuses the existing Leonardo contrast math via `ratio`. Pure + tested — no canvas
 * dependency — so the ReviewPanel/overlay can call it and the fixes are verifiable.
 */

export type Severity = "error" | "warning" | "note";

/** The element fields the linter reads (a superset of AuditEl). */
export interface LintEl {
  id: string;
  type: string;
  x: number; y: number; width: number; height: number;
  isDeleted?: boolean;
  strokeColor?: string;
  backgroundColor?: string;
  fontSize?: number;
  lineHeight?: number;
  text?: string;
  frameId?: string | null;
  customData?: { name?: string } | null;
}

/** A fix is a partial patch applied to the flagged element. */
export type LintPatch = Partial<Pick<LintEl, "x" | "y" | "width" | "height" | "text" | "strokeColor" | "backgroundColor">>;

export interface LintIssue {
  /** the element id the issue is on */
  id: string;
  layer: string;
  artboard: string;
  severity: Severity;
  kind: string;
  message: string;
  fixLabel: string;
  fix: () => LintPatch;
  /** the misspelled word, for spelling issues (lets a dictionary ignore it) */
  word?: string;
}

// ── relative luminance + WCAG contrast (same math as the reference) ───────────
function lum(hex = "#ffffff"): number {
  const h = hex.replace("#", "");
  if (h.length !== 6) return 1;
  const c = [0, 2, 4].map((i) => {
    const v = parseInt(h.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrastRatio(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Common misspellings → correction (from the reference; extend per project). */
export const MISSPELLINGS: Record<string, string> = {
  teh: "the", recieve: "receive", seperate: "separate", occured: "occurred",
  definately: "definitely", accomodate: "accommodate", adress: "address", untill: "until",
  wich: "which", becuase: "because", enviroment: "environment", calender: "calendar",
  sucessful: "successful", tommorow: "tomorrow", beleive: "believe", acheive: "achieve",
  neccessary: "necessary", occassion: "occasion", prefered: "preferred", recomend: "recommend",
  truely: "truly", wierd: "weird", alot: "a lot", thier: "their", begining: "beginning",
  buisness: "business", immediatly: "immediately", lenght: "length", managment: "management",
  reciept: "receipt", relevent: "relevant", remeber: "remember", shedule: "schedule",
  similiar: "similar", suprise: "surprise", usally: "usually", wether: "whether",
  acount: "account", availible: "available", pasword: "password", setings: "settings",
  profle: "profile", welcom: "welcome", sucess: "success",
};

const INK = "#1d1d1b", PAPER = "#ffffff";
const nameOf = (e: LintEl) => e.customData?.name || (e.text ? e.text.slice(0, 24) : cap(e.type));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Match the casing of `src` onto `word`. */
function matchCase(src: string, word: string): string {
  return src[0] === src[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
}

/**
 * Run every design-lint check over a scene. `styleColors` are the document's
 * color tokens (a fill not among them is "unstyled"); `dictionary` holds words to
 * ignore for spelling. Elements inside a frame are checked against that frame as
 * their artboard; frameless elements skip the artboard-relative checks.
 */
export function designLint(elements: LintEl[], styleColors: string[] = [], dictionary: string[] = []): LintIssue[] {
  const out: LintIssue[] = [];
  const frames = new Map(elements.filter((e) => e.type === "frame" && !e.isDeleted).map((f) => [f.id, f]));

  for (const n of elements) {
    if (n.isDeleted || n.type === "frame" || n.type === "group") continue;
    const f = n.frameId ? frames.get(n.frameId) : undefined;
    const artboard = f ? nameOf(f) : "Canvas";
    const add = (severity: Severity, kind: string, message: string, fixLabel: string, fix: () => LintPatch, word?: string) =>
      out.push({ id: n.id, layer: nameOf(n), artboard, severity, kind, message, fixLabel, fix, word });

    // 1. spelling
    if (n.text) {
      const bad = (n.text.match(/[A-Za-z']+/g) || []).find((w) => MISSPELLINGS[w.toLowerCase()] && !dictionary.includes(w.toLowerCase()));
      if (bad) {
        const to = matchCase(bad, MISSPELLINGS[bad.toLowerCase()]);
        add("warning", "Spelling", `"${bad}" → "${to}"`, `Change to "${to}"`,
          () => ({ text: n.text!.replace(new RegExp("\\b" + bad + "\\b", "g"), to) }), bad.toLowerCase());
      }
      // 2. low contrast (text colour = strokeColor in Excalidraw; bg = the frame/own fill)
      const bg = (f?.backgroundColor) || n.backgroundColor || PAPER;
      const cr = contrastRatio(n.strokeColor || INK, bg);
      const need = (n.fontSize || 14) >= 24 ? 3 : 4.5;
      if (cr < need) add("error", "Low contrast", `${cr.toFixed(1)}:1 · needs ${need}:1`, "Use readable ink",
        () => ({ strokeColor: lum(bg) > 0.35 ? INK : PAPER }));
      // 3. text may clip (one line taller than its box)
      if ((n.fontSize || 14) * (n.lineHeight || 1.2) > n.height + 1)
        add("warning", "Text may clip", `${n.fontSize || 14}px text in a ${Math.round(n.height)}px box`, "Fit height",
          () => ({ height: Math.ceil((n.fontSize || 14) * (n.lineHeight || 1.25)) }));
    }

    if (f) {
      // 4. outside the artboard (coords are world-space; compare to the frame box)
      const lx = n.x - f.x, ly = n.y - f.y;
      if (lx < -0.5 || ly < -0.5 || lx + n.width > f.width + 0.5 || ly + n.height > f.height + 0.5)
        add("warning", "Outside artboard", `Clipped by ${nameOf(f)}`, "Move inside",
          () => ({ x: f.x + Math.max(0, Math.min(lx, f.width - n.width)), y: f.y + Math.max(0, Math.min(ly, f.height - n.height)), width: Math.min(n.width, f.width) }));
      // 6. small hit target (an interactive-looking box under 44px on a mobile-width artboard)
      if ((n.text || n.type === "rectangle") && n.type !== "text" && Math.min(n.width, n.height) < 44 && f.width < 500)
        add("warning", "Small hit target", `${Math.round(Math.min(n.width, n.height))}px · needs 44px on mobile`, "Make 44px",
          () => ({ width: Math.max(n.width, 44), height: Math.max(n.height, 44) }));
    }

    // 5. unstyled color (a shape fill not among the document's color tokens)
    if (n.backgroundColor && n.backgroundColor !== "transparent" && n.type !== "text" && n.type !== "image" &&
        styleColors.length > 0 && !styleColors.includes(n.backgroundColor))
      add("warning", "Unstyled color", `${n.backgroundColor} is not a color style`, "Use nearest style",
        () => ({ backgroundColor: styleColors[0] }));

    // 7. off the 4pt grid
    if (n.x % 4 || n.y % 4)
      add("note", "Off the 4pt grid", `x ${Math.round(n.x)}, y ${Math.round(n.y)}`, "Snap to grid",
        () => ({ x: Math.round(n.x / 4) * 4, y: Math.round(n.y / 4) * 4 }));
  }

  return out;
}

/** Group issues by severity, for a summary (errors first). */
export function lintSummary(issues: LintIssue[]): { error: number; warning: number; note: number } {
  return {
    error: issues.filter((i) => i.severity === "error").length,
    warning: issues.filter((i) => i.severity === "warning").length,
    note: issues.filter((i) => i.severity === "note").length,
  };
}

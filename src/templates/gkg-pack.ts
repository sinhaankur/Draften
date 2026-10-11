/**
 * Template: GKG Platform 2.0 — "Post-login experience design pack".
 *
 * A faithful native rebuild of the S4 Smart Solutions design pack (a 27-page PDF)
 * as REAL editable Draften artboards composed from a shared component kit — not a
 * traced PDF. Converting a PDF to a good design file means rebuilding it
 * semantically: every screen reuses the same nav bar, status pills, metric tiles,
 * cards, data table and buttons, so editing a part once is how the whole system
 * stays consistent. Each key screen is one artboard (a frame); the kit lives in
 * the helpers below.
 *
 * Brand (read from the pack): deep aubergine/steel chrome, green accent, serif
 * display headings, clean sans body, pill badges, hairline outlined cards.
 *
 * © Rebuilt for Ankur Sinha in Draften.
 */

type El = Record<string, unknown>;
type Skeleton = El[];

// ── brand, read from the pack ────────────────────────────────────────────────
const CHROME = "#2d2342";   // dark aubergine-steel top bar / primary
const CHROME_2 = "#3a2f52"; // raised dark
const GREEN = "#6b9e3f";    // GKG accent (certification green)
const INK = "#1f1b2b";      // near-black body text
const MUTED = "#8b8798";    // secondary text
const FAINT = "#b9b6c2";    // tertiary / placeholder
const LINE = "#e6e4ea";     // hairline
const SURF = "#ffffff";     // card surface
const CANVAS = "#f6f5f8";   // page ground
const PILL_BG = "#efedf3";  // neutral pill
const WHITE = "#ffffff";

const base = { roughness: 0 as const, strokeWidth: 1, fillStyle: "solid" as const };

// ── primitive helpers ────────────────────────────────────────────────────────
function rect(x: number, y: number, w: number, h: number, extra: El = {}): El {
  return { ...base, type: "rectangle", x, y, width: w, height: h, strokeColor: LINE, backgroundColor: SURF, roundness: { type: 3 }, ...extra };
}
function txt(x: number, y: number, text: string, size = 14, color = INK, extra: El = {}): El {
  return { ...base, type: "text", x, y, text, fontSize: size, fontFamily: 2, strokeColor: color, ...extra };
}
function lbl(text: string, size = 13, color = INK) {
  return { text, fontSize: size, fontFamily: 2 as const, strokeColor: color };
}

// ── shared component kit (the reusable parts every screen composes from) ──────

/** The dark product top bar: brand, role, primary nav, context switcher, avatar. */
function navBar(x: number, y: number, w: number, active = "Dashboard", role = "Member"): Skeleton {
  const items = ["Dashboard", "Assessment", "Evidence", "Certificates", "Billing", "Account"];
  const out: Skeleton = [
    rect(x, y, w, 52, { backgroundColor: CHROME, strokeColor: CHROME, roundness: { type: 3 } }),
    // brand mark + name
    rect(x + 16, y + 16, 20, 20, { backgroundColor: GREEN, strokeColor: GREEN, roundness: { type: 2 } }),
    txt(x + 44, y + 18, `Green Key Global · ${role}`, 13, WHITE),
  ];
  // primary nav items, right-aligned block
  let nx = x + w - 360;
  for (const it of items) {
    const on = it === active;
    out.push(txt(nx, y + 19, it, 12, on ? WHITE : "#b7b1c9"));
    if (on) out.push(rect(nx, y + 40, it.length * 6.4, 2, { backgroundColor: GREEN, strokeColor: GREEN }));
    nx += it.length * 6.4 + 18;
  }
  // context switcher pill + avatar
  out.push(rect(x + w - 150, y + 14, 110, 24, { backgroundColor: CHROME_2, strokeColor: "#4b4068", roundness: { type: 3 }, label: lbl("Lorem Ipsum Hotel", 10.5, "#d9d5e6") }));
  out.push({ ...base, type: "ellipse", x: x + w - 30, y: y + 16, width: 20, height: 20, backgroundColor: "#c7c2d6", strokeColor: "#c7c2d6" });
  return out;
}

/** A status pill — the status vocabulary used identically on every screen. */
function pill(x: number, y: number, text: string, tone: "neutral" | "green" | "amber" | "dark" | "grey" = "neutral"): El {
  const map: Record<string, [string, string]> = {
    neutral: [PILL_BG, INK],
    green: ["#e5f0d8", "#3f6321"],
    amber: ["#fbe9cf", "#8a5a12"],
    dark: [CHROME, WHITE],
    grey: ["#e9e8ee", MUTED],
  };
  const [bg, fg] = map[tone];
  const w = Math.max(44, text.length * 6.6 + 18);
  return rect(x, y, w, 22, { backgroundColor: bg, strokeColor: bg, roundness: { type: 3 }, label: lbl(text, 11, fg) });
}

/** A primary (solid dark) or secondary (outlined) button. */
function button(x: number, y: number, w: number, text: string, kind: "primary" | "ghost" = "primary"): El {
  return kind === "primary"
    ? rect(x, y, w, 34, { backgroundColor: CHROME, strokeColor: CHROME, roundness: { type: 3 }, label: lbl(text, 12.5, WHITE) })
    : rect(x, y, w, 34, { backgroundColor: SURF, strokeColor: "#cfcbd8", roundness: { type: 3 }, label: lbl(text, 12.5, INK) });
}

/** A metric tile — label on top, big value, optional sub-line. Dashboard stats. */
function metricTile(x: number, y: number, w: number, label: string, value: string, sub: string): Skeleton {
  const out: Skeleton = [
    rect(x, y, w, 84, { backgroundColor: SURF, strokeColor: LINE }),
    txt(x + 14, y + 14, label.toUpperCase(), 9.5, FAINT),
    txt(x + 14, y + 32, value, 22, INK),
  ];
  // only emit the sub-line when there's content — an empty text node is invisible
  // clutter and makes the layer tree noisy.
  if (sub) out.push(txt(x + 14, y + 62, sub, 11, MUTED));
  return out;
}

/** A labelled card with a hairline border and an optional title. */
function card(x: number, y: number, w: number, h: number, title?: string): Skeleton {
  const out: Skeleton = [rect(x, y, w, h, { backgroundColor: SURF, strokeColor: LINE })];
  if (title) out.push(txt(x + 14, y + 12, title, 13, INK));
  return out;
}

/** A data table: a header row + body rows, each a [cell, ...] of strings, with an
 *  optional status pill in the last column. Columns are evenly spaced. */
function dataTable(x: number, y: number, w: number, headers: string[], rows: string[][], statusCol?: number): Skeleton {
  const out: Skeleton = [];
  const colW = w / headers.length;
  const rowH = 30;
  // header
  out.push(rect(x, y, w, 28, { backgroundColor: "#f3f1f6", strokeColor: LINE, roundness: { type: 2 } }));
  headers.forEach((h, i) => out.push(txt(x + 12 + i * colW, y + 9, h.toUpperCase(), 9.5, MUTED)));
  // body
  rows.forEach((r, ri) => {
    const ry = y + 28 + ri * rowH;
    out.push(rect(x, ry, w, rowH, { backgroundColor: SURF, strokeColor: LINE, roundness: { type: 2 } }));
    r.forEach((cell, ci) => {
      if (ci === statusCol) {
        out.push(pill(x + 12 + ci * colW, ry + 5, cell, statusTone(cell)));
      } else {
        out.push(txt(x + 12 + ci * colW, ry + 9, cell, 11.5, ci === 0 ? INK : MUTED));
      }
    });
  });
  return out;
}

/** Map a status word to its pill tone (the shared status vocabulary). */
function statusTone(s: string): "neutral" | "green" | "amber" | "dark" | "grey" {
  const k = s.toLowerCase();
  if (/verified|certified|paid|active/.test(k)) return "green";
  if (/expiring|requested|deficiency|due|pending/.test(k)) return "amber";
  if (/unlinked|lapsed|draft/.test(k)) return "grey";
  if (/certified|in audit/.test(k)) return "dark";
  return "neutral";
}

/** A left section rail (the assessment/studio section navigation). */
function sectionRail(x: number, y: number, w: number, h: number, items: Array<[string, boolean]>): Skeleton {
  const out: Skeleton = [rect(x, y, w, h, { backgroundColor: "#faf9fc", strokeColor: LINE })];
  items.forEach(([name, active], i) => {
    const iy = y + 12 + i * 30;
    if (active) out.push(rect(x + 6, iy - 4, w - 12, 26, { backgroundColor: "#ede9f4", strokeColor: "#ede9f4", roundness: { type: 2 } }));
    out.push(txt(x + 14, iy, name, 11.5, active ? CHROME : MUTED));
  });
  return out;
}

// ── artboards: each key screen is a frame built from the kit ──────────────────
const AW = 980, AH = 680; // desktop key-screen artboard
const GAP = 80;

/** Wrap a screen's children in a titled frame (artboard) + white page sheet. */
function screen(idx: number, name: string, x: number, buildBody: (bx: number, by: number) => Skeleton): Skeleton {
  const sheetId = `gkg-sheet-${idx}`;
  const body = buildBody(x, 0);
  const childIds = body.map((_, i) => { const id = `gkg-${idx}-${i}`; return id; });
  const bodyWithIds = body.map((el, i) => ({ ...el, id: childIds[i] }));
  const sheet = rect(x, 0, AW, AH, { id: sheetId, backgroundColor: CANVAS, strokeColor: LINE });
  return [
    sheet,
    ...bodyWithIds,
    { type: "frame", name: `${String(idx).padStart(2, "0")} · ${name}`, x, y: 0, width: AW, height: AH, children: [sheetId, ...childIds] },
  ];
}

/** 05 · Member dashboard — the richest member screen. */
function memberDashboard(x: number): Skeleton {
  return screen(5, "Member dashboard", x, (bx) => [
    ...navBar(bx, 0, AW, "Dashboard", "Member"),
    // welcome strip
    txt(bx + 20, 70, "Welcome back", 18, INK),
    pill(bx + AW - 320, 72, "Membership active · renews Mar 2027", "neutral"),
    button(bx + AW - 150, 66, 132, "Continue assessment", "primary"),
    // metric row
    ...metricTile(bx + 20, 110, 220, "Current certification", "Level 4", "Valid to Nov 2026"),
    ...metricTile(bx + 254, 110, 220, "2026 assessment", "46%", "Section 4 of 9"),
    ...metricTile(bx + 488, 110, 220, "Outstanding items", "5", "3 answers · 2 files"),
    ...metricTile(bx + 722, 110, 238, "Open invoice", "$0", "Paid Sep 02"),
    // tasks card
    ...card(bx + 20, 210, 580, 320, "Your tasks"),
    ...taskRow(bx + 34, 248, "Answer 3 required questions · Section 4", "Due Oct 20", "amber"),
    ...taskRow(bx + 34, 288, "Attach water consumption report (Section 5)", "Evidence", "neutral"),
    ...taskRow(bx + 34, 328, "Review pre-filled property profile · 14 fields", "Optional", "grey"),
    ...taskRow(bx + 34, 368, "Renewal opens Jan 15, 2027", "Upcoming", "neutral"),
    // score history + documents
    ...card(bx + 620, 210, 340, 150, "Score history"),
    txt(bx + 634, 250, "2023   ████████░░", 12, GREEN),
    txt(bx + 634, 278, "2024   █████████░", 12, GREEN),
    txt(bx + 634, 306, "2025   ██████████", 12, GREEN),
    ...card(bx + 620, 374, 340, 156, "Documents"),
    txt(bx + 634, 410, "Certificate 2025 · PDF", 12, MUTED),
    txt(bx + 634, 434, "Audit summary 2025 · PDF", 12, MUTED),
    txt(bx + 634, 458, "Invoice INV-2026-0412 · Paid", 12, MUTED),
  ]);
}

/** A task row inside the dashboard task card. */
function taskRow(x: number, y: number, text: string, badge: string, tone: "neutral" | "green" | "amber" | "dark" | "grey"): Skeleton {
  return [
    rect(x, y, 552, 32, { backgroundColor: "#faf9fc", strokeColor: LINE, roundness: { type: 2 } }),
    txt(x + 12, y + 9, text, 12, INK),
    pill(x + 440, y + 5, badge, tone),
  ];
}

/** 06 · Assessment workspace — question card + section rail. */
function assessmentWorkspace(x: number): Skeleton {
  return screen(6, "Assessment workspace", x, (bx) => [
    ...navBar(bx, 0, AW, "Assessment", "Member"),
    txt(bx + 20, 70, "Eco-Rating 2026 · Section 4 of 9 · Energy", 15, INK),
    pill(bx + AW - 300, 72, "Autosaved 2 min ago", "grey"),
    button(bx + AW - 150, 66, 132, "Save & exit", "ghost"),
    // progress bar
    rect(bx + 20, 100, 700, 6, { backgroundColor: "#ece9f2", strokeColor: "#ece9f2", roundness: { type: 3 } }),
    rect(bx + 20, 100, 310, 6, { backgroundColor: GREEN, strokeColor: GREEN, roundness: { type: 3 } }),
    // question card
    ...card(bx + 20, 128, 700, 300),
    txt(bx + 36, 146, "QUESTION 4.2 · WEIGHT 5 · EVIDENCE REQUIRED", 9.5, FAINT),
    txt(bx + 36, 166, "Is a sub-metering program in place for major loads?", 15, INK),
    pill(bx + 36, 200, "Yes", "dark"),
    pill(bx + 86, 200, "No", "neutral"),
    pill(bx + 128, 200, "Not applicable", "neutral"),
    txt(bx + 36, 240, "EVIDENCE · 1 OF 1 ATTACHED", 9.5, FAINT),
    rect(bx + 36, 258, 420, 36, { label: lbl("Lorem_SubMeter_2025.pdf · 1.2 MB · 12 months", 11.5, MUTED) }),
    button(bx + 466, 258, 90, "From library", "ghost"),
    button(bx + 562, 258, 72, "Add file", "ghost"),
    button(bx + 36, 310, 70, "Back · 4.1", "ghost"),
    button(bx + 640, 310, 70, "Next · 4.3", "primary"),
    // help panel
    rect(bx + 36, 360, 668, 50, { backgroundColor: "#f6f3fb", strokeColor: "#ece6f6", roundness: { type: 2 } }),
    txt(bx + 50, 376, "A sub-metering program measures electricity, gas or water for individual systems.", 11, MUTED),
    // section rail
    ...sectionRail(bx + 740, 128, 220, 300, [
      ["1 Corporate management ✓", false], ["2 Housekeeping ✓", false], ["3 Food & beverage ✓", false],
      ["4 Energy · 46%", true], ["5 Water", false], ["6 Waste", false],
      ["7 Indoor air quality", false], ["8 Community outreach", false], ["9 Building infrastructure", false],
    ]),
  ]);
}

/** 07 · Evidence library — summary tiles + a file table with status pills. */
function evidenceLibrary(x: number): Skeleton {
  return screen(7, "Evidence library", x, (bx) => [
    ...navBar(bx, 0, AW, "Evidence", "Member"),
    txt(bx + 20, 72, "Evidence library · 23 files", 16, INK),
    rect(bx + AW - 330, 66, 100, 30, { label: lbl("Type · All", 11.5, MUTED) }),
    rect(bx + AW - 222, 66, 100, 30, { label: lbl("Cycle · All", 11.5, MUTED) }),
    button(bx + AW - 90, 66, 72, "Upload", "primary"),
    ...metricTile(bx + 20, 108, 228, "Linked to 2026", "11", ""),
    ...metricTile(bx + 262, 108, 228, "Reusable", "8", ""),
    ...metricTile(bx + 504, 108, 228, "Expiring in 90 days", "2", ""),
    ...metricTile(bx + 746, 108, 214, "Requested by auditor", "1", ""),
    ...dataTable(bx + 20, 208, 940,
      ["File", "Linked questions", "Type", "Valid until", "Status"],
      [
        ["Lorem_SubMeter_2025.pdf", "4.2 · 4.5", "Utility report", "Dec 2026", "Verified"],
        ["Environmental_Policy_v3.pdf", "1.1 · 1.4 · 8.2", "Policy", "Mar 2027", "Verified"],
        ["Water_Consumption_2025.xlsx", "5.1", "Utility report", "—", "Requested"],
        ["Boiler_Service_Cert.pdf", "4.7", "Certificate", "Nov 2026", "Expiring"],
        ["Staff_Training_Log_2025.pdf", "1.6", "Record", "—", "Unlinked"],
      ], 4),
  ]);
}

/**
 * Build the whole pack: the three fully-detailed member screens side by side.
 * (The remaining key screens follow the same kit; this is the first batch — the
 * three richest member screens, proving the component system end to end.)
 */
export function gkgPackSkeleton(): Skeleton {
  const x0 = 80;
  return [
    ...memberDashboard(x0),
    ...assessmentWorkspace(x0 + AW + GAP),
    ...evidenceLibrary(x0 + (AW + GAP) * 2),
  ];
}

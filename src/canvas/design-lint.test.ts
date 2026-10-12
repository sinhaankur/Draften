import { describe, expect, it } from "vitest";

import { designLint, contrastRatio, lintSummary, type LintEl } from "./design-lint";

// a frame at (0,0) 390x844 (mobile) to anchor artboard-relative checks
const frame: LintEl = { id: "f", type: "frame", x: 0, y: 0, width: 390, height: 844, backgroundColor: "#ffffff" };

function run(els: LintEl[], styleColors: string[] = [], dict: string[] = []) {
  return designLint([frame, ...els], styleColors, dict);
}

describe("designLint — the 7 checks", () => {
  it("1. flags a misspelling and its fix corrects the word with casing", () => {
    const issues = run([{ id: "t", type: "text", x: 8, y: 8, width: 200, height: 20, text: "Teh welcom screen", strokeColor: "#000", frameId: "f" }]);
    const spell = issues.find((i) => i.kind === "Spelling")!;
    expect(spell).toBeTruthy();
    expect(spell.word).toBe("teh");
    expect(spell.fix().text).toContain("The"); // casing preserved
  });

  it("honours the ignore dictionary for spelling", () => {
    const issues = run([{ id: "t", type: "text", x: 8, y: 8, width: 200, height: 20, text: "welcom", strokeColor: "#000", frameId: "f" }], [], ["welcom"]);
    expect(issues.find((i) => i.kind === "Spelling")).toBeUndefined();
  });

  it("2. flags low contrast and its fix swaps to readable ink", () => {
    const issues = run([{ id: "t", type: "text", x: 8, y: 8, width: 200, height: 20, text: "faint", strokeColor: "#eeeeee", fontSize: 14, frameId: "f" }]);
    const c = issues.find((i) => i.kind === "Low contrast")!;
    expect(c).toBeTruthy();
    expect(c.severity).toBe("error");
    expect(c.fix().strokeColor).toBe("#1d1d1b"); // white bg → dark ink
  });

  it("2b. large text needs only 3:1 (not flagged where small text would be)", () => {
    const grey = "#949494";
    const small = run([{ id: "s", type: "text", x: 8, y: 8, width: 200, height: 30, text: "hi", strokeColor: grey, fontSize: 14, frameId: "f" }]);
    const large = run([{ id: "l", type: "text", x: 8, y: 8, width: 200, height: 40, text: "hi", strokeColor: grey, fontSize: 28, frameId: "f" }]);
    expect(small.some((i) => i.kind === "Low contrast")).toBe(true);
    expect(large.some((i) => i.kind === "Low contrast")).toBe(false);
  });

  it("3. flags text that may clip and its fix grows the height", () => {
    const issues = run([{ id: "t", type: "text", x: 8, y: 8, width: 200, height: 10, text: "big", strokeColor: "#000", fontSize: 24, frameId: "f" }]);
    const clip = issues.find((i) => i.kind === "Text may clip")!;
    expect(clip).toBeTruthy();
    expect(clip.fix().height).toBeGreaterThan(10);
  });

  it("4. flags an element outside its artboard and its fix moves it inside", () => {
    const issues = run([{ id: "r", type: "rectangle", x: 380, y: 8, width: 100, height: 100, backgroundColor: "#ccc", frameId: "f" }]);
    const out = issues.find((i) => i.kind === "Outside artboard")!;
    expect(out).toBeTruthy();
    const fix = out.fix();
    expect((fix.x ?? 0) + (fix.width ?? 100)).toBeLessThanOrEqual(frame.width + 0.5);
  });

  it("5. flags an unstyled color (fill not in the token set), none when it matches", () => {
    const off = run([{ id: "r", type: "rectangle", x: 8, y: 8, width: 100, height: 100, backgroundColor: "#ff00ff", frameId: "f" }], ["#3d6b5f", "#ffffff"]);
    expect(off.some((i) => i.kind === "Unstyled color")).toBe(true);
    const ok = run([{ id: "r", type: "rectangle", x: 8, y: 8, width: 100, height: 100, backgroundColor: "#3d6b5f", frameId: "f" }], ["#3d6b5f", "#ffffff"]);
    expect(ok.some((i) => i.kind === "Unstyled color")).toBe(false);
  });

  it("6. flags a small hit target on a mobile artboard and its fix makes it 44px", () => {
    const issues = run([{ id: "b", type: "rectangle", x: 8, y: 8, width: 24, height: 24, backgroundColor: "#3d6b5f", text: "x", frameId: "f" }]);
    const hit = issues.find((i) => i.kind === "Small hit target")!;
    expect(hit).toBeTruthy();
    expect(hit.fix().width).toBe(44);
    expect(hit.fix().height).toBe(44);
  });

  it("7. flags off-grid coordinates and its fix snaps to the 4pt grid", () => {
    const issues = run([{ id: "r", type: "rectangle", x: 13, y: 7, width: 100, height: 100, backgroundColor: "#ccc", frameId: "f" }]);
    const grid = issues.find((i) => i.kind === "Off the 4pt grid")!;
    expect(grid).toBeTruthy();
    expect(grid.severity).toBe("note");
    expect(grid.fix().x).toBe(12);
    expect(grid.fix().y).toBe(8);
  });
});

describe("designLint — scope + summary", () => {
  it("skips frames, groups and deleted elements", () => {
    const issues = designLint([
      frame,
      { id: "g", type: "group", x: 1, y: 1, width: 10, height: 10 },
      { id: "d", type: "rectangle", x: 13, y: 13, width: 10, height: 10, isDeleted: true },
    ]);
    expect(issues.length).toBe(0);
  });

  it("a frameless element skips the artboard-relative checks but still grid-checks", () => {
    const issues = designLint([{ id: "r", type: "rectangle", x: 13, y: 7, width: 10, height: 10, backgroundColor: "#ccc" }]);
    expect(issues.some((i) => i.kind === "Outside artboard")).toBe(false);
    expect(issues.some((i) => i.kind === "Off the 4pt grid")).toBe(true);
  });

  it("lintSummary counts by severity", () => {
    const issues = run([{ id: "t", type: "text", x: 13, y: 7, width: 200, height: 20, text: "Teh faint", strokeColor: "#eee", fontSize: 14, frameId: "f" }]);
    const s = lintSummary(issues);
    expect(s.error).toBeGreaterThanOrEqual(1);  // low contrast
    expect(s.warning).toBeGreaterThanOrEqual(1); // spelling
    expect(s.note).toBeGreaterThanOrEqual(1);    // off-grid
  });

  it("contrastRatio: black on white is 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });
});

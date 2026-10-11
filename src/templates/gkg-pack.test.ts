import { describe, expect, it } from "vitest";

import { gkgPackSkeleton } from "./gkg-pack";

/**
 * The GKG pack is a semantic PDF→design rebuild. These guard that the generated
 * skeleton is structurally valid (frames wrap their children, finite geometry, no
 * empty text) so it renders as a real editable design file, not a broken trace.
 */
describe("gkgPackSkeleton", () => {
  const sk = gkgPackSkeleton();

  it("produces a non-trivial skeleton", () => {
    expect(sk.length).toBeGreaterThan(100);
  });

  it("has exactly three key-screen frames with names", () => {
    const frames = sk.filter((e) => e.type === "frame");
    expect(frames.length).toBe(3);
    const names = frames.map((f) => f.name as string);
    expect(names).toContain("05 · Member dashboard");
    expect(names).toContain("06 · Assessment workspace");
    expect(names).toContain("07 · Evidence library");
  });

  it("every frame lists children that exist in the skeleton", () => {
    const ids = new Set(sk.filter((e) => e.id).map((e) => e.id as string));
    for (const f of sk.filter((e) => e.type === "frame")) {
      const kids = (f.children as string[]) ?? [];
      expect(kids.length).toBeGreaterThan(0);
      for (const k of kids) expect(ids.has(k)).toBe(true);
    }
  });

  it("all geometry is finite (no NaN from a bad helper)", () => {
    for (const e of sk) {
      for (const k of ["x", "y", "width", "height"]) {
        const v = e[k];
        if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it("no text element is empty (every label carries content)", () => {
    for (const e of sk) {
      if (e.type === "text") expect((e.text as string).length).toBeGreaterThan(0);
    }
  });

  it("the three artboards don't overlap (laid out left to right)", () => {
    const frames = sk.filter((e) => e.type === "frame").sort((a, b) => (a.x as number) - (b.x as number));
    for (let i = 1; i < frames.length; i++) {
      const prevRight = (frames[i - 1].x as number) + (frames[i - 1].width as number);
      expect(frames[i].x as number).toBeGreaterThanOrEqual(prevRight);
    }
  });

  it("uses the shared status vocabulary (Verified / Requested / Expiring pills render)", () => {
    // the evidence table emits these as pill labels
    const labels = sk.map((e) => (e.label as { text?: string } | undefined)?.text).filter(Boolean);
    expect(labels).toContain("Verified");
    expect(labels).toContain("Requested");
    expect(labels).toContain("Expiring");
  });
});

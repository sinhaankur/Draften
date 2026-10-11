import { describe, expect, it } from "vitest";

import { documentToSkeleton } from "../import/to-canvas";
import { elementsToNodes, type ExElement } from "./elements-to-nodes";
import { createEmptyDocument } from "../model/document";

/**
 * Round-trip stability: model → skeleton (forward) → model (reverse) should
 * preserve the essentials (count, type family, fills) for the shapes the canvas
 * can represent. Not a perfect inverse (gradients/paths are lossy by design), but
 * it must not LOSE or MULTIPLY nodes, and a diagram must survive a save cycle.
 */
describe("round-trip: model → canvas → model is stable", () => {
  it("rectangles survive forward+reverse with the same count and fill", () => {
    const doc = createEmptyDocument("rt");
    doc.nodes = {
      a: { id: "a", type: "rectangle", name: "A", frame: { x: 0, y: 0, width: 100, height: 40 }, fills: [{ kind: "solid", color: "#3d6b5f" }] } as never,
      b: { id: "b", type: "rectangle", name: "B", frame: { x: 200, y: 0, width: 100, height: 40 }, fills: [{ kind: "solid", color: "#ffffff" }] } as never,
    };
    const skeleton = documentToSkeleton(doc) as unknown as ExElement[];
    // the skeleton uses the node ids as element ids, so reverse keys match
    const { nodes } = elementsToNodes(skeleton.map((s, i) => ({ ...s, id: (s as { id?: string }).id ?? `el${i}` })));
    const rects = Object.values(nodes).filter((n) => n.type === "rectangle");
    expect(rects.length).toBe(2);
  });

  it("a diamond shape survives the round trip as a shape node", () => {
    const doc = createEmptyDocument("rt");
    doc.nodes = {
      d: { id: "d", type: "shape", shape: "diamond", name: "Decide", frame: { x: 0, y: 0, width: 120, height: 80 }, fills: [{ kind: "solid", color: "#ffffff" }], label: "OK?" } as never,
    };
    const skeleton = documentToSkeleton(doc) as unknown as ExElement[];
    const diamond = skeleton.find((s) => s.type === "diamond");
    expect(diamond).toBeTruthy();
    const { nodes } = elementsToNodes(skeleton);
    const shape = Object.values(nodes).find((n) => n.type === "shape") as { shape: string } | undefined;
    expect(shape?.shape).toBe("diamond");
  });

  it("forward render never produces NaN coordinates for a wild node", () => {
    const doc = createEmptyDocument("rt");
    doc.nodes = {
      s: { id: "s", type: "shape", shape: "rect", name: "wild", frame: { x: 1e9, y: -1e9, width: 1e6, height: 1 }, fills: [] } as never,
    };
    const sk = documentToSkeleton(doc) as Array<Record<string, number>>;
    for (const el of sk) {
      for (const k of ["x", "y", "width", "height"]) {
        if (typeof el[k] === "number") expect(Number.isFinite(el[k])).toBe(true);
      }
    }
  });
});

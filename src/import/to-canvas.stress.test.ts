import { describe, expect, it } from "vitest";

import { documentToSkeleton } from "./to-canvas";
import { createEmptyDocument } from "../model/document";

/**
 * Adversarial / malformed inputs — a document from a buggy importer or a
 * half-built AI action WILL have missing fields. documentToSkeleton must never
 * throw (one bad node would blank the whole canvas). These are the regressions
 * found by stress-testing the diagram render cases on 2026-10-11.
 */
function render(nodes: Record<string, unknown>) {
  const doc = createEmptyDocument("stress");
  doc.nodes = nodes as never;
  return () => documentToSkeleton(doc);
}

describe("documentToSkeleton — never throws on malformed diagram nodes", () => {
  it("shape with no fills / no label / no shape kind", () => {
    expect(render({ s: { id: "s", type: "shape", name: "x", frame: { x: 0, y: 0, width: 50, height: 50 } } })).not.toThrow();
  });

  it("connector with NO from/to at all (regression: used to crash on c.from.point)", () => {
    expect(render({ c: { id: "c", type: "connector", name: "e", frame: { x: 0, y: 0, width: 10, height: 10 } } })).not.toThrow();
  });

  it("connector with only `from`, no `to`", () => {
    expect(render({ c: { id: "c", type: "connector", name: "e", frame: { x: 0, y: 0, width: 10, height: 10 }, from: { nodeId: "a" } } })).not.toThrow();
  });

  it("connector pointing at nonexistent node ids", () => {
    expect(render({ c: { id: "c", type: "connector", name: "e", frame: { x: 0, y: 0, width: 100, height: 10 }, from: { nodeId: "ghost" }, to: { nodeId: "void" } } })).not.toThrow();
  });

  it("sticky with no text and no fill", () => {
    expect(render({ n: { id: "n", type: "sticky", name: "", frame: { x: 0, y: 0, width: 10, height: 10 } } })).not.toThrow();
  });

  it("journeyStage with no action/touchpoint arrays", () => {
    expect(render({ j: { id: "j", type: "journeyStage", name: "s", frame: { x: 0, y: 0, width: 10, height: 10 } } })).not.toThrow();
  });

  it("zero / negative size frame", () => {
    expect(render({ s: { id: "s", type: "shape", shape: "rect", name: "z", frame: { x: 0, y: 0, width: 0, height: -5 }, fills: [] } })).not.toThrow();
  });

  it("cyclic parentId (a→b→a) terminates (worldXY guard)", () => {
    expect(render({
      a: { id: "a", type: "rectangle", name: "a", frame: { x: 0, y: 0, width: 10, height: 10 }, fills: [], parentId: "b" },
      b: { id: "b", type: "rectangle", name: "b", frame: { x: 0, y: 0, width: 10, height: 10 }, fills: [], parentId: "a" },
    })).not.toThrow();
  });

  it("a connector with no endpoints still emits exactly one arrow element", () => {
    const doc = createEmptyDocument("stress");
    doc.nodes = { c: { id: "c", type: "connector", name: "e", frame: { x: 0, y: 0, width: 10, height: 10 } } } as never;
    const sk = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    const arrows = sk.filter((s) => s.type === "arrow");
    expect(arrows.length).toBe(1);
    expect(arrows[0].start).toBeUndefined(); // no binding when no nodeId
  });
});

import { describe, expect, it } from "vitest";

import { elementsToNodes, reconcileScene, type ExElement } from "./elements-to-nodes";
import { createEmptyDocument } from "../model/document";

function rect(id: string, over: Partial<ExElement> = {}): ExElement {
  return { id, type: "rectangle", x: 10, y: 20, width: 100, height: 40, strokeColor: "#000000", backgroundColor: "#ffffff", ...over };
}

describe("elementsToNodes", () => {
  it("maps a rectangle to a rectangle node with fills, stroke and frame", () => {
    const { nodes, rootIds } = elementsToNodes([rect("r1")]);
    expect(rootIds).toEqual(["r1"]);
    const n = nodes.r1;
    expect(n.type).toBe("rectangle");
    expect(n.frame).toEqual({ x: 10, y: 20, width: 100, height: 40 });
    expect((n as { fills: unknown[] }).fills).toEqual([{ kind: "solid", color: "#ffffff" }]);
  });

  it("treats transparent background as no fill", () => {
    const { nodes } = elementsToNodes([rect("r1", { backgroundColor: "transparent" })]);
    expect((nodes.r1 as { fills: unknown[] }).fills).toEqual([]);
  });

  it("carries opacity (0..100 → 0..1) and rotation (radians)", () => {
    const { nodes } = elementsToNodes([rect("r1", { opacity: 50, angle: 1.57 })]);
    expect(nodes.r1.opacity).toBeCloseTo(0.5);
    expect(nodes.r1.rotation).toBeCloseTo(1.57);
  });

  it("uses customData.name as the layer name, with a type fallback", () => {
    const named = elementsToNodes([rect("r1", { customData: { name: "Primary button" } })]);
    expect(named.nodes.r1.name).toBe("Primary button");
    const unnamed = elementsToNodes([rect("r2")]);
    expect(unnamed.nodes.r2.name).toBe("Rectangle");
  });

  it("folds bound text into its container instead of emitting a node", () => {
    const { nodes, rootIds } = elementsToNodes([
      rect("box"),
      { id: "t1", type: "text", x: 0, y: 0, text: "Continue", containerId: "box" },
    ]);
    expect(rootIds).toEqual(["box"]);
    expect(nodes.t1).toBeUndefined();
    expect(nodes.box.name).toBe("Continue");
  });

  it("maps a line to a path node with an absolute SVG d", () => {
    const { nodes } = elementsToNodes([
      { id: "l1", type: "line", x: 5, y: 5, strokeColor: "#333333", points: [[0, 0], [10, 0], [10, 10]] },
    ]);
    const n = nodes.l1 as { type: string; d: string };
    expect(n.type).toBe("path");
    expect(n.d).toBe("M5 5 L15 5 L15 15");
  });

  it("maps a bound arrow to a connector with from/to node ids", () => {
    const { nodes } = elementsToNodes([
      rect("a"), rect("b", { x: 300 }),
      { id: "arr", type: "arrow", x: 0, y: 0, points: [[0, 0], [100, 0]], startBinding: { elementId: "a" }, endBinding: { elementId: "b" } },
    ]);
    const c = nodes.arr as { type: string; from: { nodeId: string }; to: { nodeId: string } };
    expect(c.type).toBe("connector");
    expect(c.from.nodeId).toBe("a");
    expect(c.to.nodeId).toBe("b");
  });

  it("wires frame children via frameId", () => {
    const { nodes, rootIds } = elementsToNodes([
      { id: "f", type: "frame", x: 0, y: 0, width: 400, height: 800 },
      rect("child", { frameId: "f" }),
    ]);
    expect(rootIds).toEqual(["f"]);
    expect(nodes.child.parentId).toBe("f");
    expect(nodes.f.children).toContain("child");
  });

  it("skips deleted elements", () => {
    const { nodes } = elementsToNodes([rect("gone", { isDeleted: true }), rect("live")]);
    expect(nodes.gone).toBeUndefined();
    expect(nodes.live).toBeDefined();
  });

  it("maps an image to an image node referencing its file id", () => {
    const { nodes } = elementsToNodes([{ id: "img", type: "image", x: 0, y: 0, width: 50, height: 50, fileId: "file123" }]);
    const n = nodes.img as { type: string; src: string };
    expect(n.type).toBe("image");
    expect(n.src).toBe("excalidraw-file://file123");
  });

  it("maps a diamond back to a diagram shape node (round-trips flowchart shapes)", () => {
    const { nodes } = elementsToNodes([
      { id: "d1", type: "diamond", x: 0, y: 0, width: 120, height: 80, backgroundColor: "#ffffff" },
      { id: "t1", type: "text", x: 0, y: 0, text: "Yes?", containerId: "d1" },
    ]);
    const n = nodes.d1 as { type: string; shape: string; label?: string };
    expect(n.type).toBe("shape");
    expect(n.shape).toBe("diamond");
    expect(n.label).toBe("Yes?");
  });
});

describe("reconcileScene", () => {
  it("replaces nodes + root board children while keeping document identity", () => {
    const doc = createEmptyDocument("my-app");
    const next = reconcileScene(doc, [rect("r1"), rect("r2", { x: 200 })]);
    expect(next.id).toBe(doc.id);
    expect(next.name).toBe("my-app");
    expect(Object.keys(next.nodes).sort()).toEqual(["r1", "r2"]);
    expect(next.boards[0].children.sort()).toEqual(["r1", "r2"]);
    expect(next.updatedAt).not.toBe(doc.updatedAt);
  });

  it("keeps frame-parented nodes OUT of the board root list", () => {
    const doc = createEmptyDocument();
    const next = reconcileScene(doc, [
      { id: "f", type: "frame", x: 0, y: 0, width: 400, height: 800 },
      rect("child", { frameId: "f" }),
    ]);
    expect(next.boards[0].children).toContain("f");
    expect(next.boards[0].children).not.toContain("child");
  });
});

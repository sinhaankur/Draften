import { describe, expect, it } from "vitest";

import { elementsToNodes, reconcileScene, type ExElement } from "./elements-to-nodes";
import { createEmptyDocument } from "../model/document";

/**
 * Adversarial inputs for the reverse bridge — the live Excalidraw scene can carry
 * elements with missing fields, self-references and dangling bindings. Reconciling
 * must never throw (it runs on every save) and must produce valid nodes.
 */
describe("elementsToNodes — never throws on malformed scenes", () => {
  it("element missing width/height/colors", () => {
    expect(() => elementsToNodes([{ id: "e", type: "rectangle", x: 0, y: 0 } as ExElement])).not.toThrow();
  });

  it("text bound to a nonexistent container is emitted, not dropped silently", () => {
    const { nodes } = elementsToNodes([{ id: "t", type: "text", x: 0, y: 0, text: "hi", containerId: "ghost" } as ExElement]);
    // the container doesn't exist, so the text is NOT folded away — it stands alone
    expect(nodes.t?.type).toBe("text");
  });

  it("arrow with no points", () => {
    expect(() => elementsToNodes([{ id: "a", type: "arrow", x: 0, y: 0 } as ExElement])).not.toThrow();
  });

  it("frameId pointing to itself does not self-parent into a loop", () => {
    const { nodes } = elementsToNodes([{ id: "f", type: "rectangle", x: 0, y: 0, width: 5, height: 5, frameId: "f" } as ExElement]);
    // frameId === own id: it references a non-frame element, so it should not list itself as its own child
    expect(nodes.f?.children ?? []).not.toContain("f");
  });

  it("empty scene reconciles to an empty-but-valid document", () => {
    const doc = createEmptyDocument();
    const next = reconcileScene(doc, []);
    expect(Object.keys(next.nodes).length).toBe(0);
    expect(next.id).toBe(doc.id);
    expect(next.boards.length).toBeGreaterThan(0);
  });

  it("a huge scene (2000 elements) reconciles without error", () => {
    const els: ExElement[] = Array.from({ length: 2000 }, (_, i) => ({
      id: `r${i}`, type: "rectangle", x: i, y: i, width: 10, height: 10, backgroundColor: "#fff", strokeColor: "#000",
    }));
    expect(() => elementsToNodes(els)).not.toThrow();
    const { nodes } = elementsToNodes(els);
    expect(Object.keys(nodes).length).toBe(2000);
  });
});

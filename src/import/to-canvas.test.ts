import { describe, expect, it } from "vitest";
import { documentToSkeleton, flattenPathD } from "./to-canvas";
import { createEmptyDocument } from "../model/document";

describe("flattenPathD", () => {
  it("flattens M/L/Z into polyline points", () => {
    const pts = flattenPathD("M 0 0 L 10 0 L 10 10 Z");
    expect(pts[0]).toEqual([0, 0]);
    expect(pts[1]).toEqual([10, 0]);
    expect(pts[pts.length - 1]).toEqual([0, 0]); // Z returns to start
  });
  it("samples a cubic bezier into multiple points", () => {
    const pts = flattenPathD("M 0 0 C 0 10 10 10 10 0");
    expect(pts.length).toBeGreaterThan(3);
    expect(pts[pts.length - 1][0]).toBeCloseTo(10);
  });
});

describe("documentToSkeleton — imported doc → canvas", () => {
  it("converts frame, rect, ellipse and text nodes", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      f1: { id: "f1", type: "frame", name: "Artboard", frame: { x: 0, y: 0, width: 400, height: 300 }, fills: [{ kind: "solid", color: "#ffffff" }], children: ["r1", "t1"] } as never,
      r1: { id: "r1", type: "rectangle", name: "Box", frame: { x: 20, y: 20, width: 100, height: 40 }, fills: [{ kind: "solid", color: "#3d6b5f" }], cornerRadius: 8, parentId: "f1" } as never,
      t1: { id: "t1", type: "text", name: "Label", frame: { x: 20, y: 80, width: 200, height: 20 }, text: "Hello", fills: [{ kind: "solid", color: "#111111" }], style: { fontSize: 18 }, parentId: "f1" } as never,
    };
    const sk = documentToSkeleton(doc);
    expect(sk.length).toBe(3);
    const types = sk.map((s) => s.type);
    expect(types).toContain("rectangle");
    expect(types).toContain("text");
    // the text node keeps its content + size
    const text = sk.find((s) => s.type === "text") as Record<string, unknown>;
    expect(text.text).toBe("Hello");
    expect(text.fontSize).toBe(18);
  });

  it("carries stroke, opacity and rotation onto the canvas element", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      r1: {
        id: "r1", type: "rectangle", name: "Box",
        frame: { x: 0, y: 0, width: 100, height: 40 },
        fills: [{ kind: "solid", color: "#3d6b5f" }],
        stroke: { paint: { kind: "solid", color: "#ff0000" }, width: 3 },
        opacity: 0.5, rotation: Math.PI / 4,
      } as never,
    };
    const [rect] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(rect.strokeColor).toBe("#ff0000");
    expect(rect.strokeWidth).toBe(3);
    expect(rect.opacity).toBe(50); // 0..1 → 0..100
    expect(rect.angle).toBeCloseTo(Math.PI / 4);
  });

  it("approximates a linear gradient fill as its middle stop", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      r1: {
        id: "r1", type: "rectangle", name: "Grad",
        frame: { x: 0, y: 0, width: 100, height: 40 },
        fills: [{ kind: "linear", angle: 90, stops: [{ offset: 0, color: "#000000" }, { offset: 1, color: "#ffffff" }] }],
      } as never,
    };
    const [rect] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(rect.backgroundColor).toBe("#000000"); // mid of a 2-stop gradient
  });

  it("renders an image node as a labelled placeholder box (no inline bytes)", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      i1: { id: "i1", type: "image", name: "Avatar", frame: { x: 0, y: 0, width: 80, height: 80 }, src: "figma://image/abc" } as never,
    };
    const sk = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(sk.map((s) => s.type)).toEqual(["rectangle", "text"]);
    expect(sk[1].text).toBe("Avatar");
  });

  it("renders a data-URI image node (e.g. a rasterized PDF page) as a real image element", () => {
    const doc = createEmptyDocument("test");
    const dataUrl = "data:image/png;base64,AAAA";
    doc.nodes = {
      pg: { id: "pg", type: "image", name: "Page 1", frame: { x: 0, y: 0, width: 612, height: 792 }, src: dataUrl, fit: "fill" } as never,
    };
    const [img] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(img.type).toBe("image");
    expect(img.fileId).toBe("pg");
    expect(img._dataURL).toBe(dataUrl); // carried for drawSkeletonOnCanvas to register
    expect(img.status).toBe("saved"); // REQUIRED — a "pending" image renders blank
    expect(img.width).toBe(612);
  });

  it("renders a path node as an editable line (polyline points, relative to origin)", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      p1: {
        id: "p1", type: "path", name: "Path",
        frame: { x: 50, y: 500, width: 350, height: 150 },
        d: "M 50 600 L 400 650 L 300 500",
        fills: [{ kind: "none" }],
        stroke: { paint: { kind: "solid", color: "#0000ff" }, width: 3 },
      } as never,
    };
    const [line] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(line.type).toBe("line");
    expect(line.strokeColor).toBe("#0000ff");
    expect(line.strokeWidth).toBe(3);
    const pts = line.points as Array<[number, number]>;
    expect(pts[0]).toEqual([0, 100]); // (50,600) - origin (50,500)
    expect(pts[1]).toEqual([350, 150]); // (400,650) - (50,500)
  });

  it("draws the artboard sheet in the board's real background colour", () => {
    const doc = createEmptyDocument("test");
    doc.boards = [
      { id: "b1", name: "Page 1", kind: "design", children: [], frame: { x: 0, y: 0, width: 400, height: 300 }, background: "#101418" },
    ] as never;
    doc.nodes = {};
    const [sheet] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(sheet.type).toBe("rectangle");
    expect(sheet.backgroundColor).toBe("#101418");
    expect(sheet.width).toBe(400);
  });

  it("offsets board-parented nodes by the artboard frame (pages don't overlap)", () => {
    const doc = createEmptyDocument("test");
    // two PDF-style pages side by side; a text node parented to the 2nd board
    doc.boards = [
      { id: "p1", name: "Page 1", kind: "design", children: [], frame: { x: 0, y: 0, width: 600, height: 800 } },
      { id: "p2", name: "Page 2", kind: "design", children: ["t2"], frame: { x: 660, y: 0, width: 600, height: 800 } },
    ] as never;
    doc.nodes = {
      t2: { id: "t2", type: "text", name: "On page 2", frame: { x: 20, y: 30, width: 100, height: 20 }, text: "Hi", fills: [{ kind: "solid", color: "#000" }], parentId: "p2" } as never,
    };
    const sk = documentToSkeleton(doc) as Array<Record<string, number | string>>;
    const text = sk.find((s) => s.type === "text") as Record<string, number>;
    expect(text.x).toBe(680); // 660 (board 2) + 20 (local)
    expect(text.y).toBe(30);
  });

  it("flattens child coordinates to world space (parent offset added)", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      f1: { id: "f1", type: "frame", name: "F", frame: { x: 100, y: 100, width: 200, height: 200 }, fills: [{ kind: "none" }], children: ["r1"] } as never,
      r1: { id: "r1", type: "rectangle", name: "R", frame: { x: 10, y: 10, width: 50, height: 50 }, fills: [{ kind: "solid", color: "#000000" }], parentId: "f1" } as never,
    };
    const sk = documentToSkeleton(doc);
    const rect = sk.find((s) => (s as { width?: number }).width === 50) as Record<string, number>;
    expect(rect.x).toBe(110); // 100 (parent) + 10 (child)
    expect(rect.y).toBe(110);
  });
});

describe("documentToSkeleton — diagram node types render as themselves", () => {
  it("renders a diamond shape with a centred label", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      s1: { id: "s1", type: "shape", name: "Decision", shape: "diamond", frame: { x: 0, y: 0, width: 120, height: 80 }, fills: [{ kind: "solid", color: "#ffffff" }], label: "Yes?" } as never,
    };
    const [el] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(el.type).toBe("diamond");
    expect((el.label as { text: string }).text).toBe("Yes?");
  });

  it("renders a non-native shape (cylinder) as a rounded rectangle, label kept", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      s1: { id: "s1", type: "shape", name: "DB", shape: "cylinder", frame: { x: 0, y: 0, width: 100, height: 120 }, fills: [{ kind: "solid", color: "#eef4f2" }], label: "Database" } as never,
    };
    const [el] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(el.type).toBe("rectangle");
    expect(el.roundness).toBeTruthy();
    expect((el.label as { text: string }).text).toBe("Database");
  });

  it("renders a connector as an arrow bound to its from/to nodes", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      a: { id: "a", type: "shape", name: "A", shape: "rect", frame: { x: 0, y: 0, width: 80, height: 40 }, fills: [{ kind: "solid", color: "#fff" }] } as never,
      b: { id: "b", type: "shape", name: "B", shape: "rect", frame: { x: 300, y: 0, width: 80, height: 40 }, fills: [{ kind: "solid", color: "#fff" }] } as never,
      c: { id: "c", type: "connector", name: "edge", frame: { x: 0, y: 0, width: 300, height: 40 }, from: { nodeId: "a" }, to: { nodeId: "b" }, routing: "straight", stroke: { paint: { kind: "solid", color: "#333" }, width: 2 }, endArrow: "arrow" } as never,
    };
    const sk = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    const arrow = sk.find((s) => s.type === "arrow")!;
    expect(arrow).toBeTruthy();
    expect((arrow.start as { id: string }).id).toBe("a");
    expect((arrow.end as { id: string }).id).toBe("b");
    expect(arrow.endArrowhead).toBe("arrow");
    expect(arrow.startArrowhead).toBeNull();
  });

  it("renders a sticky note as a solid rounded card with its text", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      n1: { id: "n1", type: "sticky", name: "Idea", frame: { x: 0, y: 0, width: 160, height: 160 }, text: "Try this", fill: { kind: "solid", color: "#fff6c2" } } as never,
    };
    const [el] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(el.type).toBe("rectangle");
    expect(el.backgroundColor).toBe("#fff6c2");
    expect(el.roundness).toBeTruthy();
    expect((el.label as { text: string }).text).toBe("Try this");
  });

  it("renders a mind node as a labelled pill", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      m1: { id: "m1", type: "mindNode", name: "Root", frame: { x: 0, y: 0, width: 140, height: 44 }, text: "Central idea" } as never,
    };
    const [el] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(el.type).toBe("rectangle");
    expect(el.roundness).toBeTruthy();
    expect((el.label as { text: string }).text).toBe("Central idea");
  });

  it("renders a journey stage as a titled card with action/touchpoint lines", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      j1: { id: "j1", type: "journeyStage", name: "Awareness", title: "Awareness", frame: { x: 0, y: 0, width: 200, height: 260 }, actions: ["sees ad", "searches"], touchpoints: ["social"], emotion: 0.2, pains: [] } as never,
    };
    const sk = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    expect(sk[0].type).toBe("rectangle");         // the card
    const title = sk.find((s) => s.type === "text" && (s.text as string) === "Awareness");
    expect(title).toBeTruthy();                   // title text
    const rows = sk.find((s) => s.type === "text" && (s.text as string).includes("sees ad"));
    expect(rows).toBeTruthy();                     // stacked action/touchpoint lines
  });

  it("no longer sends diagram nodes to the fallback hairline box", () => {
    const doc = createEmptyDocument("test");
    doc.nodes = {
      n1: { id: "n1", type: "sticky", name: "S", frame: { x: 0, y: 0, width: 100, height: 100 }, text: "x", fill: { kind: "solid", color: "#fff6c2" } } as never,
    };
    const [el] = documentToSkeleton(doc) as Array<Record<string, unknown>>;
    // the fallback uses transparent background; a real sticky is solid yellow
    expect(el.backgroundColor).not.toBe("transparent");
  });
});

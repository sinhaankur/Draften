/**
 * elements-to-nodes — read the live Excalidraw scene back INTO Draften's model.
 *
 * documentToSkeleton (import/to-canvas.ts) projects the rich node model DOWN onto
 * Excalidraw's subset to draw it. That's one-way: once you edit on the canvas, the
 * live truth lives as Excalidraw elements and the DraftenDocument goes stale. This
 * is the return leg — it reconciles whatever Excalidraw currently holds back into
 * `Node[]` + boards, so saving, code-view, export and git all see your edits, not
 * the pre-edit document. Without it "open a Sketch file, edit it, save it back"
 * can't be closed.
 *
 * The forward projection is lossy by design (gradients → their middle stop, paths
 * → flattened polylines, tokens → resolved colours). So this is NOT a perfect
 * inverse and doesn't try to be: it faithfully captures what's on the canvas now
 * as valid model nodes. Token references and gradients that were flattened on the
 * way out stay flattened on the way back — that's honest, not a regression.
 *
 * © Ankur Sinha.
 */

import type { DraftenDocument } from "../model/document";
import type {
  ConnectorNode, EllipseNode, FrameNode, ImageNode, Node, Paint,
  PathNode, RectangleNode, ShapeNode, Stroke, TextNode,
} from "../model/node";

/** The subset of an Excalidraw element we read. Excalidraw's own type is huge and
 *  browser-coupled; we only touch these fields, so a structural type keeps this
 *  module (and its tests) free of the heavy @excalidraw/excalidraw import. */
export interface ExElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  angle?: number;
  opacity?: number; // 0..100
  strokeColor?: string;
  backgroundColor?: string;
  strokeWidth?: number;
  roundness?: { type: number } | null;
  // text
  text?: string;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  containerId?: string | null; // this text is bound INSIDE a shape
  boundElements?: Array<{ id: string; type: string }> | null;
  // line / draw
  points?: Array<[number, number]>;
  // arrow bindings
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
  // image
  fileId?: string | null;
  status?: string;
  // frames
  frameId?: string | null;
  // Draften layer name survives here (Excalidraw drops the bare `name` field)
  customData?: { name?: string } | null;
  isDeleted?: boolean;
}

const TRANSPARENT = "transparent";

/** An Excalidraw colour string → a Paint, treating "transparent"/empty as none. */
function paint(color: string | undefined): Paint {
  if (!color || color === TRANSPARENT) return { kind: "none" };
  return { kind: "solid", color };
}

/** fills[] from a background colour — [] when there's no visible fill. */
function fills(color: string | undefined): Paint[] {
  const p = paint(color);
  return p.kind === "none" ? [] : [p];
}

/** Excalidraw stroke → a Stroke, or undefined when there's effectively none. */
function stroke(el: ExElement): Stroke | undefined {
  const p = paint(el.strokeColor);
  if (p.kind === "none") return undefined;
  const width = el.strokeWidth ?? 1;
  if (width <= 0) return undefined;
  return { paint: p, width };
}

/** The transform/visibility fields shared by every node. opacity rides 0..100 on
 *  the element and 0..1 on the node; angle is radians on both. */
function base(el: ExElement): Pick<Node, "id" | "name" | "frame" | "rotation" | "opacity"> {
  const b: ReturnType<typeof base> = {
    id: el.id,
    name: el.customData?.name || defaultName(el),
    frame: { x: el.x, y: el.y, width: Math.max(0, el.width ?? 0), height: Math.max(0, el.height ?? 0) },
  };
  if (typeof el.angle === "number" && el.angle !== 0) b.rotation = el.angle;
  if (typeof el.opacity === "number" && el.opacity < 100) b.opacity = el.opacity / 100;
  return b;
}

/** A readable fallback layer name when the element carries none. */
function defaultName(el: ExElement): string {
  switch (el.type) {
    case "rectangle": return "Rectangle";
    case "diamond": return "Shape";
    case "ellipse": return "Ellipse";
    case "text": return (el.text || "Text").slice(0, 24);
    case "line": case "draw": case "freedraw": return "Path";
    case "arrow": return "Connector";
    case "image": return "Image";
    case "frame": return "Frame";
    default: return "Layer";
  }
}

/** Polyline points (relative to the element origin) → an absolute SVG `d`. The
 *  forward path flattened curves to segments, so a straight-segment path is the
 *  honest round-trip; we don't re-fit beziers we never had. */
function pointsToPathD(el: ExElement): string {
  const pts = el.points ?? [];
  if (pts.length < 2) return "";
  return pts
    .map(([px, py], i) => `${i === 0 ? "M" : "L"}${round(el.x + px)} ${round(el.y + py)}`)
    .join(" ");
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Reconcile a live Excalidraw scene into Draften model nodes.
 *
 * Returns a flat id→node map plus the ids that sit at the board root (everything
 * not bound inside another element). Bound text (a button/field label) is folded
 * onto its container as `label`/`text` rather than emitted as its own node, which
 * mirrors how the forward skeleton authored it.
 */
export function elementsToNodes(elements: readonly ExElement[]): {
  nodes: Record<string, Node>;
  rootIds: string[];
} {
  const live = elements.filter((e) => !e.isDeleted);
  const byId = new Map(live.map((e) => [e.id, e]));

  // Text bound inside a shape (containerId set) is that shape's label, not a node.
  const boundText = new Map<string, ExElement>(); // containerId → the text element
  for (const el of live) {
    if (el.type === "text" && el.containerId && byId.has(el.containerId)) {
      boundText.set(el.containerId, el);
    }
  }

  const nodes: Record<string, Node> = {};
  const rootIds: string[] = [];

  for (const el of live) {
    // skip text that's a container's label — folded onto the container below
    if (el.type === "text" && el.containerId && byId.has(el.containerId)) continue;

    const node = toNode(el, boundText.get(el.id));
    if (!node) continue;
    nodes[node.id] = node;

    // Root unless Excalidraw parents it to a frame. Guard against a frameId that
    // points at the element itself (a malformed scene) — self-parenting would make
    // a node its own child and loop any tree walk (render/export/layer tree).
    if (el.frameId && el.frameId !== el.id && byId.has(el.frameId)) {
      node.parentId = el.frameId;
    } else {
      rootIds.push(node.id);
    }
  }

  // Second pass: wire frame children now that every node exists. The id !==
  // parentId check is belt-and-suspenders against any self-reference slipping in.
  for (const id of Object.keys(nodes)) {
    const n = nodes[id];
    if (n.parentId && n.parentId !== id && nodes[n.parentId]) {
      const parent = nodes[n.parentId];
      (parent.children ??= []).push(id);
    }
  }

  return { nodes, rootIds };
}

/** One Excalidraw element → one Draften node (or null to drop it). */
function toNode(el: ExElement, label: ExElement | undefined): Node | null {
  switch (el.type) {
    case "frame": {
      const n: FrameNode = { ...base(el), type: "frame", fills: fills(el.backgroundColor), stroke: stroke(el) };
      return n;
    }
    case "rectangle": {
      const n: RectangleNode = {
        ...base(el), type: "rectangle",
        fills: fills(el.backgroundColor),
        stroke: stroke(el),
        ...(el.roundness ? { cornerRadius: 8 } : {}),
      };
      // A label bound inside the box: keep it readable by naming the node for it.
      if (label?.text) n.name = el.customData?.name || label.text.slice(0, 24);
      return n;
    }
    case "ellipse": {
      const n: EllipseNode = { ...base(el), type: "ellipse", fills: fills(el.backgroundColor), stroke: stroke(el) };
      return n;
    }
    case "diamond": {
      // Excalidraw's diamond ↔ a diagram shape node (keeps it a flowchart shape on
      // the round-trip, not a generic box). The bound label becomes the shape label.
      const n: ShapeNode = {
        ...base(el), type: "shape", shape: "diamond",
        fills: fills(el.backgroundColor), stroke: stroke(el),
        ...(label?.text ? { label: label.text } : {}),
      };
      return n;
    }
    case "text": {
      const n: TextNode = {
        ...base(el), type: "text",
        text: el.text ?? "",
        fills: fills(el.strokeColor), // Excalidraw paints text with strokeColor
        style: {
          fontFamily: "Inter",
          fontSize: el.fontSize ?? 16,
          fontWeight: 400,
          lineHeight: 1.25,
          align: el.textAlign ?? "left",
        },
      };
      return n;
    }
    case "line":
    case "draw":
    case "freedraw": {
      const d = pointsToPathD(el);
      if (!d) return null;
      const n: PathNode = {
        ...base(el), type: "path", d,
        fills: fills(el.backgroundColor),
        stroke: stroke(el) ?? { paint: { kind: "solid", color: el.strokeColor || "#1d1d1b" }, width: el.strokeWidth ?? 1 },
      };
      return n;
    }
    case "arrow": {
      const s = stroke(el) ?? { paint: { kind: "solid", color: el.strokeColor || "#1d1d1b" }, width: el.strokeWidth ?? 1 };
      const n: ConnectorNode = {
        ...base(el), type: "connector",
        from: el.startBinding ? { nodeId: el.startBinding.elementId } : { nodeId: "", point: startPoint(el) },
        to: el.endBinding ? { nodeId: el.endBinding.elementId } : { nodeId: "", point: endPoint(el) },
        routing: "straight",
        stroke: s,
        endArrow: "arrow",
      };
      return n;
    }
    case "image": {
      const n: ImageNode = {
        ...base(el), type: "image",
        // the live bitmap lives in Excalidraw's file store keyed by fileId; callers
        // resolve it to a dataURL (see reconcileScene). We keep the ref here.
        src: el.fileId ? `excalidraw-file://${el.fileId}` : "",
        fit: "fill",
      };
      return n;
    }
    default:
      return null;
  }
}

/** Absolute start/end points of an unbound arrow, from its polyline. */
function startPoint(el: ExElement): { x: number; y: number } {
  const p = el.points?.[0] ?? [0, 0];
  return { x: el.x + p[0], y: el.y + p[1] };
}
function endPoint(el: ExElement): { x: number; y: number } {
  const pts = el.points ?? [];
  const p = pts[pts.length - 1] ?? [0, 0];
  return { x: el.x + p[0], y: el.y + p[1] };
}

/**
 * Reconcile a live scene into an existing document — the method a caller uses on
 * save. It keeps the document's identity (id/name/designSystem/importedFrom) and
 * replaces its nodes + the root board's children with what's on the canvas. Image
 * `src` refs stay as excalidraw-file:// until a caller resolves them from `files`.
 */
export function reconcileScene(doc: DraftenDocument, elements: readonly ExElement[]): DraftenDocument {
  const { nodes, rootIds } = elementsToNodes(elements);
  const boards = doc.boards.length ? doc.boards : [{ id: crypto.randomUUID(), name: "Canvas", kind: "design" as const, children: [] }];
  // Everything lands on the first board for now (Excalidraw is a single surface);
  // frame-parented nodes keep their own parentId, so only true roots list here.
  const [first, ...rest] = boards;
  return {
    ...doc,
    nodes,
    boards: [{ ...first, children: rootIds.filter((id) => !nodes[id]?.parentId) }, ...rest],
    updatedAt: new Date().toISOString(),
  };
}

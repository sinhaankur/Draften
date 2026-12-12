/**
 * cad/sketch — derive a constraint sketch from a canvas element.
 *
 * The CAD view treats a selected shape as a parametric sketch: its corners
 * become points, and its geometry implies constraints (a rectangle's sides are
 * horizontal/vertical, opposite sides equal). This lets the Constraints panel
 * show a real, solvable model for anything already on the canvas — the bridge
 * from "drawing" to "drafting" without a separate CAD document.
 */

import type { Point, Constraint } from "./solver";

export interface Sketch {
  points: Point[];
  constraints: Constraint[];
}

interface ElementLike {
  type?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

/** Build a sketch from one element. Rectangles/frames → a constrained quad. */
export function deriveSketch(el: ElementLike | null | undefined): Sketch {
  if (!el || el.width == null || el.height == null) return { points: [], constraints: [] };
  const { x, y, width: w, height: h } = el;

  if (el.type === "rectangle" || el.type === "frame" || el.type === "diamond" || el.type === "image") {
    // four corners, clockwise from top-left; TL is fixed as the sketch origin
    const points: Point[] = [
      { id: "tl", x, y, fixed: true },
      { id: "tr", x: x + w, y },
      { id: "br", x: x + w, y: y + h },
      { id: "bl", x, y: y + h },
    ];
    const constraints: Constraint[] = [
      { kind: "horizontal", a: "tl", b: "tr" }, // top edge
      { kind: "horizontal", a: "bl", b: "br" }, // bottom edge
      { kind: "vertical", a: "tl", b: "bl" },   // left edge
      { kind: "vertical", a: "tr", b: "br" },   // right edge
      { kind: "equal", a: "tl", b: "tr", c: "bl", d: "br" }, // top = bottom
      { kind: "distance", a: "tl", b: "tr", value: w },      // width dimension
      { kind: "distance", a: "tl", b: "bl", value: h },      // height dimension
    ];
    return { points, constraints };
  }

  // a line/segment → two points with a driven length dimension
  if (el.type === "line" || el.type === "arrow") {
    const points: Point[] = [
      { id: "p0", x, y, fixed: true },
      { id: "p1", x: x + w, y: y + h },
    ];
    const len = Math.hypot(w, h);
    return { points, constraints: [{ kind: "distance", a: "p0", b: "p1", value: len }] };
  }

  // fallback: a single free point at the element's origin
  return { points: [{ id: "o", x, y, fixed: true }], constraints: [] };
}

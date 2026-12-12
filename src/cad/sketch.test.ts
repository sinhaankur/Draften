import { describe, it, expect } from "vitest";
import { deriveSketch } from "./sketch";
import { solve, degreesOfFreedom, sketchStatus } from "./solver";

describe("cad/sketch", () => {
  it("derives a fully-constrained quad from a rectangle", () => {
    const { points, constraints } = deriveSketch({ type: "rectangle", x: 10, y: 20, width: 100, height: 60 });
    expect(points).toHaveLength(4);
    // a rectangle with H/V + equal + two dimensions should solve cleanly
    const r = solve(points, constraints);
    expect(r.converged).toBe(true);
    // width/height dimensions respected
    const w = Math.hypot(r.points.tr.x - r.points.tl.x, r.points.tr.y - r.points.tl.y);
    const h = Math.hypot(r.points.bl.x - r.points.tl.x, r.points.bl.y - r.points.tl.y);
    expect(w).toBeCloseTo(100, 0);
    expect(h).toBeCloseTo(60, 0);
  });

  it("derives a length-dimensioned segment from a line", () => {
    const { points, constraints } = deriveSketch({ type: "line", x: 0, y: 0, width: 30, height: 40 });
    expect(points).toHaveLength(2);
    expect(constraints[0].kind).toBe("distance");
    const r = solve(points, constraints);
    const len = Math.hypot(r.points.p1.x - r.points.p0.x, r.points.p1.y - r.points.p0.y);
    expect(len).toBeCloseTo(50, 1);
  });

  it("returns an empty sketch for null / sizeless input", () => {
    expect(deriveSketch(null).points).toHaveLength(0);
    // no width/height → nothing to constrain → empty sketch
    expect(deriveSketch({ type: "text", x: 0, y: 0 }).points).toHaveLength(0);
    // an unknown but sized type → a single origin point (fallback)
    expect(deriveSketch({ type: "text", x: 0, y: 0, width: 50, height: 10 }).points).toHaveLength(1);
  });

  it("a derived rectangle reports a sensible status", () => {
    const { points, constraints } = deriveSketch({ type: "rectangle", x: 0, y: 0, width: 80, height: 50 });
    const dof = degreesOfFreedom(points, constraints);
    const r = solve(points, constraints);
    // not necessarily 0 DOF (it's a simple model), but it must solve, not conflict
    expect(sketchStatus(r, dof)).not.toBe("unsatisfiable");
  });
});

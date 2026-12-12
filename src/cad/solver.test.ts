import { describe, it, expect } from "vitest";
import { solve, degreesOfFreedom, sketchStatus, type Point, type Constraint } from "./solver";

describe("cad/solver", () => {
  it("makes a near-horizontal segment exactly horizontal", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 100, y: 7 },
    ];
    const cons: Constraint[] = [{ kind: "horizontal", a: "a", b: "b" }];
    const r = solve(pts, cons);
    expect(r.converged).toBe(true);
    expect(Math.abs(r.points.b.y - r.points.a.y)).toBeLessThan(1e-2);
  });

  it("makes a near-vertical segment exactly vertical", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 5, y: 100 },
    ];
    const r = solve(pts, [{ kind: "vertical", a: "a", b: "b" }]);
    expect(r.converged).toBe(true);
    expect(Math.abs(r.points.b.x - r.points.a.x)).toBeLessThan(1e-2);
  });

  it("drives a distance (dimension) to an exact value", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 30, y: 40 }, // currently length 50
    ];
    const r = solve(pts, [{ kind: "distance", a: "a", b: "b", value: 100 }]);
    expect(r.converged).toBe(true);
    const len = Math.hypot(r.points.b.x - r.points.a.x, r.points.b.y - r.points.a.y);
    expect(len).toBeCloseTo(100, 1);
  });

  it("snaps two points coincident", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 20, y: -10 },
    ];
    const r = solve(pts, [{ kind: "coincident", a: "a", b: "b" }]);
    expect(r.converged).toBe(true);
    expect(Math.hypot(r.points.b.x, r.points.b.y)).toBeLessThan(1e-2);
  });

  it("equalizes two segment lengths", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 100, y: 0 },      // length 100
      { id: "c", x: 0, y: 50, fixed: true },
      { id: "d", x: 40, y: 50 },      // length 40
    ];
    const r = solve(pts, [{ kind: "equal", a: "a", b: "b", c: "c", d: "d" }], { maxIters: 2000 });
    const l1 = Math.hypot(r.points.b.x - r.points.a.x, r.points.b.y - r.points.a.y);
    const l2 = Math.hypot(r.points.d.x - r.points.c.x, r.points.d.y - r.points.c.y);
    expect(Math.abs(l1 - l2)).toBeLessThan(1);
  });

  it("makes two segments parallel", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 100, y: 0, fixed: true }, // reference segment: horizontal
      { id: "c", x: 0, y: 50, fixed: true },
      { id: "d", x: 80, y: 80 },              // tilted; should become horizontal
    ];
    const r = solve(pts, [{ kind: "parallel", a: "a", b: "b", c: "c", d: "d" }], { maxIters: 2000 });
    const cross = (pts[1].x - pts[0].x) * (r.points.d.y - r.points.c.y)
                - (pts[1].y - pts[0].y) * (r.points.d.x - r.points.c.x);
    expect(Math.abs(cross)).toBeLessThan(10); // near-zero cross product → parallel
  });

  it("makes two segments perpendicular", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 100, y: 0, fixed: true }, // horizontal reference
      { id: "c", x: 50, y: 0, fixed: true },
      { id: "d", x: 90, y: 40 },              // should rotate to vertical
    ];
    const r = solve(pts, [{ kind: "perpendicular", a: "a", b: "b", c: "c", d: "d" }], { maxIters: 2000 });
    const dot = (pts[1].x - pts[0].x) * (r.points.d.x - r.points.c.x)
              + (pts[1].y - pts[0].y) * (r.points.d.y - r.points.c.y);
    expect(Math.abs(dot)).toBeLessThan(10); // near-zero dot product → perpendicular
  });

  it("counts degrees of freedom and reports status", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },  // fixed → 0 dof
      { id: "b", x: 100, y: 7 },             // free → 2 dof
    ];
    // one horizontal constraint removes 1 dof → 1 left → under-constrained
    const cons: Constraint[] = [{ kind: "horizontal", a: "a", b: "b" }];
    const dof = degreesOfFreedom(pts, cons);
    expect(dof).toBe(1);
    const r = solve(pts, cons);
    expect(sketchStatus(r, dof)).toBe("under");

    // add a distance → removes another dof → fully constrained
    const cons2: Constraint[] = [...cons, { kind: "distance", a: "a", b: "b", value: 100 }];
    const dof2 = degreesOfFreedom(pts, cons2);
    expect(dof2).toBe(0);
    const r2 = solve(pts, cons2);
    expect(sketchStatus(r2, dof2)).toBe("solved");
  });

  it("flags conflicting constraints as unsatisfiable", () => {
    const pts: Point[] = [
      { id: "a", x: 0, y: 0, fixed: true },
      { id: "b", x: 50, y: 0, fixed: true },
    ];
    // both points fixed but we demand a distance that can't be met → can't converge
    const r = solve(pts, [{ kind: "distance", a: "a", b: "b", value: 200 }], { maxIters: 100 });
    expect(r.converged).toBe(false);
    expect(sketchStatus(r, 0)).toBe("unsatisfiable");
  });
});

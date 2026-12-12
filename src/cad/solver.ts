/**
 * cad/solver — a small, self-contained 2D geometric constraint solver.
 *
 * This is the precision end of Draften's spectrum. Rather than depend on an
 * unpublished GitHub CAD library, Draften owns a compact iterative solver: each
 * constraint contributes an "error" (how far it is from satisfied) and a gradient
 * (which way to move each point to reduce it). We take damped Gauss–Seidel steps
 * until the total error is below tolerance or we hit the iteration cap.
 *
 * Points are the free variables. A sketch is a set of points + constraints over
 * them (lines/segments are just pairs of points the UI draws between). This is
 * enough for real drafting: horizontal, vertical, coincident, parallel,
 * perpendicular, equal-length, and a driven dimension (fixed distance).
 *
 * The solver is pure and deterministic (no RNG), so it's fully unit-testable.
 */

export interface Point { id: string; x: number; y: number; fixed?: boolean }

export type Constraint =
  | { kind: "coincident"; a: string; b: string }
  | { kind: "horizontal"; a: string; b: string }      // segment a→b is horizontal
  | { kind: "vertical"; a: string; b: string }        // segment a→b is vertical
  | { kind: "distance"; a: string; b: string; value: number } // |a→b| = value (a dimension)
  | { kind: "parallel"; a: string; b: string; c: string; d: string }      // a→b ∥ c→d
  | { kind: "perpendicular"; a: string; b: string; c: string; d: string } // a→b ⟂ c→d
  | { kind: "equal"; a: string; b: string; c: string; d: string };        // |a→b| = |c→d|

export interface SolveResult {
  points: Record<string, Point>;
  residual: number;      // total remaining error (0 = perfectly satisfied)
  iterations: number;
  converged: boolean;
}

export type ConstraintStatus = "solved" | "unsatisfiable" | "under";

const TOL = 1e-4;
const MAX_ITERS = 400;

/** Solve a sketch. Returns new point positions (inputs are not mutated). */
export function solve(
  pointList: Point[],
  constraints: Constraint[],
  opts: { tol?: number; maxIters?: number } = {},
): SolveResult {
  const tol = opts.tol ?? TOL;
  const maxIters = opts.maxIters ?? MAX_ITERS;
  const pts: Record<string, Point> = {};
  for (const p of pointList) pts[p.id] = { ...p };

  let residual = Infinity;
  let iter = 0;
  for (; iter < maxIters; iter++) {
    residual = 0;
    for (const c of constraints) {
      residual += applyConstraint(pts, c);
    }
    if (residual < tol) break;
  }
  return {
    points: pts,
    residual,
    iterations: iter,
    converged: residual < tol,
  };
}

/** Nudge the points of one constraint toward satisfaction; return its error². */
function applyConstraint(pts: Record<string, Point>, c: Constraint): number {
  const RELAX = 0.5; // damping — keeps the Gauss–Seidel sweep stable
  switch (c.kind) {
    case "coincident": {
      const a = pts[c.a], b = pts[c.b];
      if (!a || !b) return 0;
      const ex = b.x - a.x, ey = b.y - a.y;
      move(a, ex * 0.5 * RELAX, ey * 0.5 * RELAX);
      move(b, -ex * 0.5 * RELAX, -ey * 0.5 * RELAX);
      return ex * ex + ey * ey;
    }
    case "horizontal": {
      const a = pts[c.a], b = pts[c.b];
      if (!a || !b) return 0;
      const e = b.y - a.y; // want 0
      move(a, 0, e * 0.5 * RELAX);
      move(b, 0, -e * 0.5 * RELAX);
      return e * e;
    }
    case "vertical": {
      const a = pts[c.a], b = pts[c.b];
      if (!a || !b) return 0;
      const e = b.x - a.x;
      move(a, e * 0.5 * RELAX, 0);
      move(b, -e * 0.5 * RELAX, 0);
      return e * e;
    }
    case "distance": {
      const a = pts[c.a], b = pts[c.b];
      if (!a || !b) return 0;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1e-6;
      const err = len - c.value;            // want len == value
      const ux = dx / len, uy = dy / len;
      move(a, ux * err * 0.5 * RELAX, uy * err * 0.5 * RELAX);
      move(b, -ux * err * 0.5 * RELAX, -uy * err * 0.5 * RELAX);
      return err * err;
    }
    case "parallel":
    case "perpendicular": {
      const a = pts[c.a], b = pts[c.b], d = pts[c.c], e = pts[c.d];
      if (!a || !b || !d || !e) return 0;
      const v1x = b.x - a.x, v1y = b.y - a.y;
      const v2x = e.x - d.x, v2y = e.y - d.y;
      const l1 = Math.hypot(v1x, v1y) || 1e-6;
      const l2 = Math.hypot(v2x, v2y) || 1e-6;
      // Work with the ANGLE of each segment. parallel → angle difference is 0 (mod
      // π); perpendicular → difference is π/2. We rotate the second segment's far
      // point (e) about its base (d) by a fraction of the angular error, which
      // changes only its direction, never its length — exactly what we want.
      const ang1 = Math.atan2(v1y, v1x);
      const ang2 = Math.atan2(v2y, v2x);
      const target = c.kind === "perpendicular" ? Math.PI / 2 : 0;
      // smallest signed angle so that (ang2 - ang1) ≡ target (mod π)
      let diff = ((ang2 - ang1 - target) % Math.PI + Math.PI + Math.PI / 2) % Math.PI - Math.PI / 2;
      const rot = -diff * 0.5 * RELAX;
      const cos = Math.cos(rot), sin = Math.sin(rot);
      const rx = v2x * cos - v2y * sin;
      const ry = v2x * sin + v2y * cos;
      move(e, (rx - v2x), (ry - v2y));
      // keep the correction scaled by length so long/short segments behave the same
      return diff * diff * (l1 + l2);
    }
    case "equal": {
      const a = pts[c.a], b = pts[c.b], d = pts[c.c], e = pts[c.d];
      if (!a || !b || !d || !e) return 0;
      const l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
      const l2 = Math.hypot(e.x - d.x, e.y - d.y) || 1e-6;
      const err = l1 - l2;
      // stretch the shorter / shrink the longer along their own directions
      const adjust = err * 0.25 * RELAX;
      const u1x = (b.x - a.x) / l1, u1y = (b.y - a.y) / l1;
      const u2x = (e.x - d.x) / l2, u2y = (e.y - d.y) / l2;
      move(b, -u1x * adjust, -u1y * adjust);
      move(e, u2x * adjust, u2y * adjust);
      return err * err;
    }
  }
}

function move(p: Point, dx: number, dy: number) {
  if (p.fixed) return;
  p.x += dx;
  p.y += dy;
}

/**
 * Degrees of freedom: 2 per free point − number of (scalar) constraints. A
 * well-constrained sketch has dof === 0. Negative = over-constrained.
 */
export function degreesOfFreedom(points: Point[], constraints: Constraint[]): number {
  const free = points.filter((p) => !p.fixed).length;
  let used = 0;
  for (const c of constraints) {
    // each constraint removes this many scalar DOF
    used += c.kind === "coincident" ? 2 : 1;
  }
  return free * 2 - used;
}

/** A human-facing status for the inspector's Constraints section. */
export function sketchStatus(result: SolveResult, dof: number): ConstraintStatus {
  if (!result.converged) return "unsatisfiable"; // conflicting constraints
  if (dof > 0) return "under";                    // still has freedom to move
  return "solved";                                // fully, consistently constrained
}

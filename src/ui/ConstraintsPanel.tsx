/**
 * ConstraintsPanel — the CAD-mode inspector section.
 *
 * Shown only in CAD mode (the precision end of the spectrum). It lists the
 * geometric constraints on the active sketch, the live solve status, and the
 * named parameters that drive dimensions. The status pill uses the design
 * language's semantic tokens exactly as specified: success = solved, warning =
 * under-constrained (still has freedom), danger = unsatisfiable (conflicting).
 */

import { solve, degreesOfFreedom, sketchStatus, type Point, type Constraint, type ConstraintStatus } from "../cad/solver";

const STATUS_COPY: Record<ConstraintStatus, { label: string; token: string; note: string }> = {
  solved:         { label: "Fully constrained", token: "var(--df-success)", note: "Every point is pinned. The sketch can't move." },
  under:          { label: "Under-constrained", token: "var(--df-warning)", note: "Add constraints or dimensions to pin it down." },
  unsatisfiable:  { label: "Over-constrained",  token: "var(--df-danger)",  note: "Constraints conflict — remove one to solve." },
};

const CONSTRAINT_GLYPH: Record<Constraint["kind"], string> = {
  coincident: "⊙", horizontal: "―", vertical: "|", distance: "↔",
  parallel: "∥", perpendicular: "⟂", equal: "=",
};

export function ConstraintsPanel({
  points,
  constraints,
  onRemove,
}: {
  points: Point[];
  constraints: Constraint[];
  onRemove?: (index: number) => void;
}) {
  const result = solve(points, constraints);
  const dof = degreesOfFreedom(points, constraints);
  const status = sketchStatus(result, dof);
  const s = STATUS_COPY[status];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--df-space-3)" }}>
      {/* section header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "var(--df-text-11)", letterSpacing: ".04em", textTransform: "uppercase", color: "var(--df-text-tertiary)" }}>
          Constraints
        </span>
        <span style={{ fontFamily: "var(--df-font-mono)", fontSize: "var(--df-text-11)", color: "var(--df-text-tertiary)" }}>
          {dof === 0 ? "0 DOF" : `${dof} DOF`}
        </span>
      </div>

      {/* live solve status pill — semantic token per the design */}
      <div style={{
        display: "flex", alignItems: "center", gap: "var(--df-space-2)",
        padding: "var(--df-space-2) var(--df-space-3)",
        background: "var(--df-surface-raised)", border: "1px solid var(--df-hairline)",
        borderRadius: "var(--df-radius-md)",
      }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: s.token, flex: "none" }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "var(--df-text-12)", color: "var(--df-text-primary)", fontWeight: 500 }}>{s.label}</div>
          <div style={{ fontSize: "var(--df-text-11)", color: "var(--df-text-tertiary)" }}>{s.note}</div>
        </div>
      </div>

      {/* the constraint list */}
      {constraints.length === 0 ? (
        <div style={{ fontSize: "var(--df-text-12)", color: "var(--df-text-tertiary)", padding: "var(--df-space-2) 0" }}>
          No constraints yet. Pick two points or segments, then apply one from the toolbar.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {constraints.map((c, i) => (
            <div key={i} style={{
              display: "flex", alignItems: "center", gap: "var(--df-space-2)",
              padding: "var(--df-space-1) var(--df-space-2)", borderRadius: "var(--df-radius-sm)",
              fontSize: "var(--df-text-12)", color: "var(--df-text-secondary)",
            }} className="constraint-row">
              <span style={{ fontFamily: "var(--df-font-mono)", width: 16, textAlign: "center", color: "var(--df-accent-text)", flex: "none" }}>
                {CONSTRAINT_GLYPH[c.kind]}
              </span>
              <span style={{ flex: 1, textTransform: "capitalize" }}>
                {c.kind}
                {c.kind === "distance" && (
                  <span style={{ fontFamily: "var(--df-font-mono)", color: "var(--df-text-tertiary)", marginLeft: 6 }}>
                    {c.value.toFixed(2)}
                  </span>
                )}
              </span>
              {onRemove && (
                <button onClick={() => onRemove(i)} aria-label={`Remove ${c.kind} constraint`}
                  className="row-icon-btn on-hover"
                  style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--df-text-tertiary)", padding: 0, display: "grid", placeItems: "center", width: 18, height: 18, flex: "none" }}>
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* residual readout — the honest number, in mono */}
      <div style={{ fontFamily: "var(--df-font-mono)", fontSize: "var(--df-text-11)", color: "var(--df-text-tertiary)", display: "flex", justifyContent: "space-between" }}>
        <span>residual</span>
        <span style={{ color: result.converged ? "var(--df-text-secondary)" : "var(--df-danger)" }}>
          {result.residual < 1e-4 ? "0.0000" : result.residual.toFixed(4)} · {result.iterations} it
        </span>
      </div>
    </div>
  );
}

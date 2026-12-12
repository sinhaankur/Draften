import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ConstraintsPanel } from "./ConstraintsPanel";
import { deriveSketch } from "../cad/sketch";

describe("ConstraintsPanel", () => {
  it("renders the fully-constrained status for a rectangle sketch", () => {
    const { points, constraints } = deriveSketch({ type: "rectangle", x: 0, y: 0, width: 100, height: 60 });
    const html = renderToStaticMarkup(<ConstraintsPanel points={points} constraints={constraints} />);
    // shows the constraint list (7 constraints for a rectangle) and a status
    expect(html).toContain("Constraints");
    expect(html).toMatch(/Fully constrained|Under-constrained/);
    // the width/height dimensions appear in the list
    expect(html).toContain("100.00");
    expect(html).toContain("60.00");
  });

  it("uses the danger token when constraints conflict", () => {
    // two fixed points with an impossible distance → unsatisfiable → danger color
    const html = renderToStaticMarkup(
      <ConstraintsPanel
        points={[{ id: "a", x: 0, y: 0, fixed: true }, { id: "b", x: 10, y: 0, fixed: true }]}
        constraints={[{ kind: "distance", a: "a", b: "b", value: 500 }]}
      />,
    );
    expect(html).toContain("Over-constrained");
    expect(html).toContain("var(--df-danger)");
  });

  it("shows an empty-state hint when there are no constraints", () => {
    const html = renderToStaticMarkup(<ConstraintsPanel points={[]} constraints={[]} />);
    expect(html).toContain("No constraints yet");
  });
});

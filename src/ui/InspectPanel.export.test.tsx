// @vitest-environment jsdom
/**
 * Proves the inspector's "Export motion" row: for an animated node it renders
 * CSS / Framer / Lottie buttons, and clicking CSS/Framer writes real code to the
 * clipboard. (Lottie triggers a download, exercised separately via the exporter
 * unit tests.)
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

import { InspectPanel } from "./InspectPanel";

afterEach(cleanup);

let clip: string[] = [];
beforeEach(() => {
  clip = [];
  Object.assign(navigator, { clipboard: { writeText: vi.fn((t: string) => { clip.push(t); return Promise.resolve(); }) } });
});

function motionEl() {
  return { id: "m1", type: "rectangle", x: 10, y: 20, width: 100, height: 60, angle: 0, opacity: 100,
    isDeleted: false, customData: { motion: {
      preset: "float", name: "Float", playing: true,
      base: { x: 10, y: 20, angle: 0, opacity: 100 },
      clip: { name: "Float", durationMs: 3000, loop: true, tracks: [{ channel: "y", kind: "osc", shape: "sine", center: 0, amplitude: 6, cycles: 1 }] },
    } } };
}

function mockApi(initial: ReturnType<typeof motionEl>) {
  let elements: unknown[] = [initial];
  const api = {
    getAppState: () => ({ selectedElementIds: { [initial.id]: true } }),
    getSceneElements: () => elements,
    updateScene: vi.fn((p: { elements: unknown[] }) => { elements = p.elements; }),
    onChange: (_cb: () => void) => () => {},
  };
  return { api };
}

describe("InspectPanel · export motion", () => {
  it("renders CSS / Framer / Lottie export buttons for an animated node", () => {
    const { api } = mockApi(motionEl());
    render(<InspectPanel api={api as never} />);
    expect(screen.getByText("Export motion")).toBeTruthy();
    expect(screen.getByText("CSS")).toBeTruthy();
    expect(screen.getByText("Framer")).toBeTruthy();
    expect(screen.getByText("Lottie")).toBeTruthy();
  });

  it("copies valid CSS @keyframes to the clipboard", async () => {
    const { api } = mockApi(motionEl());
    render(<InspectPanel api={api as never} />);
    fireEvent.click(screen.getByText("CSS"));
    await waitFor(() => expect(clip.length).toBe(1));
    expect(clip[0]).toContain("@keyframes float");
    expect(clip[0]).toContain("animation: float");
  });

  it("copies Framer Motion code to the clipboard", async () => {
    const { api } = mockApi(motionEl());
    render(<InspectPanel api={api as never} />);
    fireEvent.click(screen.getByText("Framer"));
    await waitFor(() => expect(clip.length).toBe(1));
    expect(clip[0]).toContain("import { motion }");
    expect(clip[0]).toContain("y: [");
  });
});

// @vitest-environment jsdom
/**
 * Proves the InspectPanel's generic Motion controls: a plain node shows the
 * preset picker, clicking a preset attaches customData.motion (capturing the
 * node's transform as the baseline), and the attached state shows play/pause.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { InspectPanel } from "./InspectPanel";

afterEach(cleanup);

function rectEl(id = "rect-1") {
  return { id, type: "rectangle", x: 40, y: 60, width: 200, height: 100, angle: 0, opacity: 100, isDeleted: false, customData: null };
}

function mockApi(initial: ReturnType<typeof rectEl>) {
  let elements: unknown[] = [initial];
  const api = {
    getAppState: () => ({ selectedElementIds: { [initial.id]: true } }),
    getSceneElements: () => elements,
    updateScene: vi.fn((patch: { elements: unknown[] }) => { elements = patch.elements; }),
    onChange: (_cb: () => void) => () => {},
  };
  return { api, getElements: () => elements };
}

describe("InspectPanel · motion (micro-animation) controls", () => {
  it("shows the Motion section with preset buttons for a plain node", () => {
    const { api } = mockApi(rectEl());
    render(<InspectPanel api={api as never} />);
    expect(screen.getByText("Motion")).toBeTruthy();
    expect(screen.getByText("Float")).toBeTruthy();
    expect(screen.getByText("Spin")).toBeTruthy();
    expect(screen.getByText("Pulse")).toBeTruthy();
  });

  it("clicking a preset attaches motion capturing the node's transform as base", () => {
    const { api, getElements } = mockApi(rectEl());
    render(<InspectPanel api={api as never} />);
    fireEvent.click(screen.getByText("Float"));

    const el = getElements()[0] as { customData: { motion?: { preset: string; playing: boolean; base: Record<string, number>; clip: { loop: boolean } } } };
    expect(el.customData.motion).toBeTruthy();
    expect(el.customData.motion!.preset).toBe("float");
    expect(el.customData.motion!.playing).toBe(true);
    expect(el.customData.motion!.base).toEqual({ x: 40, y: 60, angle: 0, opacity: 100 });
    expect(el.customData.motion!.clip.loop).toBe(true);
  });

  it("once attached, shows a Playing toggle that pauses", () => {
    // start already-attached
    const start = { ...rectEl(), customData: { motion: {
      preset: "pulse", name: "Pulse", playing: true,
      base: { x: 40, y: 60, angle: 0, opacity: 100 },
      clip: { name: "Pulse", durationMs: 1600, loop: true, tracks: [{ channel: "scale", kind: "osc", shape: "sine", center: 1, amplitude: 0.03, cycles: 1 }] },
    } } };
    const { api, getElements } = mockApi(start as never);
    render(<InspectPanel api={api as never} />);
    expect(screen.getByText("Playing")).toBeTruthy();
    fireEvent.click(screen.getByText("Playing"));
    const el = getElements()[0] as { customData: { motion: { playing: boolean } } };
    expect(el.customData.motion.playing).toBe(false);
  });
});

// @vitest-environment jsdom
/**
 * Proves the InspectPanel's Living-image animation controls actually render and
 * edit — the piece I couldn't verify through headless canvas selection. We mount
 * the real panel with a mock Excalidraw api whose single selected element is a
 * living-image node, then assert the controls appear and that editing a control
 * patches the clip via updateScene.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

import { InspectPanel } from "./InspectPanel";
import { makeLivingImageMeta } from "../canvas/living-image";

afterEach(cleanup);

/** A living-image rectangle element, as the canvas stores it. */
function livingEl(id = "living-1") {
  const meta = makeLivingImageMeta("Living image", "data:image/jpeg;base64,AAAA", 736, 1308, {
    intensity: 0.7, pushIn: 0.03, durationMs: 10_000,
  });
  return {
    id, type: "rectangle", x: 0, y: 0, width: 300, height: 533,
    opacity: 100, isDeleted: false,
    customData: { name: meta.name, livingImage: meta },
  };
}

/** A minimal Excalidraw api stub covering what InspectPanel touches. */
function mockApi(initial: ReturnType<typeof livingEl>) {
  let elements: unknown[] = [initial];
  const api = {
    getAppState: () => ({ selectedElementIds: { [initial.id]: true } }),
    getSceneElements: () => elements,
    updateScene: vi.fn((patch: { elements: unknown[] }) => { elements = patch.elements; }),
    onChange: (_cb: () => void) => () => {},
  };
  return { api, getElements: () => elements };
}

describe("InspectPanel · living-image animation controls", () => {
  it("renders the Animation section with Fire, Push-in and Loop controls", () => {
    const { api } = mockApi(livingEl());
    render(<InspectPanel api={api as never} />);

    // section + its three tunables are present
    expect(screen.getByText("Animation")).toBeTruthy();
    expect(screen.getByText("Fire")).toBeTruthy();
    expect(screen.getByText("Push-in")).toBeTruthy();
    expect(screen.getByText("Loop")).toBeTruthy();
    // playback toggle shows "Playing" (meta.playing defaults true)
    expect(screen.getByText("Playing")).toBeTruthy();
  });

  it("dragging the Fire slider patches the clip's fire intensity via updateScene", () => {
    const { api, getElements } = mockApi(livingEl());
    render(<InspectPanel api={api as never} />);

    // the Fire row owns a range input; find it by its row then the slider
    const fireRow = screen.getByText("Fire").closest("div")!;
    const slider = within(fireRow.parentElement as HTMLElement).getAllByRole("slider")[0] as HTMLInputElement;
    fireEvent.change(slider, { target: { value: "30" } });

    expect(api.updateScene).toHaveBeenCalled();
    // the patched element should carry a rebuilt clip with fire center ≈ 0.30
    const el = getElements()[0] as { customData: { livingImage: { clip: { tracks: Array<{ channel: string; kind: string; center?: number }> } } } };
    const fire = el.customData.livingImage.clip.tracks.find((t) => t.channel === "u:fire");
    expect(fire?.kind).toBe("osc");
    expect(fire?.center).toBeCloseTo(0.3, 2);
  });

  it("toggling playback flips the node's playing flag", () => {
    const { api, getElements } = mockApi(livingEl());
    render(<InspectPanel api={api as never} />);

    fireEvent.click(screen.getByText("Playing"));
    const el = getElements()[0] as { customData: { livingImage: { playing: boolean } } };
    expect(el.customData.livingImage.playing).toBe(false);
  });

  it("editing the Loop field changes the clip duration", () => {
    const { api, getElements } = mockApi(livingEl());
    render(<InspectPanel api={api as never} />);

    const loopRow = screen.getByText("Loop").closest("div")!;
    const num = within(loopRow).getByRole("spinbutton") as HTMLInputElement;
    fireEvent.change(num, { target: { value: "6" } });

    const el = getElements()[0] as { customData: { livingImage: { clip: { durationMs: number } } } };
    expect(el.customData.livingImage.clip.durationMs).toBe(6000);
  });
});

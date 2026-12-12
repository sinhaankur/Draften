// @vitest-environment jsdom
/**
 * Proves the dope sheet: it renders a lane + keyframe dots per channel, can add
 * and remove channels, and deletes a selected keyframe via the keyboard — all by
 * editing the Clip through anim/timeline.ts and reporting via onChange.
 *
 * Note: jsdom has no layout, so getBoundingClientRect is zero-sized; pointer-drag
 * retiming (which needs real px→time mapping) is covered by timeline.ts unit tests
 * instead. Here we test the structure + the geometry-independent operations.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { TimelineEditor } from "./TimelineEditor";
import { motionClip } from "../anim/presets";
import { clipChannels, keysOf } from "../anim/timeline";
import type { Clip } from "../anim/clip";

afterEach(cleanup);

describe("TimelineEditor · dope sheet", () => {
  it("renders a scrubber and a lane per animated channel", () => {
    const clip = motionClip("fadeInUp"); // opacity + y
    render(<TimelineEditor clip={clip} onChange={() => {}} />);
    expect(screen.getByTestId("playhead")).toBeTruthy();
    for (const ch of clipChannels(clip)) {
      expect(screen.getByTestId(`lane-${ch}`)).toBeTruthy();
    }
  });

  it("renders a keyframe dot for each key on a channel", () => {
    const clip = motionClip("fadeInUp");
    render(<TimelineEditor clip={clip} onChange={() => {}} />);
    const yKeys = keysOf(clip, "y");
    expect(yKeys.length).toBeGreaterThan(0);
    expect(screen.getByTestId(`key-y-0`)).toBeTruthy();
  });

  it("adds a new channel when its chip is clicked", () => {
    const clip = motionClip("float"); // y only → scale/rotate/opacity/x addable
    const onChange = vi.fn();
    render(<TimelineEditor clip={clip} onChange={onChange} />);
    // the 'scale' add chip
    fireEvent.click(screen.getByText("scale"));
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls[0][0] as Clip;
    expect(clipChannels(next)).toContain("scale");
  });

  it("removes a channel via its trash button", () => {
    const clip = motionClip("fadeInUp");
    const onChange = vi.fn();
    render(<TimelineEditor clip={clip} onChange={onChange} />);
    fireEvent.click(screen.getByTitle("Remove opacity"));
    const next = onChange.mock.calls[0][0] as Clip;
    expect(clipChannels(next)).not.toContain("opacity");
  });

  it("deletes a selected keyframe with the Delete key", () => {
    // a clip with 3 y-keys so deletion leaves a valid track
    const clip: Clip = { name: "c", durationMs: 1000, loop: true, tracks: [
      { channel: "y", kind: "keys", keys: [{ at: 0, value: 0 }, { at: 0.5, value: 10 }, { at: 1, value: 0 }] },
    ] };
    const onChange = vi.fn();
    render(<TimelineEditor clip={clip} onChange={onChange} />);
    // select the middle key (pointerDown selects it)
    fireEvent.pointerDown(screen.getByTestId("key-y-1"));
    // press Delete on the editor container
    fireEvent.keyDown(screen.getByLabelText("Timeline editor"), { key: "Delete" });
    const next = onChange.mock.calls.at(-1)![0] as Clip;
    expect(keysOf(next, "y").length).toBe(2);
  });
});

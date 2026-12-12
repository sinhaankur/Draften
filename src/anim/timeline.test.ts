import { describe, it, expect } from "vitest";
import {
  clipChannels, keysOf, setKeys, addKey, updateKey, deleteKey,
  addChannel, removeChannel, defaultValue, EDITABLE_CHANNELS,
} from "./timeline";
import { motionClip } from "./presets";
import { sampleClip, type Clip } from "./clip";

function keysClip(): Clip {
  return { name: "c", durationMs: 1000, loop: true, tracks: [
    { channel: "y", kind: "keys", keys: [{ at: 0, value: 0 }, { at: 0.5, value: 10 }] },
  ] };
}

describe("clipChannels / keysOf", () => {
  it("lists editable channels in stable order", () => {
    const clip = motionClip("fadeInUp"); // animates opacity + y
    const chans = clipChannels(clip);
    expect(chans).toContain("opacity");
    expect(chans).toContain("y");
    // order follows EDITABLE_CHANNELS
    expect(chans).toEqual(EDITABLE_CHANNELS.filter((c) => chans.includes(c)));
  });
  it("bakes an oscillator track into keyframes so it's editable", () => {
    const clip = motionClip("float"); // y is an osc
    const keys = keysOf(clip, "y", 8);
    expect(keys.length).toBe(9); // 0..8 inclusive
    expect(keys[0].at).toBe(0);
    expect(keys[keys.length - 1].at).toBe(1);
    // osc sine around 0 → first value ≈ 0
    expect(Math.abs(keys[0].value)).toBeLessThan(0.01);
  });
});

describe("addKey / updateKey / deleteKey", () => {
  it("adds a keyframe, kept sorted", () => {
    const clip = addKey(keysClip(), "y", 0.25, 5);
    const keys = keysOf(clip, "y");
    expect(keys.map((k) => k.at)).toEqual([0, 0.25, 0.5]);
    expect(keys[1].value).toBe(5);
  });
  it("adding at an existing position replaces, not duplicates", () => {
    const clip = addKey(keysClip(), "y", 0.5, 99);
    const keys = keysOf(clip, "y");
    expect(keys.length).toBe(2);
    expect(keys.find((k) => k.at === 0.5)!.value).toBe(99);
  });
  it("updates a keyframe's position and clamps to [0,1]", () => {
    const clip = updateKey(keysClip(), "y", 1, { at: 1.5, value: 20 });
    const keys = keysOf(clip, "y");
    expect(keys.find((k) => k.value === 20)!.at).toBe(1); // clamped
  });
  it("deletes a keyframe but never empties the channel", () => {
    let clip = keysClip();
    clip = deleteKey(clip, "y", 0);
    expect(keysOf(clip, "y").length).toBe(1);
    // deleting the last one is a no-op
    clip = deleteKey(clip, "y", 0);
    expect(keysOf(clip, "y").length).toBe(1);
  });
});

describe("addChannel / removeChannel", () => {
  it("adds a flat identity track ready to edit", () => {
    const clip = addChannel(keysClip(), "scale");
    const keys = keysOf(clip, "scale");
    expect(keys.every((k) => k.value === defaultValue("scale"))).toBe(true);
    expect(defaultValue("scale")).toBe(1);
    expect(defaultValue("opacity")).toBe(100);
    expect(defaultValue("x")).toBe(0);
  });
  it("adding an existing channel is a no-op", () => {
    const before = keysClip();
    const after = addChannel(before, "y");
    expect(after.tracks.length).toBe(before.tracks.length);
  });
  it("removes a channel", () => {
    const clip = removeChannel(motionClip("fadeInUp"), "opacity");
    expect(clipChannels(clip)).not.toContain("opacity");
  });
});

describe("edited clips still sample cleanly", () => {
  it("a hand-built track samples at its keyframes", () => {
    let clip: Clip = { name: "x", durationMs: 1000, loop: true, tracks: [] };
    clip = addChannel(clip, "x");
    clip = updateKey(clip, "x", 1, { value: 40 }); // last key → 40
    clip = addKey(clip, "x", 0.5, 20);
    const mid = sampleClip(clip, 500);
    expect(mid.x).toBeCloseTo(20, 3);
  });
  it("setKeys keeps the loop seamless when first==last", () => {
    const clip = setKeys(keysClip(), "y", [
      { at: 0, value: 0, ease: "linear" }, { at: 0.5, value: 10, ease: "linear" }, { at: 1, value: 0 },
    ]);
    const a = sampleClip(clip, 0).y!;
    const b = sampleClip(clip, 999).y!;
    expect(b).toBeCloseTo(a, 1);
  });
});

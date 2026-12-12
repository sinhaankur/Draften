/**
 * timeline — pure, immutable edits to a Clip's keyframes.
 *
 * The inspector's preset picker gets you started; the timeline editor lets you
 * author the motion by hand. These helpers are the model behind that editor:
 * add / move / update / delete keyframes on a channel, and convert an oscillator
 * track into editable keyframes (by sampling it) so ANY track can be hand-tuned.
 *
 * Everything returns a NEW Clip (no mutation) so it drops straight into the
 * inspector's `patch` flow and React state. Keyframes are kept sorted and clamped
 * to the loop [0,1]; a channel always keeps at least one key.
 */

import type { Clip, Track, Keyframe, Channel, EaseName } from "./clip";
import { sampleTrack } from "./clip";

/** The transform channels the timeline editor exposes (not shader uniforms). */
export const EDITABLE_CHANNELS: Channel[] = ["x", "y", "scale", "rotate", "opacity"];

/** Channels this clip animates, in a stable editor order. */
export function clipChannels(clip: Clip): Channel[] {
  const have = new Set(clip.tracks.map((t) => t.channel));
  return EDITABLE_CHANNELS.filter((c) => have.has(c));
}

/** Find a track by channel. */
export function trackOf(clip: Clip, channel: Channel): Track | undefined {
  return clip.tracks.find((t) => t.channel === channel);
}

/**
 * Get a channel's keyframes as an editable list. An `osc` track is baked into
 * keys by sampling it at `steps` points, so the editor always works in keyframes.
 */
export function keysOf(clip: Clip, channel: Channel, steps = 8): Keyframe[] {
  const tr = trackOf(clip, channel);
  if (!tr) return [];
  if (tr.kind === "keys") return sortKeys(tr.keys);
  // bake the oscillator into keyframes
  const keys: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const at = i / steps;
    keys.push({ at: round(at), value: round(sampleTrack(tr, at), 4), ease: "linear" });
  }
  return keys;
}

/** Replace (or create) a channel's track with the given keyframes. */
export function setKeys(clip: Clip, channel: Channel, keys: Keyframe[]): Clip {
  const next = sortKeys(keys.length ? keys : [{ at: 0, value: defaultValue(channel) }]);
  const track: Track = { channel, kind: "keys", keys: next };
  const others = clip.tracks.filter((t) => t.channel !== channel);
  return { ...clip, tracks: [...others, track] };
}

/** Add a keyframe at loop position `at` (clamped) with `value`. */
export function addKey(clip: Clip, channel: Channel, at: number, value: number, ease: EaseName = "house"): Clip {
  const keys = keysOf(clip, channel);
  const a = clamp01(at);
  // replace an existing key at (nearly) the same position instead of duplicating
  const filtered = keys.filter((k) => Math.abs(k.at - a) > 1e-4);
  return setKeys(clip, channel, [...filtered, { at: round(a), value: round(value, 4), ease }]);
}

/** Move/retune the keyframe at index `i` (by sorted order). */
export function updateKey(clip: Clip, channel: Channel, i: number, patch: Partial<Keyframe>): Clip {
  const keys = keysOf(clip, channel);
  if (i < 0 || i >= keys.length) return clip;
  const next = keys.map((k, j) => (j === i ? { ...k, ...patch, at: patch.at != null ? clamp01(patch.at) : k.at } : k));
  return setKeys(clip, channel, next);
}

/** Delete the keyframe at index `i` (keeps at least one key on the channel). */
export function deleteKey(clip: Clip, channel: Channel, i: number): Clip {
  const keys = keysOf(clip, channel);
  if (keys.length <= 1) return clip; // never leave a channel empty
  return setKeys(clip, channel, keys.filter((_, j) => j !== i));
}

/** Remove a channel's track entirely. */
export function removeChannel(clip: Clip, channel: Channel): Clip {
  return { ...clip, tracks: clip.tracks.filter((t) => t.channel !== channel) };
}

/** Add a channel with a flat two-key track at its identity value (ready to edit). */
export function addChannel(clip: Clip, channel: Channel): Clip {
  if (trackOf(clip, channel)) return clip;
  const v = defaultValue(channel);
  return setKeys(clip, channel, [
    { at: 0, value: v, ease: "house" },
    { at: 1, value: v },
  ]);
}

// ── helpers ──────────────────────────────────────────────────────────────────

/** Identity value per channel (so a new track starts as a no-op). */
export function defaultValue(channel: Channel): number {
  if (channel === "opacity") return 100;
  if (channel === "scale") return 1;
  return 0; // x, y, rotate, uniforms
}

function sortKeys(keys: Keyframe[]): Keyframe[] {
  return [...keys].map((k) => ({ ...k, at: clamp01(k.at) })).sort((a, b) => a.at - b.at);
}
function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }
function round(n: number, dp = 4): number { const f = 10 ** dp; return Math.round(n * f) / f; }

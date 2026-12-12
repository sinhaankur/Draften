/**
 * TimelineEditor — the dope sheet. Author a Clip's motion by hand.
 *
 * Research call (see anim/RESEARCH.md): ship the dope sheet first — a scrubber
 * across the loop plus one row of draggable keyframe dots per channel — before
 * the heavier graph editor (bezier handles, phase 2). This is ~80% of the
 * authoring value. It edits the Clip purely through anim/timeline.ts and reports
 * every change via onChange, so it drops into the inspector's patch flow.
 *
 * Interactions:
 *   • drag the playhead to scrub (preview handled by the runner reading the clip)
 *   • drag a keyframe dot left/right to retime it
 *   • double-click a track lane to add a keyframe at that time (current value)
 *   • click a dot to select; Delete/Backspace removes it
 *   • +/− add or remove an editable channel
 */
import { useRef, useState, useCallback } from "react";
import { Plus, Trash2 } from "lucide-react";

import type { Clip, Channel } from "../anim/clip";
import { sampleClip } from "../anim/clip";
import {
  clipChannels, keysOf, addKey, updateKey, deleteKey, addChannel, removeChannel,
  EDITABLE_CHANNELS, defaultValue,
} from "../anim/timeline";

type Sel = { channel: Channel; index: number } | null;

export function TimelineEditor({ clip, onChange, playhead = 0, onScrub }: {
  clip: Clip;
  onChange: (next: Clip) => void;
  /** 0..1 loop position of the playhead (optional external control). */
  playhead?: number;
  onScrub?: (p: number) => void;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [head, setHead] = useState(playhead);

  const channels = clipChannels(clip);
  const addable = EDITABLE_CHANNELS.filter((c) => !channels.includes(c));

  /** px → loop position [0,1] within the lane. */
  const posFromClientX = useCallback((clientX: number): number => {
    const el = laneRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return clamp01((clientX - r.left) / Math.max(1, r.width));
  }, []);

  // ── playhead scrub ──
  const startScrub = (e: React.PointerEvent) => {
    const move = (ev: PointerEvent) => { const p = posFromClientX(ev.clientX); setHead(p); onScrub?.(p); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    const p = posFromClientX(e.clientX); setHead(p); onScrub?.(p);
  };

  // ── keyframe drag (retime) ──
  const startDragKey = (channel: Channel, index: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setSel({ channel, index });
    const keys = keysOf(clip, channel);
    const value = keys[index]?.value ?? 0;
    const move = (ev: PointerEvent) => {
      const at = posFromClientX(ev.clientX);
      onChange(updateKey(clip, channel, index, { at, value }));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  const addKeyAt = (channel: Channel) => (e: React.MouseEvent) => {
    const at = posFromClientX(e.clientX);
    // value at that time = whatever the clip currently samples for the channel
    const v = sampleClip(clip, at * clip.durationMs)[channel] ?? defaultValue(channel);
    onChange(addKey(clip, channel, at, v));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === "Delete" || e.key === "Backspace") && sel) {
      e.preventDefault();
      onChange(deleteKey(clip, sel.channel, sel.index));
      setSel(null);
    }
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Timeline editor"
      style={{ marginTop: 10, border: "1px solid var(--line,#e7e6e2)", borderRadius: 8, padding: 8, outline: "none", userSelect: "none" }}
    >
      {/* ruler + playhead */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ width: 54, flex: "none", fontSize: 10, color: "var(--sk-text-3,#8e8d88)" }}>0s</span>
        <div
          onPointerDown={startScrub}
          style={{ position: "relative", flex: 1, height: 14, background: "var(--sk-inspector-field,#ededed)", borderRadius: 4, cursor: "ew-resize" }}
          aria-label="Scrubber"
        >
          <div data-testid="playhead" style={{ position: "absolute", top: -2, bottom: -2, left: `${head * 100}%`, width: 2, background: "var(--accent,#3d6b5f)", borderRadius: 2 }} />
        </div>
        <span style={{ width: 30, flex: "none", fontSize: 10, color: "var(--sk-text-3,#8e8d88)", textAlign: "right" }}>{round(clip.durationMs / 1000, 1)}s</span>
      </div>

      {/* one lane per channel */}
      {channels.map((channel) => {
        const keys = keysOf(clip, channel);
        return (
          <div key={channel} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span style={{ width: 54, flex: "none", fontSize: 11, color: "var(--sk-text-2,#5d5c58)", textTransform: "capitalize" }}>{channel}</span>
            <div
              ref={channel === channels[0] ? laneRef : undefined}
              onDoubleClick={addKeyAt(channel)}
              data-testid={`lane-${channel}`}
              style={{ position: "relative", flex: 1, height: 22, background: "var(--canvas,#f6f5f2)", borderRadius: 4, cursor: "copy" }}
              title="Double-click to add a keyframe"
            >
              {keys.map((k, i) => {
                const selected = sel?.channel === channel && sel.index === i;
                return (
                  <button
                    key={i}
                    onPointerDown={startDragKey(channel, i)}
                    aria-label={`${channel} keyframe ${i + 1}`}
                    data-testid={`key-${channel}-${i}`}
                    style={{
                      position: "absolute", top: "50%", left: `${k.at * 100}%`,
                      transform: "translate(-50%,-50%) rotate(45deg)",
                      width: 10, height: 10, padding: 0, cursor: "ew-resize",
                      background: selected ? "var(--accent,#3d6b5f)" : "#fff",
                      border: `1.5px solid var(--accent,#3d6b5f)`, borderRadius: 2,
                    }}
                  />
                );
              })}
            </div>
            <button onClick={() => onChange(removeChannel(clip, channel))} title={`Remove ${channel}`}
              style={{ flex: "none", width: 20, height: 20, border: 0, background: "transparent", color: "var(--sk-text-3,#8e8d88)", cursor: "pointer", display: "grid", placeItems: "center" }}>
              <Trash2 size={12} />
            </button>
          </div>
        );
      })}

      {/* add a channel */}
      {addable.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>
          {addable.map((c) => (
            <button key={c} onClick={() => onChange(addChannel(clip, c))} title={`Animate ${c}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 3, border: "1px dashed var(--line,#e7e6e2)", borderRadius: 999, padding: "3px 9px", fontSize: 10.5, color: "var(--sk-text-2,#5d5c58)", background: "transparent", cursor: "pointer", textTransform: "capitalize" }}>
              <Plus size={10} /> {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }
function round(n: number, dp = 2): number { const f = 10 ** dp; return Math.round(n * f) / f; }

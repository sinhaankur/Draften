import { useState } from "react";

import { useSceneSync } from "./use-scene-sync";
import { Square, Circle, Diamond, Type, MoveUpRight, Minus, Image, Frame, Dot, Plus, Trash2, Pipette, Film, Play, Pause, Repeat, Sparkle, Code2, Download, Check, SlidersHorizontal, ChevronDown, ChevronRight } from "lucide-react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { type LayerEffects, type DropShadow, type BlendMode, DEFAULT_SHADOW, effectStyle } from "../canvas/effects";
import { ColorPickerField } from "./ColorPickerField";
import { InspectorSelect } from "./InspectorSelect";
import { alphaFromHex, alphaHex, withAlpha } from "./color-alpha";
import type { LottieMeta } from "../canvas/lottie";
import type { LivingImageMeta } from "../canvas/living-image";
import { livingImageClip, MOTION_PRESETS, type MotionPreset } from "../anim/presets";
import type { MotionMeta } from "../canvas/motion";
import { makeMotionMeta } from "../canvas/motion";
import type { Clip } from "../anim/clip";
import { toCss, toFramer, toLottieString } from "../anim/export";
import { TimelineEditor } from "./TimelineEditor";
import { ConstraintsPanel } from "./ConstraintsPanel";
import { deriveSketch } from "../cad/sketch";
import { AlignRow } from "./AlignRow";

/**
 * InspectPanel — the real properties inspector.
 *
 * Reads the CURRENTLY SELECTED element off the live Excalidraw scene and shows
 * its real geometry + style. The common fields (position, size, colors, text,
 * corner radius) are editable and write straight back to the canvas via
 * updateScene — so Inspect actually inspects and edits, not a placeholder.
 *
 * Multi-select shows a count + the shared basics; no selection shows guidance.
 */

type Props = { api: ExcalidrawImperativeAPI | null; cad?: boolean };

// The slice of an Excalidraw element we read/write. Excalidraw's element type is
// a big union; we only touch these well-known fields.
type El = {
  id: string;
  type: string;
  x: number; y: number;
  width: number; height: number;
  angle?: number;
  strokeColor?: string;
  strokeWidth?: number;
  backgroundColor?: string;
  opacity?: number;
  roundness?: { type: number } | null;
  text?: string;
  fontSize?: number;
  customData?: { effects?: LayerEffects; lottie?: LottieMeta; livingImage?: LivingImageMeta; motion?: MotionMeta; name?: string } | null;
};

const BLEND_MODES: BlendMode[] = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "soft-light", "hard-light", "difference", "exclusion", "color", "luminosity"];

export function InspectPanel({ api, cad }: Props) {
  const [sel, setSel] = useState<El[]>([]);
  const [, force] = useState(0);
  const [timelineOpen, setTimelineOpen] = useState(false);

  // Keep the inspector in sync with the live selection via Excalidraw's onChange
  // (push, not a 250ms poll — no lag/flicker when you select or edit a layer).
  useSceneSync(api, () => {
    try {
      const st = api!.getAppState();
      const ids = Object.keys(st.selectedElementIds || {}).filter((k) => st.selectedElementIds[k]);
      const els = api!.getSceneElements().filter((e) => ids.includes(e.id) && !e.isDeleted) as unknown as El[];
      setSel((prev) => (sameSel(prev, els) ? prev : els));
    } catch { /* scene not ready */ }
  });

  if (!api) return <Empty text="Canvas is loading…" />;
  // Empty selection → render nothing; the Design tab owns the no-selection state
  // (a single "Nothing selected" hint + the Page inspector), so we don't double up.
  if (sel.length === 0) return null;

  if (sel.length > 1) {
    return (
      <div style={pane}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ color: "var(--text-3, #8e8d88)" }}>Selected</span><span style={{ fontWeight: 600 }}>{sel.length} layers</span></div>
        <p style={{ fontSize: 12, color: "var(--text-3, #8e8d88)", marginTop: 8 }}>
          Multi-select. Pick a single layer to edit its properties, or move/align them together on the canvas.
        </p>
      </div>
    );
  }

  const el = sel[0];

  // Patch the selected element in the live scene, then nudge our own render.
  const patch = (fields: Partial<El>) => {
    const elements = api.getSceneElements().map((e) =>
      e.id === el.id ? ({ ...e, ...fields, version: (e as unknown as { version: number }).version + 1 }) : e,
    );
    api.updateScene({ elements: elements as Parameters<typeof api.updateScene>[0]["elements"] });
    setSel([{ ...el, ...fields }]);
    force((n) => n + 1);
  };

  const hasFill = el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond";
  const isText = el.type === "text";

  // A placed After Effects (Lottie) animation lives in customData.lottie.
  const lottie = el.customData?.lottie;
  const patchLottie = (next: Partial<LottieMeta>) => {
    if (!lottie) return;
    patch({ customData: { ...(el.customData ?? {}), lottie: { ...lottie, ...next } } } as Partial<El>);
  };

  // A living image (animated still) lives in customData.livingImage; its motion is
  // an anim/ Clip. The inspector edits the clip's tunables (intensity, loop length,
  // push-in) by rebuilding the preset, and toggles playback.
  const living = el.customData?.livingImage;
  const livingOpts = living ? readLivingOpts(living) : null;
  const patchLiving = (next: Partial<LivingImageMeta>) => {
    if (!living) return;
    patch({ customData: { ...(el.customData ?? {}), livingImage: { ...living, ...next } } } as Partial<El>);
  };
  const setLivingOpts = (next: Partial<ReturnType<typeof readLivingOpts>>) => {
    if (!living || !livingOpts) return;
    const merged = { ...livingOpts, ...next };
    patchLiving({ clip: livingImageClip(merged) });
  };

  // Micro-animation (customData.motion) — any node can carry one. Attaching
  // captures the node's current transform as the resting baseline; the runner
  // animates relative to it. Living images use the WebGL path instead, so we hide
  // the generic motion picker for those.
  const motion = el.customData?.motion;
  const attachMotion = (preset: MotionPreset) => {
    const base = { x: el.x, y: el.y, angle: el.angle ?? 0, opacity: el.opacity ?? 100 };
    patch({ customData: { ...(el.customData ?? {}), motion: makeMotionMeta(preset, base) } } as Partial<El>);
  };
  const patchMotion = (next: Partial<MotionMeta>) => {
    if (!motion) return;
    patch({ customData: { ...(el.customData ?? {}), motion: { ...motion, ...next } } } as Partial<El>);
  };
  const removeMotion = () => {
    if (!motion) return;
    const rest = motion.base;
    const cd = { ...(el.customData ?? {}) };
    delete (cd as { motion?: unknown }).motion;
    // restore the resting transform as we detach
    patch({ x: rest.x, y: rest.y, angle: rest.angle, opacity: rest.opacity, customData: cd } as Partial<El>);
  };

  // Effects live in customData.effects (survive convert/export; emitted as CSS).
  const fx: LayerEffects = el.customData?.effects ?? {};
  const patchEffects = (next: LayerEffects) => {
    patch({ customData: { ...(el.customData ?? {}), effects: next } } as Partial<El>);
  };
  const addShadow = () => patchEffects({ ...fx, shadows: [...(fx.shadows ?? []), { ...DEFAULT_SHADOW }] });
  const updateShadow = (i: number, s: Partial<DropShadow>) => {
    const shadows = (fx.shadows ?? []).map((sh, j) => (j === i ? { ...sh, ...s } : sh));
    patchEffects({ ...fx, shadows });
  };
  const removeShadow = (i: number) => patchEffects({ ...fx, shadows: (fx.shadows ?? []).filter((_, j) => j !== i) });

  return (
    <div style={pane}>
      {/* identity */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ display: "grid", placeItems: "center", color: "var(--accent, #3d6b5f)" }}><Glyph type={el.type} /></span>
        <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{el.type}</span>
        <span style={{ marginLeft: "auto", fontFamily: "var(--font-mono, monospace)", fontSize: 11, color: "var(--text-3, #8e8d88)" }}>
          {el.id.slice(0, 6)}
        </span>
      </div>

      {/* CAD mode — the precision section: derive a constraint sketch from the
          selected shape and show its live solve status + constraint list. */}
      {cad && (() => {
        const sketch = deriveSketch(el as unknown as Parameters<typeof deriveSketch>[0]);
        return (
          <div style={{ marginBottom: 16, paddingBottom: 14, borderBottom: "1px solid var(--df-hairline)" }}>
            <ConstraintsPanel points={sketch.points} constraints={sketch.constraints} />
          </div>
        );
      })()}

      {/* Animation (Lottie / After Effects) — only for a placed animation node */}
      {lottie && (
        <Section title="Animation">
          <div style={{ fontSize: 12, color: "var(--sk-text-2,#5d5c58)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
            <Film size={13} style={{ color: "var(--accent,#3d6b5f)", flex: "none" }} />
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lottie.name}</span>
            <span style={{ fontFamily: "var(--font-mono,monospace)", fontSize: 10.5, color: "var(--sk-text-3,#8e8d88)" }}>Lottie</span>
          </div>
          <Toggle label={lottie.autoplay ? "Playing" : "Paused"} on={lottie.autoplay}
            iconOn={<Pause size={13} />} iconOff={<Play size={13} />}
            onChange={(v) => patchLottie({ autoplay: v })} />
          <div style={{ height: 6 }} />
          <Toggle label="Loop" on={lottie.loop} iconOn={<Repeat size={13} />} iconOff={<Repeat size={13} />}
            onChange={(v) => patchLottie({ loop: v })} />
        </Section>
      )}

      {/* Animation (Living image) — a still brought to life by a WebGL loop. The
          sliders edit the anim/ Clip live; the overlay re-reads it next frame. */}
      {living && livingOpts && (
        <Section title="Animation">
          <div style={{ fontSize: 12, color: "var(--sk-text-2,#5d5c58)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
            <Film size={13} style={{ color: "var(--accent,#3d6b5f)", flex: "none" }} />
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{living.name}</span>
            <span style={{ fontFamily: "var(--font-mono,monospace)", fontSize: 10.5, color: "var(--sk-text-3,#8e8d88)" }}>Living</span>
          </div>
          <Toggle label={living.playing ? "Playing" : "Paused"} on={living.playing}
            iconOn={<Pause size={13} />} iconOff={<Play size={13} />}
            onChange={(v) => patchLiving({ playing: v })} />
          <div style={{ height: 10 }} />
          <SliderRow label="Fire" value={Math.round(livingOpts.intensity * 100)} min={0} max={100} suffix="%"
            onChange={(v) => setLivingOpts({ intensity: v / 100 })} />
          <div style={{ height: 6 }} />
          <SliderRow label="Push-in" value={Math.round(livingOpts.pushIn * 100)} min={0} max={12} suffix="%"
            onChange={(v) => setLivingOpts({ pushIn: v / 100 })} />
          <div style={{ ...grid2, marginTop: 8 }}>
            <Field label="Loop" value={Math.round(livingOpts.durationMs / 1000)} suffix="s"
              onChange={(v) => setLivingOpts({ durationMs: Math.max(2, Math.min(30, v)) * 1000 })} />
            <div />
          </div>
          <ExportMotion clip={living.clip} />
        </Section>
      )}

      {/* Motion — a micro-animation on this node (float / pulse / spin…). Hidden
          for living images, which animate via the WebGL path above. */}
      {!living && (
        <Section title="Motion">
          {!motion ? (
            <>
              <div style={{ fontSize: 11.5, color: "var(--sk-text-3,#8e8d88)", marginBottom: 8 }}>Add a looping micro-animation to this layer.</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {MOTION_PRESETS.map((pr) => (
                  <button key={pr.id} onClick={() => attachMotion(pr.id)} title={pr.hint}
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, border: "1px solid var(--line,#e7e6e2)", borderRadius: 7, padding: "7px 8px", fontSize: 12, fontWeight: 600, background: "transparent", color: "var(--t1,#1d1d1b)", cursor: "pointer" }}>
                    <Sparkle size={12} style={{ color: "var(--accent,#3d6b5f)" }} /> {pr.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: "var(--sk-text-2,#5d5c58)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkle size={13} style={{ color: "var(--accent,#3d6b5f)", flex: "none" }} />
                <span style={{ flex: 1 }}>{motion.name}</span>
                <button onClick={removeMotion} title="Remove motion" style={{ border: 0, background: "transparent", color: "var(--text-3,#8e8d88)", cursor: "pointer", display: "grid", placeItems: "center" }}><Trash2 size={13} /></button>
              </div>
              <Toggle label={motion.playing ? "Playing" : "Paused"} on={motion.playing}
                iconOn={<Pause size={13} />} iconOff={<Play size={13} />}
                onChange={(v) => patchMotion({ playing: v })} />
              <div style={{ marginTop: 8 }}>
                <InspectorSelect label="Preset" value={motion.preset}
                  onChange={(v) => attachMotion(v as MotionPreset)}
                  options={MOTION_PRESETS.map((pr) => ({ value: pr.id, label: pr.label }))} />
              </div>

              {/* dope sheet — author the keyframes by hand */}
              <button onClick={() => setTimelineOpen((o) => !o)} aria-expanded={timelineOpen}
                style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", marginTop: 8, border: 0, background: "transparent", color: "var(--sk-text-2,#5d5c58)", cursor: "pointer", fontSize: 11.5, fontWeight: 600, padding: "2px 0" }}>
                {timelineOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <SlidersHorizontal size={12} style={{ color: "var(--accent,#3d6b5f)" }} /> Edit keyframes
              </button>
              {timelineOpen && (
                <TimelineEditor clip={motion.clip} onChange={(next) => patchMotion({ clip: next })} />
              )}

              <ExportMotion clip={motion.clip} />
            </>
          )}
        </Section>
      )}

      {/* Align & distribute — at the TOP of the inspector, the Figma/Sketch
          convention. Aligns the selection to its bounding box (or the parent
          frame for a single layer); distributes evenly across 3+ layers. */}
      <AlignRow api={api} />

      {/* Position (Figma): X · Y · rotation */}
      <Section title="Position">
        <div style={grid2}>
          <Field label="X" value={el.x} onChange={(v) => patch({ x: v })} />
          <Field label="Y" value={el.y} onChange={(v) => patch({ y: v })} />
        </div>
        <div style={{ ...grid2, marginTop: 6 }}>
          <Field label="↻" value={Math.round(((el.angle ?? 0) * 180) / Math.PI)} suffix="°" onChange={(v) => patch({ angle: (v * Math.PI) / 180 })} />
          <div />
        </div>
      </Section>

      {/* Layout (Figma): W · H · corner radius */}
      <Section title="Layout">
        <div style={grid2}>
          <Field label="W" value={el.width} onChange={(v) => patch({ width: Math.max(1, v) })} />
          <Field label="H" value={el.height} onChange={(v) => patch({ height: Math.max(1, v) })} />
        </div>
        {hasFill && (
          <div style={{ ...grid2, marginTop: 6 }}>
            <Field label="⌜ ⌝" value={el.roundness ? 10 : 0} onChange={(v) => patch({ roundness: v > 0 ? { type: 3 } : null })} />
            <div />
          </div>
        )}
      </Section>

      {/* Appearance: opacity as a Sketch-style slider + number */}
      <Section title="Appearance">
        <OpacityRow value={Math.round(el.opacity ?? 100)} onChange={(v) => patch({ opacity: Math.min(100, Math.max(0, v)) })} />
      </Section>

      {/* Fill (Figma): color hex + opacity */}
      {hasFill && (
        <Section title="Fill" action={<SectionAction title="Add fill" onClick={() => patch({ backgroundColor: el.backgroundColor && el.backgroundColor !== "transparent" ? el.backgroundColor : "#7048E8" })} />}>
          <FillRow value={el.backgroundColor && el.backgroundColor !== "transparent" ? el.backgroundColor : "#ffffff"} onChange={(v) => patch({ backgroundColor: v })} api={api} />
        </Section>
      )}

      {/* Stroke (Sketch/Figma): color + width */}
      <Section title="Stroke" action={<SectionAction title="Add stroke" onClick={() => patch({ strokeWidth: Math.max(1, el.strokeWidth ?? 1) })} />}>
        <FillRow value={el.strokeColor ?? "#1d1d1b"} onChange={(v) => patch({ strokeColor: v })} api={api} />
        <div style={{ ...grid2, marginTop: 6 }}>
          <Field label="Weight" value={el.strokeWidth ?? 1} suffix="px" onChange={(v) => patch({ strokeWidth: Math.max(0, v) })} />
          <div />
        </div>
      </Section>

      {/* Text */}
      {isText && (
        <Section title="Text">
          <textarea
            value={el.text ?? ""}
            onChange={(e) => patch({ text: e.target.value })}
            rows={3}
            style={{ width: "100%", resize: "vertical", borderRadius: 8, border: "1px solid var(--line, #e7e6e2)", padding: "8px 10px", fontSize: 13, fontFamily: "inherit", background: "var(--surf, #fff)", color: "var(--t1, #1d1d1b)" }}
          />
          <div style={{ marginTop: 6 }}>
            <Field label="Size" value={el.fontSize ?? 16} onChange={(v) => patch({ fontSize: Math.max(4, v) })} />
          </div>
        </Section>
      )}

      {/* Effects (Sketch/Figma): shadows · blur · blend — stored as data, exported as CSS */}
      <Section title="Effects">
        {/* live preview chip so you SEE the shadow/blur/blend */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div style={{ width: 40, height: 28, borderRadius: 6, background: el.backgroundColor && el.backgroundColor !== "transparent" ? el.backgroundColor : "var(--accent,#3d6b5f)", ...effectStyle(fx) }} />
          <span style={{ fontSize: 11.5, color: "var(--text-3,#8e8d88)" }}>Live preview</span>
        </div>

        {(fx.shadows ?? []).map((s, i) => (
          <div key={i} style={{ border: "1px solid var(--line,#e7e6e2)", borderRadius: 8, padding: 8, marginBottom: 6, background: "var(--surf,#fff)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <div style={{ flex: 1 }}>
                <InspectorSelect label="Shadow type" value={s.kind}
                  onChange={(v) => updateShadow(i, { kind: v as DropShadow["kind"] })}
                  options={[{ value: "drop", label: "Drop shadow" }, { value: "inner", label: "Inner shadow" }]} />
              </div>
              <button onClick={() => removeShadow(i)} title="Remove" style={{ border: 0, background: "transparent", color: "var(--text-3,#8e8d88)", cursor: "pointer", display: "grid", placeItems: "center" }}><Trash2 size={13} /></button>
            </div>
            <div style={grid2}>
              <Field label="X" value={s.x} onChange={(v) => updateShadow(i, { x: v })} />
              <Field label="Y" value={s.y} onChange={(v) => updateShadow(i, { y: v })} />
            </div>
            <div style={{ ...grid2, marginTop: 6 }}>
              <Field label="Blur" value={s.blur} onChange={(v) => updateShadow(i, { blur: Math.max(0, v) })} />
              <Field label="Spread" value={s.spread} onChange={(v) => updateShadow(i, { spread: v })} />
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
              <div style={{ flex: 1 }}><FillRow value={s.color} onChange={(v) => updateShadow(i, { color: v })} api={api} /></div>
              <div style={{ width: 72 }}><Field label="%" value={s.opacity} onChange={(v) => updateShadow(i, { opacity: Math.min(100, Math.max(0, v)) })} /></div>
            </div>
          </div>
        ))}
        <button onClick={addShadow}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", border: "1px dashed var(--line,#e7e6e2)", borderRadius: 7, padding: "6px", fontSize: 12, color: "var(--text-2,#5d5c58)", background: "transparent", cursor: "pointer" }}>
          <Plus size={13} /> Add shadow
        </button>

        <div style={{ ...grid2, marginTop: 8 }}>
          <Field label="Blur" value={fx.blur ?? 0} suffix="px" onChange={(v) => patchEffects({ ...fx, blur: Math.max(0, v) })} />
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--canvas,#efeeeb)", borderRadius: 7, padding: "3px 8px" }}>
            <span style={{ fontSize: 11, color: "var(--text-3,#8e8d88)", flex: "none" }}>Blend</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <InspectorSelect label="Blend mode" inline value={fx.blend ?? "normal"}
                onChange={(v) => patchEffects({ ...fx, blend: v as BlendMode })}
                options={BLEND_MODES.map((m) => ({ value: m, label: m.replace("-", " ") }))} />
            </div>
          </div>
        </div>
      </Section>

      <button
        onClick={() => {
          const elements = api.getSceneElements().map((e) =>
            e.id === el.id ? ({ ...e, isDeleted: true }) : e,
          );
          api.updateScene({ elements: elements as Parameters<typeof api.updateScene>[0]["elements"] });
          setSel([]);
        }}
        style={{ marginTop: 14, width: "100%", border: "1px solid #e6b4b4", color: "#b23b3b", background: "transparent", borderRadius: 8, padding: "8px", fontWeight: 600, cursor: "pointer", fontSize: 13 }}
      >
        Delete layer
      </button>
    </div>
  );
}

/* ── living-image clip ↔ options ──────────────────────────────────────────── */

/** Recover the editable tunables from a living-image clip (inverse of livingImageClip). */
function readLivingOpts(meta: LivingImageMeta): { intensity: number; pushIn: number; durationMs: number } {
  const clip = meta.clip;
  const fire = clip.tracks.find((t) => t.channel === "u:fire");
  const scale = clip.tracks.find((t) => t.channel === "scale");
  const intensity = fire && fire.kind === "osc" ? fire.center : 0.7;
  // scale osc amplitude == pushIn/2, so pushIn == amplitude*2
  const pushIn = scale && scale.kind === "osc" ? scale.amplitude * 2 : 0.03;
  return { intensity: clamp01(intensity), pushIn: Math.max(0, pushIn), durationMs: clip.durationMs };
}
function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }

/* ── small presentational helpers ─────────────────────────────────────────── */

const pane: React.CSSProperties = { padding: "10px 12px", fontSize: 12.5, color: "var(--sk-text-1, #1d1d1b)" };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 };

function Empty({ text }: { text: string }) {
  return <div style={{ padding: 16, fontSize: 12, lineHeight: 1.6, color: "var(--sk-text-3, #8e8d88)" }}>{text}</div>;
}

/* Sketch-style inspector section: a small UPPERCASE muted header (clr-sidebar-
   label tier) + a hairline divider above, with Sketch's compact row rhythm. */
function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  // Figma/Sketch inspector section: an uppercase label with a hairline divider
  // above it, and an optional trailing action (the ＋ to add a fill/effect/export)
  // that the mockup shows on FILL / STROKE / EFFECTS / EXPORT headers.
  return (
    <div style={{ padding: "10px 0", borderTop: "1px solid var(--df-hairline)" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
        <span style={{ flex: 1, fontSize: "var(--df-text-11)", fontWeight: 600, letterSpacing: "0.055em", textTransform: "uppercase", color: "var(--df-text-tertiary)" }}>{title}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

/** The ＋ (and −) action button that sits on a section header, Figma-style. */
function SectionAction({ title, icon = "＋", onClick }: { title: string; icon?: string; onClick?: () => void }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="row-icon-btn"
      style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--df-text-tertiary)", width: 20, height: 20, borderRadius: "var(--df-radius-sm)", display: "grid", placeItems: "center", fontSize: 14, lineHeight: 1, flex: "none" }}>
      {icon}
    </button>
  );
}

/* A Sketch-style switch row (used by the Animation section: play/pause, loop). */
function Toggle({ label, on, iconOn, iconOff, onChange }: {
  label: string; on: boolean; iconOn: React.ReactNode; iconOff: React.ReactNode; onChange: (v: boolean) => void;
}) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} aria-label={label}
      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", border: `1px solid ${on ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)"}`, borderRadius: 7, padding: "6px 9px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--accent-soft,#e2ebe7)" : "transparent", color: on ? "var(--accent,#3d6b5f)" : "var(--t1,#1d1d1b)" }}>
      <span style={{ display: "grid", placeItems: "center", flex: "none" }}>{on ? iconOn : iconOff}</span>
      <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
      <span style={{ flex: "none", width: 30, height: 18, borderRadius: 999, background: on ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)", position: "relative", transition: "background .15s" }}>
        <span style={{ position: "absolute", top: 2, left: on ? 14 : 2, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
      </span>
    </button>
  );
}

/* Opacity: a Sketch-style slider + a number box that stay in sync. */
function OpacityRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <input type="range" min={0} max={100} value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        style={{ flex: 1, accentColor: "var(--accent, #3d6b5f)", height: 4, cursor: "pointer" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 2, background: "var(--sk-inspector-field, #ededed)", borderRadius: 6, padding: "0 8px", height: 26, width: 60 }}>
        <input type="number" min={0} max={100} value={value}
          onChange={(e) => { const v = parseInt(e.target.value); if (!Number.isNaN(v)) onChange(Math.min(100, Math.max(0, v))); }}
          style={{ width: "100%", minWidth: 0, border: 0, background: "transparent", fontSize: 12, color: "var(--sk-text-1, #1d1d1b)", fontFamily: "var(--font-mono, monospace)", outline: "none", textAlign: "right" }} />
        <span style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)" }}>%</span>
      </div>
    </div>
  );
}

/* A labelled slider + number (like OpacityRow, but with a leading label). Used by
   the Living-image animation controls. */
function SliderRow({ label, value, min, max, suffix, onChange }: {
  label: string; value: number; min: number; max: number; suffix?: string; onChange: (v: number) => void;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)", flex: "none", width: 46 }}>{label}</span>
      <input type="range" min={min} max={max} value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        style={{ flex: 1, accentColor: "var(--accent, #3d6b5f)", height: 4, cursor: "pointer" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 2, background: "var(--sk-inspector-field, #ededed)", borderRadius: 6, padding: "0 8px", height: 26, width: 58 }}>
        <input type="number" min={min} max={max} value={value}
          onChange={(e) => { const v = parseInt(e.target.value); if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v))); }}
          style={{ width: "100%", minWidth: 0, border: 0, background: "transparent", fontSize: 12, color: "var(--sk-text-1, #1d1d1b)", fontFamily: "var(--font-mono, monospace)", outline: "none", textAlign: "right" }} />
        {suffix && <span style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)" }}>{suffix}</span>}
      </div>
    </div>
  );
}

/* Export this animation's Clip as real code: copy CSS / Framer, or download a
   Lottie JSON. The pitch is "motion leaves Draften" — paste-ready, no lock-in. */
function ExportMotion({ clip }: { clip: Clip }) {
  const [copied, setCopied] = useState<string | null>(null);
  const flash = (what: string) => { setCopied(what); window.setTimeout(() => setCopied((c) => (c === what ? null : c)), 1400); };
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); flash(what); }
    catch { /* clipboard blocked — fall back to a prompt so the user still gets it */
      try { window.prompt(`Copy ${what}:`, text); } catch { /* ignore */ } }
  };
  const downloadLottie = () => {
    const blob = new Blob([toLottieString(clip)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${clip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "animation"}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url); flash("Lottie");
  };
  const btn: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "center", gap: 5, flex: 1, border: "1px solid var(--line,#e7e6e2)", borderRadius: 7, padding: "6px 6px", fontSize: 11, fontWeight: 600, background: "transparent", color: "var(--t1,#1d1d1b)", cursor: "pointer" };
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--sk-text-3,#8e8d88)", marginBottom: 6 }}>Export motion</div>
      <div style={{ display: "flex", gap: 6 }}>
        <button style={btn} title="Copy as CSS @keyframes" onClick={() => copy("CSS", toCss(clip))}>
          {copied === "CSS" ? <Check size={12} /> : <Code2 size={12} />} CSS
        </button>
        <button style={btn} title="Copy as Framer Motion code" onClick={() => copy("Framer", toFramer(clip))}>
          {copied === "Framer" ? <Check size={12} /> : <Code2 size={12} />} Framer
        </button>
        <button style={btn} title="Download as Lottie JSON" onClick={downloadLottie}>
          {copied === "Lottie" ? <Check size={12} /> : <Download size={12} />} Lottie
        </button>
      </div>
    </div>
  );
}

/* A labelled numeric field (Sketch style: label glyph inside, #ededed fill, 26px
   row, mono value). */
const skField: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, background: "var(--sk-inspector-field, #ededed)", borderRadius: 6, padding: "0 8px", height: 26 };
function Field({ label, value, suffix, onChange }: { label: string; value: number; suffix?: string; onChange: (v: number) => void }) {
  // Drag-to-scrub on the label — the Figma/VS Code gesture: press the label and
  // drag horizontally to nudge the value (1px = 1 unit, hold Shift for ×10).
  // Typing in the input still works; the label shows an ew-resize cursor.
  const scrub = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const start = Number.isFinite(value) ? value : 0;
    const move = (ev: PointerEvent) => {
      const step = ev.shiftKey ? 10 : 1;
      onChange(Math.round((start + (ev.clientX - startX) * step) * 100) / 100);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <div style={skField}>
      <span onPointerDown={scrub} role="slider" aria-label={label} aria-valuenow={Math.round(value)} tabIndex={-1}
        style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)", flex: "none", minWidth: 14, cursor: "ew-resize", userSelect: "none", touchAction: "none" }}>{label}</span>
      <input type="number" value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) onChange(v); }}
        style={{ flex: 1, minWidth: 0, border: 0, background: "transparent", fontSize: 12, color: "var(--sk-text-1, #1d1d1b)", fontFamily: "var(--font-mono, monospace)", outline: "none" }} />
      {suffix && <span style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)" }}>{suffix}</span>}
    </div>
  );
}

/* A Figma fill/stroke row: swatch · hex · eyedropper.
   The swatch is now the React Aria (Adobe) ColorPickerField — a styleable,
   keyboard-accessible popover that reads as part of Draften instead of the OS
   dialog. The pipette still uses the native EyeDropper API (WebKit/Chromium) to
   sample ANY pixel on screen — prebuilt OS colour-sampling, invoked not rebuilt. */
function FillRow({ value, onChange, api: _api }: { value: string; onChange: (v: string) => void; api?: ExcalidrawImperativeAPI | null }) {
  const canPick = typeof window !== "undefined" && "EyeDropper" in window;
  const pick = async () => {
    try {
      const Ctor = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
      const res = await new Ctor().open();
      if (res?.sRGBHex) onChange(res.sRGBHex);
    } catch { /* user cancelled */ }
  };
  // Real alpha from the colour (hex8 → %), so the opacity readout is truthful
  // rather than a hardcoded "100%". Editing it rewrites the colour's alpha.
  const alphaPct = alphaFromHex(value);
  const setAlphaPct = (pct: number) => onChange(withAlpha(value, Math.min(100, Math.max(0, pct))));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--sk-inspector-field, #ededed)", borderRadius: 6, padding: "0 8px", height: 26 }}>
      <ColorPickerField value={value} label="Fill" size={18} onChange={onChange} />
      <input value={value.replace(/^#/, "").slice(0, 6).toUpperCase()} onChange={(e) => onChange("#" + e.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6) + alphaHex(value))}
        style={{ flex: 1, minWidth: 0, border: 0, background: "transparent", fontSize: 12, color: "var(--sk-text-1, #1d1d1b)", fontFamily: "var(--font-mono, monospace)", outline: "none", textTransform: "uppercase" }} />
      {canPick && (
        <button onClick={pick} title="Sample a colour from anywhere on screen (eyedropper)"
          style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--sk-text-3, #8e8d88)", display: "grid", placeItems: "center", flex: "none", padding: 0 }}>
          <Pipette size={13} />
        </button>
      )}
      <input type="number" min={0} max={100} value={alphaPct} aria-label="Fill opacity %"
        onChange={(e) => { const v = parseInt(e.target.value); if (!Number.isNaN(v)) setAlphaPct(v); }}
        style={{ width: 34, border: 0, background: "transparent", fontSize: 11.5, color: "var(--sk-text-3, #8e8d88)", fontFamily: "var(--font-mono, monospace)", outline: "none", textAlign: "right", flex: "none" }} />
      <span style={{ fontSize: 11.5, color: "var(--text-3, #8e8d88)", flex: "none" }}>%</span>
    </div>
  );
}

/** Vector (lucide) icon per element type — matches the design system. */
function Glyph({ type }: { type: string }) {
  const sz = 15;
  switch (type) {
    case "rectangle": return <Square size={sz} />;
    case "ellipse": return <Circle size={sz} />;
    case "diamond": return <Diamond size={sz} />;
    case "text": return <Type size={sz} />;
    case "arrow": return <MoveUpRight size={sz} />;
    case "line": return <Minus size={sz} />;
    case "image": return <Image size={sz} />;
    case "frame": return <Frame size={sz} />;
    default: return <Dot size={sz} />;
  }
}

function sameSel(a: El[], b: El[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x.id !== y.id || x.x !== y.x || x.y !== y.y || x.width !== y.width || x.height !== y.height ||
      x.strokeColor !== y.strokeColor || x.strokeWidth !== y.strokeWidth || x.backgroundColor !== y.backgroundColor || x.text !== y.text ||
      x.angle !== y.angle || x.opacity !== y.opacity || x.fontSize !== y.fontSize) return false;
  }
  return true;
}

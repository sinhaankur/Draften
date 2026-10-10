import { useEffect, useState } from "react";
import { Square, Circle, Diamond, Type, MoveUpRight, Minus, Image, Frame, Dot, Plus, Trash2, Pipette, Film, Play, Pause, Repeat } from "lucide-react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { type LayerEffects, type DropShadow, type BlendMode, DEFAULT_SHADOW, effectStyle } from "../canvas/effects";
import { ColorPickerField } from "./ColorPickerField";
import { InspectorSelect } from "./InspectorSelect";
import { alphaFromHex, alphaHex, withAlpha } from "./color-alpha";
import type { LottieMeta } from "../canvas/lottie";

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

type Props = { api: ExcalidrawImperativeAPI | null };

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
  customData?: { effects?: LayerEffects; lottie?: LottieMeta; name?: string } | null;
};

const BLEND_MODES: BlendMode[] = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "soft-light", "hard-light", "difference", "exclusion", "color", "luminosity"];

export function InspectPanel({ api }: Props) {
  const [sel, setSel] = useState<El[]>([]);
  const [, force] = useState(0);

  // Poll selection from the live scene (Excalidraw doesn't expose a selection
  // subscription; a light interval keeps the panel in sync without coupling).
  useEffect(() => {
    if (!api) return;
    let raf = 0;
    const tick = () => {
      try {
        const st = api.getAppState();
        const ids = Object.keys(st.selectedElementIds || {}).filter((k) => st.selectedElementIds[k]);
        const els = api.getSceneElements().filter((e) => ids.includes(e.id) && !e.isDeleted) as unknown as El[];
        setSel((prev) => (sameSel(prev, els) ? prev : els));
      } catch { /* scene not ready */ }
      raf = window.setTimeout(tick, 250) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [api]);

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
        <Section title="Fill">
          <FillRow value={el.backgroundColor && el.backgroundColor !== "transparent" ? el.backgroundColor : "#ffffff"} onChange={(v) => patch({ backgroundColor: v })} api={api} />
        </Section>
      )}

      {/* Stroke (Sketch/Figma): color + width */}
      <Section title="Stroke">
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

/* ── small presentational helpers ─────────────────────────────────────────── */

const pane: React.CSSProperties = { padding: "10px 12px", fontSize: 12.5, color: "var(--sk-text-1, #1d1d1b)" };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 };

function Empty({ text }: { text: string }) {
  return <div style={{ padding: 16, fontSize: 12, lineHeight: 1.6, color: "var(--sk-text-3, #8e8d88)" }}>{text}</div>;
}

/* Sketch-style inspector section: a small UPPERCASE muted header (clr-sidebar-
   label tier) + a hairline divider above, with Sketch's compact row rhythm. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: "10px 0", borderTop: "1px solid var(--sk-inspector-separator, rgba(0,0,0,.07))" }}>
      <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.055em", textTransform: "uppercase", color: "var(--sk-text-3, #8e8d88)", marginBottom: 8 }}>{title}</div>
      {children}
    </div>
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

/* A labelled numeric field (Sketch style: label glyph inside, #ededed fill, 26px
   row, mono value). */
const skField: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, background: "var(--sk-inspector-field, #ededed)", borderRadius: 6, padding: "0 8px", height: 26 };
function Field({ label, value, suffix, onChange }: { label: string; value: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <div style={skField}>
      <span style={{ fontSize: 11, color: "var(--sk-text-3, #8e8d88)", flex: "none", minWidth: 14 }}>{label}</span>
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

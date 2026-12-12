/**
 * AlignRow — the align/distribute row at the TOP of the inspector.
 *
 * Both Figma and Sketch put alignment at the very top of the properties panel:
 * six align buttons (left/center/right · top/middle/bottom) plus distribute.
 * With one layer selected they align to the parent frame; with 2+ they align to
 * the selection's bounding box; distribute needs 3+. This mirrors AlignBar's
 * math but renders inline in the inspector instead of as a canvas overlay.
 */

import {
  AlignHorizontalJustifyStart, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
  AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween,
} from "lucide-react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useState } from "react";
import { useSceneSync } from "./use-scene-sync";

type El = { id: string; x: number; y: number; width: number; height: number; isDeleted?: boolean; frameId?: string };

export function AlignRow({ api }: { api: ExcalidrawImperativeAPI | null }) {
  const [count, setCount] = useState(0);
  useSceneSync(api, () => {
    try {
      const st = api!.getAppState();
      const n = Object.keys(st.selectedElementIds || {}).filter((k) => st.selectedElementIds[k]).length;
      setCount((c) => (c === n ? c : n));
    } catch { /* not ready */ }
  });
  if (!api || count < 1) return null;

  const selected = (): El[] => {
    const st = api.getAppState();
    const ids = Object.keys(st.selectedElementIds || {}).filter((k) => st.selectedElementIds[k]);
    return api.getSceneElements().filter((e) => ids.includes(e.id) && !e.isDeleted) as unknown as El[];
  };
  const write = (patch: Map<string, { x?: number; y?: number }>) => {
    const els = api.getSceneElements().map((e) => (patch.has(e.id) ? { ...e, ...patch.get(e.id) } : e));
    api.updateScene({ elements: els as Parameters<typeof api.updateScene>[0]["elements"] });
  };

  // single selection aligns to its frame (or a 0,0 page box as a fallback)
  const frameBox = (e: El) => {
    if (e.frameId) {
      const f = api.getSceneElements().find((x) => x.id === e.frameId) as unknown as El | undefined;
      if (f) return { minX: f.x, maxX: f.x + f.width, minY: f.y, maxY: f.y + f.height };
    }
    return null;
  };
  const bounds = (els: El[]) => {
    if (els.length === 1) {
      const fb = frameBox(els[0]);
      if (fb) return fb;
    }
    return {
      minX: Math.min(...els.map((e) => e.x)),
      maxX: Math.max(...els.map((e) => e.x + e.width)),
      minY: Math.min(...els.map((e) => e.y)),
      maxY: Math.max(...els.map((e) => e.y + e.height)),
    };
  };

  const alignH = (mode: "left" | "center" | "right") => {
    const els = selected(); const b = bounds(els); const p = new Map<string, { x: number }>();
    for (const e of els) p.set(e.id, { x: mode === "left" ? b.minX : mode === "right" ? b.maxX - e.width : (b.minX + b.maxX) / 2 - e.width / 2 });
    write(p);
  };
  const alignV = (mode: "top" | "middle" | "bottom") => {
    const els = selected(); const b = bounds(els); const p = new Map<string, { y: number }>();
    for (const e of els) p.set(e.id, { y: mode === "top" ? b.minY : mode === "bottom" ? b.maxY - e.height : (b.minY + b.maxY) / 2 - e.height / 2 });
    write(p);
  };
  const distribute = (axis: "h" | "v") => {
    const els = selected().slice().sort((a, b) => (axis === "h" ? a.x - b.x : a.y - b.y));
    if (els.length < 3) return;
    const b = bounds(els);
    const total = axis === "h" ? b.maxX - b.minX : b.maxY - b.minY;
    const sizes = els.reduce((s, e) => s + (axis === "h" ? e.width : e.height), 0);
    const gap = (total - sizes) / (els.length - 1);
    let pos = axis === "h" ? b.minX : b.minY;
    const p = new Map<string, { x?: number; y?: number }>();
    for (const e of els) { p.set(e.id, axis === "h" ? { x: pos } : { y: pos }); pos += (axis === "h" ? e.width : e.height) + gap; }
    write(p);
  };

  const canDistribute = count >= 3;
  const btn = (title: string, onClick: () => void, icon: React.ReactNode, disabled = false) => (
    <button title={title} aria-label={title} onClick={onClick} disabled={disabled}
      style={{
        flex: 1, display: "grid", placeItems: "center", height: 26,
        border: "1px solid var(--df-hairline)", background: "var(--df-surface-raised)",
        color: disabled ? "var(--df-text-disabled)" : "var(--df-text-secondary)",
        borderRadius: "var(--df-radius-sm)", cursor: disabled ? "default" : "pointer",
      }}>
      {icon}
    </button>
  );

  return (
    <div style={{ padding: "10px 0", borderTop: "1px solid var(--df-hairline)" }}>
      <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
        {btn("Align left", () => alignH("left"), <AlignHorizontalJustifyStart size={14} />)}
        {btn("Align horizontal centers", () => alignH("center"), <AlignHorizontalJustifyCenter size={14} />)}
        {btn("Align right", () => alignH("right"), <AlignHorizontalJustifyEnd size={14} />)}
        {btn("Align top", () => alignV("top"), <AlignVerticalJustifyStart size={14} />)}
        {btn("Align vertical centers", () => alignV("middle"), <AlignVerticalJustifyCenter size={14} />)}
        {btn("Align bottom", () => alignV("bottom"), <AlignVerticalJustifyEnd size={14} />)}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        {btn("Distribute horizontally", () => distribute("h"), <AlignHorizontalSpaceBetween size={14} />, !canDistribute)}
        {btn("Distribute vertically", () => distribute("v"), <AlignVerticalSpaceBetween size={14} />, !canDistribute)}
      </div>
    </div>
  );
}

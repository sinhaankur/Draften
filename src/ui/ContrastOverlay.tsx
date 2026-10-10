/**
 * ContrastOverlay — live WCAG flagging for text layers on the canvas.
 *
 * For every visible text element we compute its contrast (Adobe Leonardo)
 * against whatever sits directly behind it — the top-most filled shape it
 * overlaps, else the artboard/page, else white — and draw a small ⚠ badge at the
 * text's top-left when it fails WCAG AA for its size (3:1 for large text, 4.5:1
 * otherwise). It's a read-only SVG drawn OVER the canvas in screen space, the
 * same pattern as MeasureOverlay, so it never touches Excalidraw's scene.
 *
 * Toggleable: off by default, so it's an opt-in audit (like Figma's a11y
 * plugins), not visual noise. Driven by `enabled`.
 */
import { useEffect, useState } from "react";
import { sceneCoordsToViewportCoords } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { contrastRatio } from "./contrast";

type El = {
  id: string;
  type: string;
  x: number; y: number; width: number; height: number;
  isDeleted?: boolean;
  strokeColor?: string;
  backgroundColor?: string;
  fontSize?: number;
  opacity?: number;
};

type Flag = { id: string; x: number; y: number; ratio: number; need: number };

const LARGE_TEXT_PX = 24; // WCAG: ≥24px (or ≥18.66px bold) is "large text" → 3:1

export function ContrastOverlay({ api, enabled }: { api: ExcalidrawImperativeAPI | null; enabled: boolean }) {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [view, setView] = useState({ scrollX: 0, scrollY: 0, zoom: 1, offsetLeft: 0, offsetTop: 0 });

  useEffect(() => {
    if (!api || !enabled) { setFlags([]); return; }
    let raf = 0;
    const tick = () => {
      try {
        const st = api.getAppState() as unknown as {
          scrollX: number; scrollY: number; zoom: { value: number }; offsetLeft: number; offsetTop: number;
        };
        setView((v) => {
          const next = { scrollX: st.scrollX, scrollY: st.scrollY, zoom: st.zoom.value, offsetLeft: st.offsetLeft, offsetTop: st.offsetTop };
          return same(v, next) ? v : next;
        });
        const els = (api.getSceneElements() as unknown as El[]).filter((e) => !e.isDeleted);
        const next: Flag[] = [];
        for (const t of els) {
          if (t.type !== "text" || !t.strokeColor) continue;
          const fg = t.strokeColor;
          const bg = behind(t, els);
          if (!bg) continue;
          const ratio = contrastRatio(fg, bg);
          if (ratio <= 0) continue;
          const need = (t.fontSize ?? 16) >= LARGE_TEXT_PX ? 3 : 4.5;
          if (ratio < need) next.push({ id: t.id, x: t.x, y: t.y, ratio, need });
        }
        setFlags((prev) => (sameFlags(prev, next) ? prev : next));
      } catch { /* scene not ready */ }
      raf = window.setTimeout(tick, 200) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [api, enabled]);

  if (!enabled || flags.length === 0) return null;
  const vp = { zoom: { value: view.zoom }, offsetLeft: view.offsetLeft, offsetTop: view.offsetTop, scrollX: view.scrollX, scrollY: view.scrollY } as unknown as Parameters<typeof sceneCoordsToViewportCoords>[1];

  return (
    <svg style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 5, overflow: "visible" }}>
      {flags.map((f) => {
        const p = sceneCoordsToViewportCoords({ sceneX: f.x, sceneY: f.y }, vp);
        return (
          <g key={f.id} transform={`translate(${p.x - 8}, ${p.y - 8})`}>
            <rect x={0} y={0} rx={4} width={70} height={18} fill="#b23b3b" />
            <text x={8} y={13} fontSize={11} fontFamily="monospace" fill="#fff" fontWeight={600}>
              ⚠ {f.ratio.toFixed(1)}:1
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * The colour directly behind a text element: the top-most (last-drawn) filled,
 * opaque shape whose box contains the text's centre; else undefined (caller skips
 * — no reliable background to judge against). Reading order follows z-order, so
 * iterate from the end.
 */
function behind(text: El, els: El[]): string | undefined {
  const cx = text.x + text.width / 2;
  const cy = text.y + text.height / 2;
  for (let i = els.length - 1; i >= 0; i--) {
    const e = els[i];
    if (e.id === text.id || e.type === "text" || e.type === "arrow" || e.type === "line") continue;
    const fill = e.backgroundColor;
    if (!fill || fill === "transparent") continue;
    if ((e.opacity ?? 100) < 60) continue; // too sheer to judge against
    if (cx >= e.x && cx <= e.x + e.width && cy >= e.y && cy <= e.y + e.height) {
      return fill.length >= 7 ? fill.slice(0, 7) : fill; // ignore any alpha for the ratio
    }
  }
  return undefined;
}

type View = { scrollX: number; scrollY: number; zoom: number; offsetLeft: number; offsetTop: number };
function same(a: View, b: View): boolean {
  return a.scrollX === b.scrollX && a.scrollY === b.scrollY && a.zoom === b.zoom && a.offsetLeft === b.offsetLeft && a.offsetTop === b.offsetTop;
}

function sameFlags(a: Flag[], b: Flag[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].ratio !== b[i].ratio) return false;
  }
  return true;
}

/**
 * ContrastOverlay — live WCAG flagging for text layers on the canvas.
 *
 * For every visible text element we compute its contrast (Adobe Leonardo)
 * against whatever sits directly behind it and draw a small ⚠ ratio badge at the
 * text's top-left when it fails WCAG AA for its size (3:1 large, else 4.5:1).
 * Clicking a badge selects that layer and scrolls it into view, so the audit is
 * a jump-to-fix, not just a read-out. The scan logic lives in
 * canvas/contrast-audit.ts (pure, shared with the Review panel).
 *
 * Badges are an SVG drawn OVER the canvas in screen space (MeasureOverlay
 * pattern); only the badge rects take pointer events, never the canvas itself.
 * Off by default — an opt-in audit, not visual noise. Driven by `enabled`.
 */
import { useEffect, useState } from "react";
import { sceneCoordsToViewportCoords } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { auditContrast, type AuditEl, type ContrastFlag } from "../canvas/contrast-audit";
import { selectAndReveal } from "../canvas/layer-actions";

export function ContrastOverlay({ api, enabled }: { api: ExcalidrawImperativeAPI | null; enabled: boolean }) {
  const [flags, setFlags] = useState<ContrastFlag[]>([]);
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
        const next = auditContrast(api.getSceneElements() as unknown as AuditEl[]);
        setFlags((prev) => (sameFlags(prev, next) ? prev : next));
      } catch { /* scene not ready */ }
      raf = window.setTimeout(tick, 200) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [api, enabled]);

  if (!api || !enabled || flags.length === 0) return null;
  const canvas = api; // narrowed non-null for the badge handlers
  const vp = { zoom: { value: view.zoom }, offsetLeft: view.offsetLeft, offsetTop: view.offsetTop, scrollX: view.scrollX, scrollY: view.scrollY } as unknown as Parameters<typeof sceneCoordsToViewportCoords>[1];

  return (
    <svg style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 5, overflow: "visible" }}>
      {flags.map((f) => {
        const p = sceneCoordsToViewportCoords({ sceneX: f.x, sceneY: f.y }, vp);
        return (
          <g
            key={f.id}
            transform={`translate(${p.x - 8}, ${p.y - 8})`}
            role="button"
            tabIndex={0}
            aria-label={`Fix low-contrast text "${f.label}" — ${f.ratio.toFixed(1)} to 1, needs ${f.need} to 1`}
            onClick={() => selectAndReveal(canvas, f.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectAndReveal(canvas, f.id); } }}
            style={{ pointerEvents: "auto", cursor: "pointer" }}
          >
            <title>{`${f.label}: ${f.ratio.toFixed(2)}:1 (needs ${f.need}:1) — click to select`}</title>
            <rect x={0} y={0} rx={4} width={72} height={18} fill="#b23b3b" />
            <text x={8} y={13} fontSize={11} fontFamily="monospace" fill="#fff" fontWeight={600}>
              ⚠ {f.ratio.toFixed(1)}:1
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type View = { scrollX: number; scrollY: number; zoom: number; offsetLeft: number; offsetTop: number };
function same(a: View, b: View): boolean {
  return a.scrollX === b.scrollX && a.scrollY === b.scrollY && a.zoom === b.zoom && a.offsetLeft === b.offsetLeft && a.offsetTop === b.offsetTop;
}

function sameFlags(a: ContrastFlag[], b: ContrastFlag[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].ratio !== b[i].ratio) return false;
  }
  return true;
}

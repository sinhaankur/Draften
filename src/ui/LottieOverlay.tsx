/**
 * LottieOverlay — paints live After Effects (Lottie) animations over their
 * placeholder nodes on the canvas.
 *
 * Each animation is a rectangle node carrying `customData.lottie` (see
 * canvas/lottie.ts). This overlay polls the scene for those nodes, positions a
 * DOM container over each in screen space (the MeasureOverlay/ContrastOverlay
 * pattern), and drives a `lottie-web` (Airbnb, MIT) player inside it. Players are
 * created when a node appears and destroyed when it leaves — no leaks.
 *
 * Read-only over the canvas: pointer events pass through to Excalidraw, so you
 * still select/move the underlying node; the animation just rides on top.
 */
import { useEffect, useRef, useState } from "react";
import { sceneCoordsToViewportCoords } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { AnimationItem } from "lottie-web";

import type { LottieMeta } from "../canvas/lottie";

type Placed = { id: string; x: number; y: number; width: number; height: number; meta: LottieMeta };

export function LottieOverlay({ api }: { api: ExcalidrawImperativeAPI | null }) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [view, setView] = useState({ scrollX: 0, scrollY: 0, zoom: 1, offsetLeft: 0, offsetTop: 0 });

  // Poll scene for lottie nodes + the viewport transform.
  useEffect(() => {
    if (!api) { setPlaced([]); return; }
    let raf = 0;
    const tick = () => {
      try {
        const st = api.getAppState() as unknown as { scrollX: number; scrollY: number; zoom: { value: number }; offsetLeft: number; offsetTop: number };
        setView((v) => {
          const next = { scrollX: st.scrollX, scrollY: st.scrollY, zoom: st.zoom.value, offsetLeft: st.offsetLeft, offsetTop: st.offsetTop };
          return same(v, next) ? v : next;
        });
        const els = api.getSceneElements() as unknown as Array<{ id: string; x: number; y: number; width: number; height: number; isDeleted?: boolean; customData?: { lottie?: LottieMeta } | null }>;
        const next: Placed[] = [];
        for (const e of els) {
          const meta = e.customData?.lottie;
          if (!e.isDeleted && meta) next.push({ id: e.id, x: e.x, y: e.y, width: e.width, height: e.height, meta });
        }
        setPlaced((prev) => (samePlaced(prev, next) ? prev : next));
      } catch { /* scene not ready */ }
      raf = window.setTimeout(tick, 120) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [api]);

  if (!api || placed.length === 0) return null;
  const vp = { zoom: { value: view.zoom }, offsetLeft: view.offsetLeft, offsetTop: view.offsetTop, scrollX: view.scrollX, scrollY: view.scrollY } as unknown as Parameters<typeof sceneCoordsToViewportCoords>[1];

  return (
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 4, overflow: "hidden" }}>
      {placed.map((p) => {
        const tl = sceneCoordsToViewportCoords({ sceneX: p.x, sceneY: p.y }, vp);
        return (
          <LottiePlayer
            key={p.id}
            meta={p.meta}
            left={tl.x}
            top={tl.y}
            width={p.width * view.zoom}
            height={p.height * view.zoom}
          />
        );
      })}
    </div>
  );
}

/** One animation. Owns its lottie-web instance for its whole lifetime. */
function LottiePlayer({ meta, left, top, width, height }: { meta: LottieMeta; left: number; top: number; width: number; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const metaRef = useRef(meta);
  metaRef.current = meta; // always the latest, for the async build closure

  // Build the player once per animation data; rebuild only if the data changes.
  // lottie-web is lazy-loaded (~250KB) so it only ships when an animation is
  // actually placed — the same deferred-import pattern as io/files.ts.
  // Build the player when the animation DATA changes (expensive). Start in the
  // meta's initial play state; subsequent play/pause/loop changes are handled by
  // the cheap effect below so pausing holds the current frame (no restart).
  useEffect(() => {
    let cancelled = false;
    void import("lottie-web").then(({ default: lottie }) => {
      if (cancelled || !ref.current) return;
      const anim = lottie.loadAnimation({
        container: ref.current,
        renderer: "svg",
        loop: metaRef.current.loop,
        autoplay: metaRef.current.autoplay,
        animationData: structuredCloneSafe(meta.data),
      });
      animRef.current = anim;
      // apply the latest play state in case it changed during the async import
      anim.loop = metaRef.current.loop;
      if (metaRef.current.autoplay) anim.play(); else anim.pause();
    });
    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- play state handled below
  }, [meta.data]);

  // React to play/pause + loop toggles without rebuilding (pause holds the frame).
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    anim.loop = meta.loop;
    if (meta.autoplay) anim.play(); else anim.pause();
  }, [meta.autoplay, meta.loop]);

  return (
    <div
      ref={ref}
      aria-label={`Animation: ${meta.name}`}
      style={{ position: "absolute", left, top, width, height, pointerEvents: "none" }}
    />
  );
}

/** lottie mutates the data it's given; hand it a copy so the node's JSON stays clean. */
function structuredCloneSafe<T>(x: T): T {
  try { return structuredClone(x); } catch { return JSON.parse(JSON.stringify(x)); }
}

type View = { scrollX: number; scrollY: number; zoom: number; offsetLeft: number; offsetTop: number };
function same(a: View, b: View): boolean {
  return a.scrollX === b.scrollX && a.scrollY === b.scrollY && a.zoom === b.zoom && a.offsetLeft === b.offsetLeft && a.offsetTop === b.offsetTop;
}
function samePlaced(a: Placed[], b: Placed[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].width !== b[i].width || a[i].height !== b[i].height || a[i].meta !== b[i].meta) return false;
  }
  return true;
}

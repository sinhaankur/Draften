import { useEffect } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/**
 * useSceneSync — run `sync` whenever the Excalidraw scene or selection changes.
 *
 * Replaces the per-panel 300ms `setTimeout(tick)` polling that made panels feel
 * laggy and flicker. Excalidraw fires `onChange` on every scene/appState edit, so
 * a push updates the panel in the same frame. A slow safety-net interval covers
 * the rare change that doesn't emit onChange (and older API versions without it).
 *
 * `sync` should be cheap + idempotent (identity-checked setState), since it may
 * run on every pointer-driven scene edit. NOTE: onChange does NOT fire for pure
 * pan/zoom or mouse-move — overlays that track those (Measure, Lottie) keep their
 * own fast poll; this hook is for scene/selection-driven panels.
 *
 * Pass `enabled: false` to pause (e.g. a panel that's only live when its mode is
 * active), matching the old `if (!enabled) return` guards.
 */
export function useSceneSync(
  api: ExcalidrawImperativeAPI | null,
  sync: () => void,
  opts: { enabled?: boolean; safetyMs?: number } = {},
) {
  const { enabled = true, safetyMs = 1500 } = opts;
  useEffect(() => {
    if (!api || !enabled) return;
    sync(); // seed immediately on mount / dependency change
    const unsub = api.onChange?.(sync);
    const safety = window.setInterval(sync, safetyMs);
    return () => { try { unsub?.(); } catch { /* older api */ } window.clearInterval(safety); };
    // `sync` is expected to be stable (defined inline in a component is fine; it
    // closes over the api which is the real dependency). We intentionally key only
    // on api/enabled so we don't resubscribe every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, enabled, safetyMs]);
}

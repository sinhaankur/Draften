/**
 * run-living-image — place a living-image node on the canvas.
 *
 * This is the executor the `living-image` skill triggers. It takes an image
 * (the selected image node's bytes, or a provided data URL) and drops a
 * living-image placeholder node; LivingImageOverlay then paints the live fire
 * loop over it, driven by the default clip from anim/presets.
 *
 * It reuses the live-canvas handle registered by apply-action.ts, so the skill
 * UI doesn't need an Excalidraw ref threaded through it.
 */

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { makeLivingImageMeta, makeLivingImageElement } from "./living-image";
import type { LivingImageOptions } from "../anim/presets";

/** Load an image's natural size (for aspect-correct placement). */
function imageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = () => resolve({ w: 1, h: 1 });
    img.src = src;
  });
}

/**
 * Find a selected (or sole) image element on the canvas and return its data URL
 * + size, or null. Excalidraw stores image bytes in a file store keyed by fileId.
 */
export async function selectedImageSrc(api: ExcalidrawImperativeAPI): Promise<{ src: string; w: number; h: number } | null> {
  const els = api.getSceneElements() as unknown as Array<{ id: string; type: string; fileId?: string; isDeleted?: boolean }>;
  const appState = api.getAppState() as unknown as { selectedElementIds?: Record<string, boolean> };
  const selected = appState.selectedElementIds ?? {};
  const images = els.filter((e) => e.type === "image" && !e.isDeleted && e.fileId);
  const pick = images.find((e) => selected[e.id]) ?? images[0];
  if (!pick?.fileId) return null;
  const files = (api.getFiles?.() ?? {}) as Record<string, { dataURL?: string }>;
  const src = files[pick.fileId]?.dataURL;
  if (!src) return null;
  const { w, h } = await imageSize(src);
  return { src, w, h };
}

/**
 * Create a living-image node from a data URL and append it to the scene,
 * centered-ish in view. Returns the new node id, or null if the canvas isn't ready.
 */
export async function placeLivingImage(
  api: ExcalidrawImperativeAPI,
  src: string,
  name = "Living image",
  opts?: LivingImageOptions,
): Promise<string | null> {
  const { w, h } = await imageSize(src);
  const meta = makeLivingImageMeta(name, src, w, h, opts);
  const skeleton = makeLivingImageElement(meta, 0, 0);

  const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
  const fresh = convertToExcalidrawElements([skeleton] as Parameters<typeof convertToExcalidrawElements>[0]);
  // convertToExcalidrawElements can drop unknown fields; re-attach customData.
  for (const el of fresh as unknown as Array<{ customData?: unknown }>) {
    if (!el.customData) (el as { customData?: unknown }).customData = skeleton.customData;
  }
  const existing = api.getSceneElements();
  api.updateScene({ elements: [...existing, ...fresh] });
  api.scrollToContent(fresh, { fitToContent: true, animate: true });
  const first = (fresh as unknown as Array<{ id: string }>)[0];
  return first?.id ?? null;
}

/**
 * The skill entry point. Animate the selected image if there is one; otherwise
 * fall back to the provided demo src so the capability is always demonstrable.
 */
export async function runLivingImage(
  api: ExcalidrawImperativeAPI,
  demoSrc: string,
  opts?: LivingImageOptions,
): Promise<{ ok: boolean; usedSelection: boolean }> {
  const sel = await selectedImageSrc(api);
  if (sel) {
    await placeLivingImage(api, sel.src, "Living image", opts);
    return { ok: true, usedSelection: true };
  }
  if (demoSrc) {
    await placeLivingImage(api, demoSrc, "Living image · demo", opts);
    return { ok: true, usedSelection: false };
  }
  return { ok: false, usedSelection: false };
}

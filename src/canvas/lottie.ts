/**
 * Lottie support — play After Effects animations on the Draften canvas.
 *
 * Lottie (Bodymovin) is After Effects' open, JSON export format; `lottie-web`
 * (Airbnb, MIT) renders it in the browser. Rather than a timeline engine,
 * Draften represents each animation as a normal placeholder RECTANGLE node that
 * carries the animation in `customData.lottie` — so it selects, moves, resizes,
 * and z-orders like any layer — and a canvas-anchored overlay (LottieOverlay)
 * paints the live animation over that node. Static design tool, live media on
 * top, no new document concepts.
 *
 * This module is the pure part: validate/parse the JSON and build the node. The
 * player lives in ui/LottieOverlay.tsx.
 */

/** Minimal shape of a Bodymovin/Lottie animation document. */
export type LottieData = {
  /** version */ v?: string;
  /** in point / out point / frame rate */ ip?: number; op?: number; fr?: number;
  /** composition width / height — used to size the placeholder node */
  w?: number; h?: number;
  /** layers — presence is our main "is this really a Lottie?" signal */
  layers?: unknown[];
  [k: string]: unknown;
};

/** What we stash on the node so the overlay can render + control it. */
export type LottieMeta = {
  name: string;
  /** the full animation JSON */
  data: LottieData;
  /** playback state (editable from the inspector later) */
  loop: boolean;
  autoplay: boolean;
};

/**
 * Parse + validate a Lottie JSON string. Returns the typed data, or throws a
 * clear error — a plain JSON object isn't necessarily a Lottie, so we check the
 * signature fields (layers + dimensions) rather than trusting the extension.
 */
export function parseLottie(json: string): LottieData {
  let obj: unknown;
  try {
    obj = JSON.parse(json);
  } catch {
    throw new Error("Not valid JSON — a Lottie file is a JSON animation exported from After Effects (Bodymovin).");
  }
  if (!isLottie(obj)) {
    throw new Error("This JSON isn't a Lottie animation (missing layers / dimensions). Export from After Effects with the Bodymovin plugin, or use a LottieFiles .json.");
  }
  return obj;
}

/** Structural check: does this look like a Bodymovin animation? */
export function isLottie(obj: unknown): obj is LottieData {
  if (!obj || typeof obj !== "object") return false;
  const o = obj as Record<string, unknown>;
  return Array.isArray(o.layers) && typeof o.w === "number" && typeof o.h === "number";
}

/** Natural size of the animation, clamped so a huge comp doesn't fill the canvas. */
export function lottieSize(data: LottieData, max = 480): { width: number; height: number } {
  const w = Math.max(1, data.w ?? 200);
  const h = Math.max(1, data.h ?? 200);
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/**
 * Build the placeholder scene element for an animation. It's a transparent
 * rectangle carrying the Lottie in customData; LottieOverlay paints over it. The
 * returned object is a partial Excalidraw element (the canvas fills defaults).
 */
export function makeLottieElement(meta: LottieMeta, x: number, y: number) {
  const { width, height } = lottieSize(meta.data);
  const id = `lottie-${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    type: "rectangle" as const,
    x, y, width, height,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid" as const,
    roughness: 0,
    roundness: null,
    // customData survives convert/save; `name` drives the layer list.
    customData: { name: meta.name, lottie: meta },
  };
}

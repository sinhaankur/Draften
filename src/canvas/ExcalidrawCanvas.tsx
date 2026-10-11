import { convertToExcalidrawElements, Excalidraw } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { useMemo } from "react";

import { loadSaved, scheduleSave } from "../io/persist";
import { useEditor } from "../state/store";
import type { ExElement } from "./elements-to-nodes";

/**
 * The Draften canvas — built on Excalidraw (MIT), not a hand-rolled 2D canvas.
 *
 * Why: a real design/diagram canvas needs grouping, multi-select, snapping,
 * binding arrows, resize/rotate, and undo/redo. Excalidraw ships all of that,
 * battle-tested. Draften keeps its own shell (top bar, boards, design-system
 * spine, AI, importers) and mounts Excalidraw as the drawing surface, configured
 * for a crisp/precise look (roughness 0, not the default sketchy style).
 *
 * The seed shows the unified idea: a UI card (design) + a two-node flow whose
 * arrow BINDS to the shapes — it snaps to their edges and follows when moved, the
 * "things work together" behaviour that was missing. Elements are authored as an
 * Excalidraw *skeleton* and expanded with convertToExcalidrawElements (which fills
 * in the fractional index / binding internals correctly).
 */
// Debounced scene→model reconciliation. Excalidraw's onChange fires on every
// pointer move; reconciling on each would be wasteful, so coalesce to the trailing
// edge. Module-scoped so the timer survives re-renders (like persist's scheduleSave).
let syncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync(elements: readonly ExElement[]) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    try { useEditor.getState().syncFromScene(elements); } catch { /* model sync is best-effort; the canvas is still the live truth */ }
  }, 700);
}

export function ExcalidrawCanvas({
  theme,
  onReady,
}: {
  theme?: "light" | "dark";
  /** receives the Excalidraw API so the app can push a template scene */
  onReady?: (api: ExcalidrawImperativeAPI) => void;
}) {
  const initialData = useMemo(
    () => {
      // Restore the user's saved work if there is any (your work is never lost);
      // otherwise seed the welcome artboards on a true first launch.
      const saved = loadSaved();
      return {
        elements: saved ? (saved.elements as ReturnType<typeof convertToExcalidrawElements>) : convertToExcalidrawElements(seedSkeleton()),
        appState: {
          currentItemRoughness: 0, // crisp, precise shapes (not hand-drawn)
          currentItemFillStyle: "solid" as const, // solid fills (not hatched) — new shapes read like Figma/Sketch
          currentItemFontFamily: 2, // Nunito — the normal (non-handwritten) font
          currentItemStrokeColor: "#3d6b5f",
          // Sketch-accurate canvas: a neutral cool grey (not the old warm beige),
          // so white artboards read as cards on it the way Sketch shows them.
          // Migrate the old beige/near-black saved values to the new greys so
          // existing documents update, not just fresh ones.
          viewBackgroundColor: sketchCanvasBg(saved?.appState?.viewBackgroundColor as string | undefined, theme),
          gridSize: 20,
        },
        files: saved?.files as Record<string, never> | undefined,
        scrollToContent: true,
      };
    },
    // seed/restore once; the `theme` prop below drives light/dark
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Excalidraw
        initialData={initialData}
        excalidrawAPI={(api) => {
          // Defer onReady to a microtask: this callback fires DURING Excalidraw's
          // own mount, so calling the parent's setState synchronously here warns
          // ("setState on a component not yet mounted"). A microtask runs it just
          // after mount completes — same frame, no warning.
          queueMicrotask(() => onReady?.(api));
          // Frame all the artboards nicely on open (spacious, like the mockup)
          setTimeout(() => {
            try { api.scrollToContent(api.getSceneElements(), { fitToContent: true, animate: false }); } catch { /* ignore */ }
          }, 60);
        }}
        onChange={(elements, appState, files) => {
          // Auto-save (debounced) so closing the app never loses work.
          scheduleSave(() => ({ elements, appState: appState as unknown as Record<string, unknown>, files: files as unknown as Record<string, unknown> }));
          // Reconcile the live scene back into the document model (debounced), so
          // doc.nodes reflects your canvas edits — not just the last import/AI load.
          // Export, code-view, MCP and git read doc.nodes; this stops them drifting.
          scheduleSync(elements as unknown as readonly ExElement[]);
        }}
        theme={theme === "dark" ? "dark" : "light"}
        UIOptions={{
          canvasActions: {
            changeViewBackgroundColor: false,
            clearCanvas: true,
            export: { saveFileToDisk: true },
            loadScene: true,
            saveToActiveFile: false,
            toggleTheme: false,
          },
        }}
      />
    </div>
  );
}

/**
 * The seed as an Excalidraw element skeleton. `label` makes a shape carry
 * centered text; an arrow with `start`/`end` element refs BINDS to those shapes.
 * convertToExcalidrawElements() turns this into full, valid Excalidraw elements.
 */
// The three Onboarding artboards from the approved v2 mockup, side by side —
// Welcome · Create account · Connect repository. White phone frames (390×852) with
// real content + the teal primary button, so the canvas opens populated like the
// screenshot instead of an empty flowchart.
const INK = "#1d1d1b", MUTED = "#8e8d88", LINE = "#e7e6e2", ACC = "#3d6b5f", SURF = "#ffffff";

/** The EXACT Sketch canvas-page-background, read from Sketch.app's own asset
 *  catalog (clr-canvas-page-background): light 0.9607 → #f5f5f5, dark 0.0706 →
 *  #121212. Migrates old/legacy saved values so existing docs update too. */
function sketchCanvasBg(saved: string | undefined, theme: "light" | "dark" | undefined): string {
  const light = "#f5f5f5", dark = "#121212";
  const legacy = new Set(["#efeeeb", "#f0f0f0", "#151514", "#1a1a19", "#2b2b2b", "#2c2c2c", ""]);
  if (!saved || legacy.has(saved.toLowerCase())) return theme === "dark" ? dark : light;
  return saved;
}
const AW = 393, AH = 852; // artboard size — iPhone 16 Pro (matches v2: 393×852)

// Each artboard is a REAL frame; children are listed in the frame's `children`
// array (that's how Excalidraw's skeleton links them). Named layers → the tree
// reads well (SketchApp-style). Every child carries its own id.
let _sid = 0;
const sid = (p: string) => `${p}-${_sid++}`;

// Layer names ride in customData.name (Excalidraw preserves customData; the bare
// `name` field is dropped for non-frame elements). The Layers panel reads it.
function text(id: string, x: number, y: number, t: string, size = 15, color = INK, name?: string) {
  return { id, type: "text" as const, x, y, text: t, fontSize: size, fontFamily: 2, strokeColor: color, roughness: 0, ...(name ? { customData: { name } } : {}) };
}
const CW = AW - 64; // content width inside an artboard (32px padding each side)
function field(id: string, x: number, y: number, ph: string, name: string) {
  return { id, type: "rectangle" as const, x, y, width: CW, height: 46, roughness: 0, fillStyle: "solid" as const, strokeColor: LINE, backgroundColor: SURF, strokeWidth: 1, roundness: { type: 3 } as const, customData: { name },
    label: { text: ph, fontSize: 13, fontFamily: 2, strokeColor: MUTED } };
}
function button(id: string, x: number, y: number, t: string, name = "Primary button") {
  return { id, type: "rectangle" as const, x, y, width: CW, height: 50, roughness: 0, fillStyle: "solid" as const, strokeColor: ACC, backgroundColor: ACC, strokeWidth: 1, roundness: { type: 3 } as const, customData: { name },
    label: { text: t, fontSize: 14, fontFamily: 2, strokeColor: "#ffffff" } };
}

function seedSkeleton() {
  const x1 = 80, x2 = x1 + AW + 60, x3 = x2 + AW + 60;
  const PAD = 32;                 // artboard inner padding
  const top = 80;                 // frames start at y=80
  const btnY = top + AH - 110;    // primary button near the bottom (matches v2)

  // Artboard 1: Welcome — hero image up top, title/body low, button at bottom
  const w = {
    mark: { id: sid("w"), type: "ellipse" as const, x: x1 + (AW - 130) / 2, y: top + 90, width: 130, height: 130, roughness: 0, fillStyle: "solid" as const, strokeColor: LINE, backgroundColor: "#f3f3f1", strokeWidth: 1, name: "Mark" },
    title: text(sid("w"), x1 + PAD, top + 480, "Your designs, in\nyour repo", 26, INK, "Title"),
    body: text(sid("w"), x1 + PAD, top + 560, "Branch, commit and review boards\nthe same way your team ships code.", 13, MUTED, "Body"),
    btn: button(sid("w"), x1 + PAD, btnY, "Get started"),
  };
  // Artboard 2: Create account
  const a = {
    title: text(sid("a"), x2 + PAD, top + 90, "Create account", 24, INK, "Title"),
    emailL: text(sid("a"), x2 + PAD, top + 170, "Email", 12, MUTED, "Email label"),
    emailF: field(sid("a"), x2 + PAD, top + 194, "name@studio.dev", "Email field"),
    pwL: text(sid("a"), x2 + PAD, top + 264, "Password", 12, MUTED, "Password label"),
    pwF: field(sid("a"), x2 + PAD, top + 288, "••••••••", "Password field"),
    btn: button(sid("a"), x2 + PAD, btnY, "Continue"),
  };
  // Artboard 3: Connect repository
  const c = {
    title: text(sid("c"), x3 + PAD, top + 90, "Where do your\ndesigns live?", 24, INK, "Title"),
    gh: field(sid("c"), x3 + PAD, top + 200, "GitHub", "GitHub row"),
    gl: field(sid("c"), x3 + PAD, top + 258, "GitLab", "GitLab row"),
    url: field(sid("c"), x3 + PAD, top + 316, "Any git URL (SSH or HTTPS)", "Any git URL row"),
    note: text(sid("c"), x3 + PAD, top + 388, "You stay in the flow with your code.", 12, MUTED, "Footnote"),
  };

  // Each artboard reads as a CARD lifted off the grey canvas (Sketch-style): a
  // soft SHADOW rect behind, then the white SHEET on top with a hairline border.
  // Excalidraw has no shape shadows, so the shadow is its own faint offset rect.
  // Drawn first = behind the content.
  // fillStyle:"solid" is ESSENTIAL — Excalidraw defaults to "hachure" (hatched,
  // see-through) fill, which made the artboard look transparent/faint. Solid =
  // a real opaque white card, like Figma/Sketch.
  const shadow = (id: string, x: number) =>
    ({ id, type: "rectangle" as const, x: x - 2, y: 86, width: AW + 4, height: AH + 2, roughness: 0, fillStyle: "solid" as const, strokeColor: "transparent", backgroundColor: "#8a8a8a", opacity: 22, strokeWidth: 0, roundness: { type: 3 } as const, customData: { name: "Shadow" } });
  const sheet = (id: string, x: number) =>
    ({ id, type: "rectangle" as const, x, y: 80, width: AW, height: AH, roughness: 0, fillStyle: "solid" as const, strokeColor: "#e9e9e9", backgroundColor: SURF, strokeWidth: 1, customData: { name: "Artboard" } });
  const shw = shadow(sid("shadow"), x1), sha = shadow(sid("shadow"), x2), shc = shadow(sid("shadow"), x3);
  const sw = sheet(sid("sheet"), x1), sa = sheet(sid("sheet"), x2), sc = sheet(sid("sheet"), x3);

  return [
    shw, sha, shc, // shadows first (behind everything)
    sw, sa, sc,
    ...Object.values(w), ...Object.values(a), ...Object.values(c),
    { type: "frame" as const, name: "Welcome", x: x1, y: 80, width: AW, height: AH, children: [sw.id, ...Object.values(w).map((e) => e.id)] },
    { type: "frame" as const, name: "Create account", x: x2, y: 80, width: AW, height: AH, children: [sa.id, ...Object.values(a).map((e) => e.id)] },
    { type: "frame" as const, name: "Connect repository", x: x3, y: 80, width: AW, height: AH, children: [sc.id, ...Object.values(c).map((e) => e.id)] },
  ];
}

/** Convert an Excalidraw element skeleton to full elements (for template loads). */
export function toElements(skeleton: Parameters<typeof convertToExcalidrawElements>[0]) {
  return convertToExcalidrawElements(skeleton);
}

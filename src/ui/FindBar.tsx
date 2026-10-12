import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  findMatches, replacePatchFor, replaceAllPatches,
  DEFAULT_FIND_OPTIONS, type FindEl, type FindOptions, type ReplacePatch,
} from "../canvas/find-replace";
import { selectAndReveal } from "../canvas/layer-actions";
import { useSceneSync } from "./use-scene-sync";

/**
 * FindBar — ⌘F find & replace across the canvas (text + optionally layer names).
 *
 * Ported from the @draften/ui spec. A floating panel top-right of the canvas:
 * type to find (live hit count + next/prev), optionally a replacement, with
 * case / whole-word / layer-name toggles. Replace one or all. The matching logic
 * is in canvas/find-replace.ts (tested); this is the surface + the apply-to-scene.
 */
export function FindBar({ api, onClose }: { api: ExcalidrawImperativeAPI | null; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [opts, setOpts] = useState<FindOptions>(DEFAULT_FIND_OPTIONS);
  const [index, setIndex] = useState(0);
  const [els, setEls] = useState<FindEl[]>([]);

  // keep the element list in sync so the hit count is live as you edit
  useSceneSync(api, () => {
    try { setEls(api!.getSceneElements() as unknown as FindEl[]); } catch { /* not ready */ }
  }, { safetyMs: 2000 });

  const hits = useMemo(() => findMatches(els, query, opts), [els, query, opts]);

  useEffect(() => { setIndex((i) => (hits.length ? Math.min(i, hits.length - 1) : 0)); }, [hits.length]);

  const go = (delta: number) => {
    if (!hits.length || !api) return;
    const j = (index + delta + hits.length) % hits.length;
    setIndex(j);
    selectAndReveal(api, hits[j].id);
  };

  // Apply replace patches to the live scene. Bound text labels live on the text
  // element itself in Excalidraw's element array, so patching `text` by id works
  // for both standalone text and (its own) bound-text element.
  const applyPatches = (patches: Record<string, ReplacePatch>) => {
    if (!api || !Object.keys(patches).length) return;
    const next = api.getSceneElements().map((e) => {
      const p = patches[e.id];
      if (!p) return e;
      const merged: Record<string, unknown> = { ...e };
      if (p.text !== undefined) merged.text = p.text;
      if (p.name !== undefined) merged.customData = { ...(e.customData as object), name: p.name };
      return merged;
    });
    api.updateScene({ elements: next as Parameters<typeof api.updateScene>[0]["elements"] });
  };

  const replaceOne = () => { const h = hits[index]; if (h) applyPatches({ [h.id]: replacePatchFor(h, query, replacement, opts) }); };
  const replaceAll = () => applyPatches(replaceAllPatches(els, query, replacement, opts));

  const flag = (key: keyof FindOptions, label: string, title: string) => (
    <button onClick={() => setOpts((o) => ({ ...o, [key]: !o[key] }))} aria-pressed={opts[key]} title={title}
      style={{ border: `1px solid ${opts[key] ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)"}`, cursor: "pointer",
        borderRadius: "var(--r-ctl)", padding: "2px 8px", fontSize: 11, fontWeight: 600,
        background: opts[key] ? "var(--acc-soft,#e2ebe7)" : "transparent",
        color: opts[key] ? "var(--accent,#3d6b5f)" : "var(--text-3,#8e8d88)" }}>
      {label}
    </button>
  );

  return (
    <div role="search" aria-label="Find and replace"
      style={{ position: "absolute", right: 14, top: 14, width: 340, zIndex: 40,
        background: "var(--panel,#fbfbfa)", border: "1px solid var(--line,#e7e6e2)", borderRadius: "var(--r-card)",
        boxShadow: "var(--shadow-2, 0 8px 24px rgba(0,0,0,.14))", padding: "var(--s3)", display: "flex", flexDirection: "column", gap: "var(--s2)" }}>
      <div style={{ display: "flex", gap: "var(--s2)", alignItems: "center" }}>
        <input autoFocus aria-label="Find" placeholder="Find text" value={query}
          onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
          onKeyDown={(e) => { if (e.key === "Enter") go(e.shiftKey ? -1 : 1); if (e.key === "Escape") onClose(); }}
          style={inp} />
        <span style={{ flex: "none", fontFamily: "var(--font-mono,monospace)", fontSize: 11, color: "var(--text-3,#8e8d88)", minWidth: 54, textAlign: "right" }}>
          {query ? (hits.length ? `${index + 1} of ${hits.length}` : "None") : ""}
        </span>
        <button onClick={() => go(-1)} disabled={!hits.length} title="Previous (Shift+Enter)" style={navBtn}>‹</button>
        <button onClick={() => go(1)} disabled={!hits.length} title="Next (Enter)" style={navBtn}>›</button>
        <button onClick={onClose} title="Close (Esc)" aria-label="Close find" style={{ ...navBtn, border: 0 }}><X size={14} /></button>
      </div>
      <div style={{ display: "flex", gap: "var(--s2)", alignItems: "center" }}>
        <input aria-label="Replace with" placeholder="Replace with" value={replacement}
          onChange={(e) => setReplacement(e.target.value)} style={inp} />
        <button onClick={replaceOne} disabled={!hits.length} style={btn}>Replace</button>
        <button onClick={replaceAll} disabled={!hits.length} style={{ ...btn, background: "var(--accent,#3d6b5f)", color: "#fff", borderColor: "var(--accent,#3d6b5f)" }}>All</button>
      </div>
      <div style={{ display: "flex", gap: "var(--s1)", flexWrap: "wrap" }}>
        {flag("caseSensitive", "Aa", "Match case")}
        {flag("wholeWord", "Whole word", "Whole word only")}
        {flag("names", "Layer names", "Also search layer names")}
      </div>
    </div>
  );
}

const inp: React.CSSProperties = {
  flex: 1, minWidth: 0, borderRadius: "var(--r-ctl)", border: "1px solid var(--line,#e7e6e2)",
  padding: "6px 9px", fontSize: 12.5, background: "var(--surf,#fff)", color: "var(--t1,#1d1d1b)",
};
const btn: React.CSSProperties = {
  flex: "none", border: "1px solid var(--line,#e7e6e2)", borderRadius: "var(--r-ctl)", cursor: "pointer",
  padding: "6px 10px", fontSize: 12, fontWeight: 600, background: "var(--surf,#fff)", color: "var(--t1,#1d1d1b)",
};
const navBtn: React.CSSProperties = {
  flex: "none", width: 26, height: 26, border: "1px solid var(--line,#e7e6e2)", borderRadius: "var(--r-ctl)",
  cursor: "pointer", background: "transparent", color: "var(--t1,#1d1d1b)", fontSize: 15, display: "grid", placeItems: "center",
};

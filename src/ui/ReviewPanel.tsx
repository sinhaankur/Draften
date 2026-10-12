import { useState } from "react";
import { MapPin, Plus, Trash2, Contrast, Wand2, CheckCircle2 } from "lucide-react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useChangelog } from "../state/changelog";
import { useAnnotations } from "../state/annotations-store";
import { useA11y } from "../state/a11y";
import { auditContrast, type AuditEl, type ContrastFlag } from "../canvas/contrast-audit";
import { selectAndReveal, fixContrast, applyLintFix } from "../canvas/layer-actions";
import { designLint, lintSummary, type LintEl, type LintIssue } from "../canvas/design-lint";
import { useEditor } from "../state/store";
import { useSceneSync } from "./use-scene-sync";

/**
 * ReviewPanel — a real, working review flow.
 *
 * You can add comments (kept in local state, persisted to localStorage so they
 * survive reloads) and set a verdict (Approve / Request changes / Pending). The
 * verdict is RECORDED to the changelog so it shows in the Console + History as a
 * real event — honest provenance, not a decorative button. Comments resolve/unresolve.
 */

type Comment = { id: string; text: string; at: number; resolved: boolean };
type Verdict = "pending" | "approved" | "changes";

const KEY = "draften-review";
function load(): { comments: Comment[]; verdict: Verdict } {
  try { const r = JSON.parse(localStorage.getItem(KEY) || ""); if (r && Array.isArray(r.comments)) return r; } catch { /* fresh */ }
  return { comments: [], verdict: "pending" };
}
function save(s: { comments: Comment[]; verdict: Verdict }) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage off */ }
}

export function ReviewPanel({ boardName, api }: { boardName: string; api?: ExcalidrawImperativeAPI | null }) {
  const init = load();
  const [comments, setComments] = useState<Comment[]>(init.comments);
  const [verdict, setVerdict] = useState<Verdict>(init.verdict);
  const [draft, setDraft] = useState("");
  const record = useChangelog((s) => s.record);

  const persist = (c: Comment[], v: Verdict) => { setComments(c); setVerdict(v); save({ comments: c, verdict: v }); };

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const next = [...comments, { id: crypto.randomUUID(), text, at: Date.now(), resolved: false }];
    persist(next, verdict);
    setDraft("");
    record({ author: "you", summary: `Review comment: "${text.slice(0, 60)}"`, actions: [] });
  };

  const toggle = (id: string) => persist(comments.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c)), verdict);
  const remove = (id: string) => persist(comments.filter((c) => c.id !== id), verdict);

  const setV = (v: Verdict) => {
    persist(comments, v);
    record({ author: "you", summary: v === "approved" ? `Approved "${boardName}"` : v === "changes" ? `Requested changes on "${boardName}"` : `Reset review on "${boardName}"`, actions: [] });
  };

  const open = comments.filter((c) => !c.resolved).length;

  return (
    <div className="pane-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AnnotationsList />

      <A11yAudit api={api} />

      <DesignLintAudit api={api} />

      <div>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{boardName}</div>
        <div style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "2px 10px", fontSize: 11.5, fontWeight: 600,
          background: verdict === "approved" ? "#e7f3ee" : verdict === "changes" ? "#fdedeb" : "var(--canvas, #efeeeb)",
          color: verdict === "approved" ? "#2f7d5b" : verdict === "changes" ? "#b23b3b" : "var(--text-3, #8e8d88)" }}>
          {verdict === "approved" ? "✓ Approved" : verdict === "changes" ? "● Changes requested" : "○ In review"}
          <span style={{ opacity: 0.7 }}>· {open} open</span>
        </div>
      </div>

      {/* add a comment */}
      <div style={{ display: "flex", gap: 6 }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") add(); }}
          placeholder="Add a review comment…"
          style={{ flex: 1, minWidth: 0, borderRadius: 8, border: "1px solid var(--line, #e7e6e2)", padding: "7px 10px", fontSize: 12.5, background: "var(--surf, #fff)", color: "var(--t1, #1d1d1b)" }}
        />
        <button onClick={add} disabled={!draft.trim()}
          style={{ border: 0, borderRadius: 8, padding: "0 12px", fontSize: 12.5, fontWeight: 600, cursor: draft.trim() ? "pointer" : "not-allowed",
            background: draft.trim() ? "var(--accent, #3d6b5f)" : "var(--canvas, #efeeeb)", color: draft.trim() ? "#fff" : "var(--text-3, #8e8d88)" }}>
          Add
        </button>
      </div>

      {/* comments */}
      {comments.length === 0 ? (
        <div style={{ fontSize: 12, color: "var(--text-3, #8e8d88)" }}>No comments yet. Add one above — it logs to the Console too.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {comments.map((c) => (
            <div key={c.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--line, #e7e6e2)", background: "var(--surf, #fff)", opacity: c.resolved ? 0.55 : 1 }}>
              <button onClick={() => toggle(c.id)} title={c.resolved ? "Reopen" : "Resolve"}
                style={{ flex: "none", width: 18, height: 18, borderRadius: 5, border: "1px solid var(--line, #e7e6e2)", cursor: "pointer", background: c.resolved ? "var(--accent, #3d6b5f)" : "transparent", color: "#fff", fontSize: 11, lineHeight: "16px" }}>
                {c.resolved ? "✓" : ""}
              </button>
              <span style={{ flex: 1, fontSize: 12.5, textDecoration: c.resolved ? "line-through" : "none", color: "var(--t1, #1d1d1b)" }}>{c.text}</span>
              <button onClick={() => remove(c.id)} title="Delete" aria-label="Delete comment" style={{ flex: "none", border: 0, background: "transparent", color: "var(--text-3, #8e8d88)", cursor: "pointer", fontSize: 14, minWidth: 28, minHeight: 28 }}>×</button>
            </div>
          ))}
        </div>
      )}

      {/* verdict */}
      <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
        <button onClick={() => setV("changes")}
          style={{ flex: 1, padding: "8px", borderRadius: 8, border: "1px solid var(--line, #e7e6e2)", background: "var(--surf, #fff)", color: "var(--t1, #1d1d1b)", cursor: "pointer", fontSize: 12.5, fontWeight: 600 }}>
          Request changes
        </button>
        <button onClick={() => setV("approved")} className="ai-btn" style={{ flex: 1, justifyContent: "center" }}>Approve</button>
      </div>
      {verdict !== "pending" && (
        <button onClick={() => setV("pending")} style={{ border: 0, background: "transparent", color: "var(--text-3, #8e8d88)", cursor: "pointer", fontSize: 11.5, textDecoration: "underline" }}>
          Reset to in-review
        </button>
      )}
    </div>
  );
}

/**
 * AnnotationsList — the side list of the canvas annotation pins (the numbered
 * notes dropped with the toolbar's "Add a note" tool). Shows each note, lets you
 * arm the drop tool, edit text, or delete. The pins themselves live on the canvas
 * (AnnotationLayer); this is the readable index of them.
 */
function AnnotationsList() {
  const items = useAnnotations((s) => s.items);
  const dropping = useAnnotations((s) => s.dropping);
  const setDropping = useAnnotations((s) => s.setDropping);
  const update = useAnnotations((s) => s.update);
  const remove = useAnnotations((s) => s.remove);
  const clear = useAnnotations((s) => s.clear);

  return (
    <div style={{ border: "1px solid var(--line, #e7e6e2)", borderRadius: 10, padding: 10, background: "var(--surf,#fff)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
        <MapPin size={14} style={{ color: "#e5a000" }} />
        <span style={{ fontSize: 12.5, fontWeight: 600 }}>Annotations</span>
        <span style={{ fontSize: 11, color: "var(--text-3,#8e8d88)" }}>{items.length}</span>
        {items.length > 0 && <button onClick={clear} style={{ marginLeft: "auto", border: 0, background: "transparent", color: "var(--text-3,#8e8d88)", fontSize: 11, cursor: "pointer" }}>Clear</button>}
      </div>

      <button onClick={() => setDropping(!dropping)}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", border: `1px solid ${dropping ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)"}`, borderRadius: 8, padding: "7px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: dropping ? "var(--accent-soft,#e2ebe7)" : "transparent", color: dropping ? "var(--accent,#3d6b5f)" : "var(--t1,#1d1d1b)" }}>
        <Plus size={14} /> {dropping ? "Click the canvas to place… (Esc to cancel)" : "Add note on canvas"}
      </button>

      {items.length === 0 ? (
        <p style={{ fontSize: 11.5, color: "var(--text-3,#8e8d88)", margin: "8px 0 0", lineHeight: 1.5 }}>Drop numbered pins on the canvas for specs or review feedback.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          {items.map((p) => (
            <div key={p.id} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <span style={{ flex: "none", width: 20, height: 20, borderRadius: "50%", background: "#e5a000", color: "#1d1d1b", fontSize: 11, fontWeight: 700, display: "grid", placeItems: "center", marginTop: 2 }}>{p.n}</span>
              <input value={p.text} onChange={(e) => update(p.id, { text: e.target.value })} placeholder="Add a note…"
                style={{ flex: 1, minWidth: 0, border: "1px solid var(--line,#e7e6e2)", borderRadius: 6, padding: "5px 8px", fontSize: 12, background: "var(--surf,#fff)", color: "var(--t1,#1d1d1b)" }} />
              <button onClick={() => remove(p.id)} title="Delete" aria-label="Delete annotation" className="row-icon-btn"
                style={{ flex: "none", width: 28, height: 28, border: 0, background: "transparent", color: "var(--text-3,#8e8d88)", cursor: "pointer", display: "grid", placeItems: "center", borderRadius: 6 }}><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* Design lint — the 7 "pro" checks from the @draften/ui spec (spelling, clipped
   text, outside-artboard, unstyled color, small hit target, off-grid — plus the
   contrast one the A11y section owns). Each issue has a one-click fix. Live off the
   scene. This is the quality signal a serious design tool shows. */
function DesignLintAudit({ api }: { api?: ExcalidrawImperativeAPI | null }) {
  const [issues, setIssues] = useState<LintIssue[]>([]);
  // color tokens from the document's design system → the "unstyled color" check
  const tokens = useEditor((s) => s.doc.designSystem?.tokens?.colors ?? {});
  const styleColors = Object.values(tokens).filter((v): v is string => typeof v === "string");

  useSceneSync(api ?? null, () => {
    try {
      const els = api!.getSceneElements() as unknown as LintEl[];
      // the contrast check is already owned by the A11y section above — drop it here
      const next = designLint(els, styleColors).filter((i) => i.kind !== "Low contrast");
      setIssues((prev) => (sameIssues(prev, next) ? prev : next));
    } catch { /* scene not ready */ }
  }, { safetyMs: 2000 });

  const s = lintSummary(issues);
  const apply = (i: LintIssue) => { if (api) { applyLintFix(api, i.id, i.fix() as Record<string, unknown>); } };
  const fixAll = () => { if (!api) return; for (const i of issues) applyLintFix(api, i.id, i.fix() as Record<string, unknown>); };

  const dot = (sev: LintIssue["severity"]) => sev === "error" ? "#b23b3b" : sev === "warning" ? "#c9930a" : "#8e8d88";

  return (
    <div style={{ border: "1px solid var(--line, #e7e6e2)", borderRadius: "var(--r-card)", padding: "var(--s3)", background: "var(--surf,#fff)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--s2)", marginBottom: "var(--s2)" }}>
        <CheckCircle2 size={14} style={{ color: "var(--accent,#3d6b5f)" }} />
        <span style={{ fontSize: 12.5, fontWeight: 600 }}>Design checks</span>
        <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999,
          background: issues.length ? "rgba(201,147,10,.14)" : "rgba(31,122,77,.12)",
          color: issues.length ? "#8a6500" : "#1f7a4d" }}>
          {issues.length ? `${issues.length} to review` : "✓ All clear"}
        </span>
      </div>

      {issues.length === 0 ? (
        <p style={{ fontSize: 11.5, color: "var(--text-3,#8e8d88)", margin: 0, lineHeight: 1.5 }}>
          No clipped text, off-grid layers, tiny tap targets or unstyled colors. New issues show here with a one-click fix.
        </p>
      ) : (
        <>
          <button onClick={fixAll} disabled={!api}
            title="Apply every suggested fix"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", marginBottom: "var(--s2)", border: 0, borderRadius: "var(--r-ctl)", padding: "7px", fontSize: 12.5, fontWeight: 600, cursor: api ? "pointer" : "not-allowed", background: "var(--accent,#3d6b5f)", color: "#fff" }}>
            <Wand2 size={14} /> Fix all ({issues.length}) · {s.error}E {s.warning}W {s.note}N
          </button>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--s1)" }}>
            {issues.map((i, idx) => (
              <div key={`${i.id}-${i.kind}-${idx}`} style={{ display: "flex", alignItems: "center", gap: "var(--s2)", border: "1px solid var(--line,#e7e6e2)", borderRadius: "var(--r-ctl)", padding: "4px 6px" }}>
                <button onClick={() => api && selectAndReveal(api, i.id)} title="Select on canvas"
                  style={{ display: "flex", alignItems: "center", gap: 7, flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "transparent", cursor: "pointer", padding: "2px" }}>
                  <span style={{ flex: "none", width: 7, height: 7, borderRadius: "50%", background: dot(i.severity) }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 12, color: "var(--t1,#1d1d1b)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.kind} · {i.layer}</span>
                    <span style={{ display: "block", fontSize: 10.5, color: "var(--text-3,#8e8d88)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.message}</span>
                  </span>
                </button>
                <button onClick={() => apply(i)} title={i.fixLabel}
                  style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid var(--accent,#3d6b5f)", borderRadius: "var(--r-ctl)", padding: "3px 7px", fontSize: 11, fontWeight: 600, cursor: "pointer", background: "transparent", color: "var(--accent,#3d6b5f)" }}>
                  <Wand2 size={11} /> Fix
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Shallow identity check so the lint list doesn't re-render on every scene tick. */
function sameIssues(a: LintIssue[], b: LintIssue[]): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i]?.id && x.kind === b[i]?.kind && x.message === b[i]?.message);
}

/* Accessibility audit — a live WCAG contrast check.
   The switch turns the on-canvas badge overlay on/off; the panel ALSO always
   shows how many text layers currently fail (polled from the scene) and lists
   them worst-first, each a one-click jump-to-fix. Powered by Adobe Leonardo.
   Opt-in overlay, like Figma's accessibility plugins. */
function A11yAudit({ api }: { api?: ExcalidrawImperativeAPI | null }) {
  const on = useA11y((s) => s.contrastAudit);
  const toggle = useA11y((s) => s.toggleContrastAudit);
  const flags = useContrastFlags(api);

  return (
    <div style={{ border: "1px solid var(--line, #e7e6e2)", borderRadius: 10, padding: 10, background: "var(--surf,#fff)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
        <Contrast size={14} style={{ color: "var(--accent,#3d6b5f)" }} />
        <span style={{ fontSize: 12.5, fontWeight: 600 }}>Accessibility</span>
        {/* live count badge: green when clean, red when issues */}
        <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999,
          background: flags.length ? "rgba(178,59,59,.12)" : "rgba(31,122,77,.12)",
          color: flags.length ? "#b23b3b" : "#1f7a4d" }}>
          {flags.length ? `${flags.length} issue${flags.length > 1 ? "s" : ""}` : "✓ No issues"}
        </span>
      </div>

      <button onClick={toggle} role="switch" aria-checked={on}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", border: `1px solid ${on ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)"}`, borderRadius: 8, padding: "7px 9px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--accent-soft,#e2ebe7)" : "transparent", color: on ? "var(--accent,#3d6b5f)" : "var(--t1,#1d1d1b)" }}>
        <span style={{ flex: "none", width: 30, height: 18, borderRadius: 999, background: on ? "var(--accent,#3d6b5f)" : "var(--line,#e7e6e2)", position: "relative", transition: "background .15s" }}>
          <span style={{ position: "absolute", top: 2, left: on ? 14 : 2, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
        </span>
        <span style={{ flex: 1, textAlign: "left" }}>Show badges on canvas</span>
      </button>

      {flags.length === 0 ? (
        <p style={{ fontSize: 11.5, color: "var(--text-3,#8e8d88)", margin: "8px 0 0", lineHeight: 1.5 }}>
          Text layers are legible against their backgrounds (WCAG AA). New low-contrast text is flagged here and on the canvas.
        </p>
      ) : (
        <>
          <button onClick={() => api && [...flags].forEach((f) => fixContrast(api, f))} disabled={!api}
            title="Recolour every flagged text to the nearest accessible colour (Adobe Leonardo)"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", marginTop: 8, border: 0, borderRadius: 8, padding: "7px", fontSize: 12.5, fontWeight: 600, cursor: api ? "pointer" : "not-allowed", background: "var(--accent,#3d6b5f)", color: "#fff" }}>
            <Wand2 size={14} /> Fix all ({flags.length})
          </button>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
            {[...flags].sort((a, b) => a.ratio - b.ratio).map((f) => (
              <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--line,#e7e6e2)", borderRadius: 7, padding: "4px 6px" }}>
                <button onClick={() => api && selectAndReveal(api, f.id)} title={`${f.ratio.toFixed(2)}:1 — needs ${f.need}:1. Click to select on canvas.`}
                  style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "transparent", cursor: "pointer", padding: "2px 2px" }}>
                  <span style={{ flex: "none", width: 12, height: 12, borderRadius: 3, background: f.bg, border: "1px solid rgba(0,0,0,.12)" }} />
                  <span style={{ flex: "none", width: 12, height: 12, borderRadius: 3, background: f.fg, border: "1px solid rgba(0,0,0,.12)", marginLeft: -4 }} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--t1,#1d1d1b)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.label}</span>
                  <span style={{ flex: "none", fontSize: 10.5, fontWeight: 600, fontFamily: "var(--font-mono,monospace)", color: "#b23b3b" }}>{f.ratio.toFixed(1)}:1</span>
                </button>
                <button onClick={() => api && fixContrast(api, f)} title="Recolour this text to the nearest accessible colour (Leonardo)"
                  style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid var(--accent,#3d6b5f)", borderRadius: 6, padding: "3px 7px", fontSize: 11, fontWeight: 600, cursor: "pointer", background: "transparent", color: "var(--accent,#3d6b5f)" }}>
                  <Wand2 size={11} /> Fix
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Watch the live scene for contrast failures — pushed off Excalidraw's onChange
 *  (contrast depends only on element colours, not the viewport, so no poll). */
function useContrastFlags(api?: ExcalidrawImperativeAPI | null): ContrastFlag[] {
  const [flags, setFlags] = useState<ContrastFlag[]>([]);
  useSceneSync(api ?? null, () => {
    try {
      const next = auditContrast(api!.getSceneElements() as unknown as AuditEl[]);
      setFlags((prev) => (sameIds(prev, next) ? prev : next));
    } catch { /* scene not ready */ }
  });
  return flags;
}

function sameIds(a: ContrastFlag[], b: ContrastFlag[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].id !== b[i].id || a[i].ratio !== b[i].ratio) return false;
  return true;
}

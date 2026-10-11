import { useRef, useState } from "react";
import { Sparkles, Upload, Trash2, ChevronRight, ChevronDown, Zap, FileText } from "lucide-react";

import { useSkills } from "../state/skills-store";
import type { Skill } from "../model/skill";

/**
 * SkillsPanel — the capability library the app loads skills into.
 *
 * Skills are Markdown files (from Claude, Codex, anywhere) that teach Draften a
 * capability. Built-in defaults load on launch; the user drops more `.md` files to
 * add to them. This panel makes that library visible + manageable: grouped by
 * category, each with an enable toggle, trigger + source, and its instructions on
 * expand. Dropping a file here (or on the window) registers it.
 */
export function SkillsPanel() {
  const skills = useSkills((s) => s.skills);
  const addDropped = useSkills((s) => s.addDropped);
  const remove = useSkills((s) => s.remove);
  const setEnabled = useSkills((s) => s.setEnabled);

  const [status, setStatus] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: File[]) => {
    const mds = files.filter((f) => /\.md$/i.test(f.name));
    if (!mds.length) { setStatus("Drop a .md skill file."); return; }
    let added = 0;
    for (const f of mds) {
      try { addDropped(await f.text()); added++; }
      catch (e) { setStatus(`${f.name}: ${(e as Error).message}`); }
    }
    if (added) setStatus(`Added ${added} skill${added === 1 ? "" : "s"} ✓`);
  };

  const toggleOpen = (name: string) =>
    setOpen((o) => { const n = new Set(o); n.has(name) ? n.delete(name) : n.add(name); return n; });

  // group by category so a long list stays scannable (the UX call: a flat list of
  // a dozen skills reads as noise; categories give it shape)
  const byCategory = new Map<string, Skill[]>();
  for (const s of [...skills].sort((a, b) => a.name.localeCompare(b.name))) {
    const list = byCategory.get(s.category) ?? [];
    list.push(s);
    byCategory.set(s.category, list);
  }
  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: "var(--s3) var(--s4)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--s3)", marginBottom: "var(--s2)" }}>
        <Sparkles size={16} style={{ color: "var(--accent)" }} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>Skills</span>
        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-3)" }}>{enabledCount} of {skills.length} on</span>
      </div>
      <p style={{ fontSize: 12.5, color: "var(--text-3)", lineHeight: 1.6, margin: "0 0 var(--s3)" }}>
        Capabilities the app has learned. Drop a <code>.md</code> skill from Claude, Codex or
        anywhere to add more.
      </p>

      {/* the drop zone — the headline interaction, so it's a real target, not hidden */}
      <div
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setDragging(false); void addFiles(Array.from(e.dataTransfer.files)); }}
        onClick={() => fileRef.current?.click()}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: "var(--s2)",
          border: `1.5px dashed ${dragging ? "var(--accent)" : "var(--line)"}`,
          background: dragging ? "var(--acc-soft)" : "transparent",
          borderRadius: "var(--r-card)", padding: "var(--s4)", cursor: "pointer",
          color: dragging ? "var(--accent)" : "var(--text-3)", fontSize: 12.5, fontWeight: 500,
          transition: "background var(--t-fast), border-color var(--t-fast)",
        }}>
        <Upload size={14} /> Drop a .md skill, or click to choose
      </div>
      <input ref={fileRef} type="file" accept=".md,text/markdown" multiple hidden
        onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); if (fileRef.current) fileRef.current.value = ""; }} />

      {status && <p style={{ fontSize: 11.5, color: "var(--text-3)", margin: "var(--s3) 0 0" }} role="status" aria-live="polite">{status}</p>}

      {/* the library, grouped */}
      <div style={{ marginTop: "var(--s4)", display: "flex", flexDirection: "column", gap: "var(--s5)" }}>
        {[...byCategory.entries()].map(([cat, list]) => (
          <div key={cat}>
            <div style={{ fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", color: "var(--text-3)", marginBottom: "var(--s2)" }}>{cat}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--s1)" }}>
              {list.map((s) => (
                <SkillRow key={s.name} skill={s} open={open.has(s.name)}
                  onToggleOpen={() => toggleOpen(s.name)}
                  onToggleEnabled={() => setEnabled(s.name, !s.enabled)}
                  onRemove={s.origin === "dropped" ? () => { remove(s.name); setStatus(`Removed ${s.name}`); } : undefined} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SkillRow({ skill, open, onToggleOpen, onToggleEnabled, onRemove }: {
  skill: Skill; open: boolean; onToggleOpen: () => void; onToggleEnabled: () => void; onRemove?: () => void;
}) {
  const on = skill.enabled;
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: "var(--r-ctl)", background: "var(--surf, #fff)", opacity: on ? 1 : 0.6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--s2)", padding: "var(--s3)" }}>
        <button onClick={onToggleOpen} aria-label={open ? "Collapse" : "Expand"} title={open ? "Hide instructions" : "Show instructions"}
          className="row-icon-btn" style={{ flex: "none", width: 20, height: 20, border: 0, background: "transparent", cursor: "pointer", color: "var(--text-3)", display: "grid", placeItems: "center", padding: 0 }}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{skill.name}</div>
          <div style={{ fontSize: 11, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{skill.description}</div>
        </div>
        {/* trigger chip */}
        <span title={`Trigger: ${skill.trigger}`} style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10, color: "var(--text-3)", background: "var(--canvas)", borderRadius: "var(--r-ctl)", padding: "2px 6px" }}>
          {skill.trigger === "on-import" ? <FileText size={10} /> : <Zap size={10} />}{skill.trigger}
        </span>
        {/* enable toggle */}
        <button role="switch" aria-checked={on} aria-label={`${on ? "Disable" : "Enable"} ${skill.name}`}
          onClick={onToggleEnabled} title={on ? "Disable" : "Enable"}
          style={{ flex: "none", width: 34, height: 20, borderRadius: 999, border: 0, cursor: "pointer", position: "relative", background: on ? "var(--accent)" : "var(--line)", transition: "background var(--t-fast)" }}>
          <span style={{ position: "absolute", top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: "50%", background: "#fff", transition: "left var(--t-fast)" }} />
        </button>
      </div>
      {open && (
        <div style={{ borderTop: "1px solid var(--line)", padding: "var(--s3)" }}>
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.6, color: "var(--t1)", fontFamily: "var(--font-mono, ui-monospace, monospace)" }}>{skill.body}</pre>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--s3)", marginTop: "var(--s3)", fontSize: 10.5, color: "var(--text-3)" }}>
            <span>v{skill.version}</span>
            <span>·</span>
            <span>{skill.origin === "builtin" ? "Built-in" : "Added by you"}</span>
            <span>·</span>
            <span>{skill.inputs.join(", ")}</span>
            {onRemove && (
              <button onClick={onRemove} title="Remove this skill"
                style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, border: 0, background: "transparent", color: "var(--danger, #d0453b)", cursor: "pointer", fontSize: 11 }}>
                <Trash2 size={12} /> Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

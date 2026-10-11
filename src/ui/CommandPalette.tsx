import { useEffect, useMemo, useRef, useState } from "react";

import { filterCommands, type Command } from "./commands";

/**
 * CommandPalette — ⌘K / Ctrl-K to run any action by name (VS Code / Linear / Figma).
 *
 * It's the discoverability lever: every action the app can do, searchable in one
 * place with its keyboard shortcut shown, so nothing is buried behind an icon a
 * new user can't read. The command LIST is built in App.tsx from the real
 * handlers (one source of truth); this component is just the surface: open/close,
 * fuzzy filter, arrow-key navigation, Enter to run.
 *
 * Pure matching logic lives in commands.ts so it's unit-tested without a DOM.
 */
export function CommandPalette({ open, onClose, commands }: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => filterCommands(commands, query), [commands, query]);

  // Reset query + selection each time it opens; focus the field.
  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      // focus after the element mounts
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Clamp the active index when results shrink.
  useEffect(() => { setActive((a) => Math.min(a, Math.max(0, results.length - 1))); }, [results.length]);

  // Keep the active row scrolled into view.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const run = (cmd: Command | undefined) => {
    if (!cmd || cmd.disabled) return;
    onClose();
    // defer so the palette unmounts before the action runs (avoids focus fights)
    queueMicrotask(() => cmd.run());
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); run(results[active]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  return (
    <div className="cmdk-scrim" role="presentation" onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(20,20,22,.28)", backdropFilter: "blur(2px)", display: "grid", placeItems: "start center", paddingTop: "12vh" }}>
      <div role="dialog" aria-label="Command palette" aria-modal="true" className="cmdk" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}
        style={{ width: "min(560px, 92vw)", background: "var(--panel, #fbfbfa)", border: "1px solid var(--line, var(--border))", borderRadius: 14, boxShadow: "0 24px 64px -16px rgba(0,0,0,.4)", overflow: "hidden" }}>
        <input ref={inputRef} value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          placeholder="Type a command…" aria-label="Search commands"
          role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={`cmdk-opt-${active}`}
          style={{ width: "100%", boxSizing: "border-box", border: 0, borderBottom: "1px solid var(--line, var(--border))", background: "transparent", padding: "15px 18px", fontSize: 15, color: "var(--t1, #1d1d1b)", outline: "none" }} />
        <div ref={listRef} id="cmdk-list" role="listbox" style={{ maxHeight: "48vh", overflowY: "auto", padding: 6 }}>
          {results.length === 0 ? (
            <div style={{ padding: "16px 14px", fontSize: 13, color: "var(--text-3, #8e8d88)" }}>No commands match “{query}”.</div>
          ) : (
            results.map((cmd, i) => (
              <button key={cmd.id} id={`cmdk-opt-${i}`} data-idx={i} role="option" aria-selected={i === active}
                disabled={cmd.disabled} onMouseEnter={() => setActive(i)} onClick={() => run(cmd)}
                style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", border: 0, textAlign: "left", cursor: cmd.disabled ? "default" : "pointer",
                  padding: "9px 12px", borderRadius: 8, background: i === active && !cmd.disabled ? "var(--acc-soft, #eaf1ee)" : "transparent",
                  color: cmd.disabled ? "var(--text-3, #8e8d88)" : i === active ? "var(--accent, #3d6b5f)" : "var(--t1, #1d1d1b)", opacity: cmd.disabled ? 0.5 : 1 }}>
                {cmd.icon && <span style={{ display: "grid", placeItems: "center", flex: "none", color: i === active && !cmd.disabled ? "var(--accent, #3d6b5f)" : "var(--text-3, #8e8d88)" }}>{cmd.icon}</span>}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13.5, fontWeight: i === active ? 600 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cmd.title}</span>
                  {cmd.group && <span style={{ display: "block", fontSize: 11, color: "var(--text-3, #8e8d88)" }}>{cmd.group}</span>}
                </span>
                {cmd.shortcut && <kbd style={{ flex: "none", fontFamily: "var(--font-mono, monospace)", fontSize: 11, color: "var(--text-3, #8e8d88)", background: "var(--canvas, #efeeeb)", borderRadius: 5, padding: "2px 6px" }}>{cmd.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
        <div style={{ display: "flex", gap: 14, padding: "8px 14px", borderTop: "1px solid var(--line, var(--border))", fontSize: 11, color: "var(--text-3, #8e8d88)" }}>
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> run</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

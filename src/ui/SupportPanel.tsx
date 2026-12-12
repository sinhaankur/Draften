import { useState } from "react";
import { motion } from "motion/react";
import { LifeBuoy, ExternalLink } from "lucide-react";

import { overlay, scrim } from "./motion";
import { TICKET_KINDS, collectDiagnostics, ticketUrl, type TicketKind, type Diagnostics } from "../support/ticket";

/**
 * SupportPanel — file a feature request, bug, or problem as a GitHub Issue.
 *
 * No backend: we open a pre-filled GitHub new-issue form with the user's report
 * plus a diagnostics block (version/OS/mode/board). People can request features,
 * report bugs, and flag problems; it lands in the repo's issues (and any linked
 * GitHub Project board). The app stays server-free and Git-native.
 */
export function SupportPanel({ onClose, diag }: { onClose: () => void; diag: Partial<Diagnostics> }) {
  const [kind, setKind] = useState<TicketKind>("feature");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const d = collectDiagnostics(diag);
  const ready = summary.trim().length >= 3;

  const submit = () => {
    if (!ready) return;
    const url = ticketUrl(kind, summary, description, d);
    try { window.open(url, "_blank", "noopener,noreferrer"); } catch { location.href = url; }
    onClose();
  };

  const field: React.CSSProperties = {
    width: "100%", border: "1px solid var(--df-hairline)", borderRadius: "var(--df-radius-md)",
    padding: "8px 10px", fontSize: "var(--df-text-13)", fontFamily: "inherit",
    background: "var(--df-surface-raised)", color: "var(--df-text-primary)", outline: "none",
  };

  return (
    <motion.div className="ai-overlay" onClick={onClose} {...scrim}>
      <motion.div className="ai-dialog" onClick={(e) => e.stopPropagation()} {...overlay} style={{ maxWidth: 480 }}>
        <div className="ai-title" style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <LifeBuoy size={16} /> Get help & send feedback
        </div>
        <p className="muted small" style={{ lineHeight: 1.6 }}>
          Request a feature, report a bug, or flag a problem. This opens a GitHub issue with
          your note and a short diagnostics block — one click there submits it.
        </p>

        {/* kind picker */}
        <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
          {TICKET_KINDS.map((k) => (
            <button key={k.kind} onClick={() => setKind(k.kind)}
              aria-pressed={kind === k.kind}
              style={{
                flex: 1, textAlign: "left", cursor: "pointer", padding: "9px 10px",
                borderRadius: "var(--df-radius-md)",
                border: `1px solid ${kind === k.kind ? "var(--df-accent)" : "var(--df-hairline)"}`,
                background: kind === k.kind ? "var(--df-accent-soft)" : "transparent",
                color: kind === k.kind ? "var(--df-accent-text)" : "var(--df-text-secondary)",
              }}>
              <div style={{ fontSize: "var(--df-text-13)", fontWeight: 600 }}>{k.emoji} {k.label}</div>
              <div style={{ fontSize: "var(--df-text-11)", color: "var(--df-text-tertiary)", marginTop: 2 }}>{k.hint}</div>
            </button>
          ))}
        </div>

        {/* summary */}
        <label style={{ display: "block", marginTop: 14 }}>
          <span style={{ fontSize: "var(--df-text-11)", fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", color: "var(--df-text-tertiary)" }}>Summary</span>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} autoFocus
            placeholder={kind === "feature" ? "Add snapping to the baseline grid" : kind === "bug" ? "Undo loses the last stroke" : "I can't connect my repo"}
            style={{ ...field, marginTop: 6 }} />
        </label>

        {/* description */}
        <label style={{ display: "block", marginTop: 12 }}>
          <span style={{ fontSize: "var(--df-text-11)", fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", color: "var(--df-text-tertiary)" }}>Details <span style={{ fontWeight: 400, textTransform: "none" }}>(optional)</span></span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4}
            placeholder={"What happened, what you expected, and the steps to reproduce it."}
            style={{ ...field, marginTop: 6, resize: "vertical" }} />
        </label>

        <div style={{ fontSize: "var(--df-text-11)", color: "var(--df-text-tertiary)", marginTop: 10 }}>
          Attached: Draften {d.appVersion} · {d.os}/{d.shell}{d.mode ? ` · ${d.mode}` : ""}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button onClick={onClose}
            style={{ padding: "8px 14px", borderRadius: "var(--df-radius-md)", border: "1px solid var(--df-hairline)", background: "transparent", color: "var(--df-text-secondary)", cursor: "pointer", fontSize: "var(--df-text-13)", fontWeight: 500 }}>
            Cancel
          </button>
          <button onClick={submit} disabled={!ready}
            style={{
              display: "flex", alignItems: "center", gap: 6, padding: "8px 14px",
              borderRadius: "var(--df-radius-md)", border: "none",
              background: ready ? "var(--df-accent)" : "var(--df-surface-raised)",
              color: ready ? "var(--df-on-accent)" : "var(--df-text-disabled)",
              cursor: ready ? "pointer" : "default", fontSize: "var(--df-text-13)", fontWeight: 600,
            }}>
            Open on GitHub <ExternalLink size={13} />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

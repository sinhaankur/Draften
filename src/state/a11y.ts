/**
 * a11y store — toggles for the accessibility audit overlays.
 *
 * Small shared store (same pattern as annotations-store) so the canvas overlay
 * and the Review panel's toggle stay in sync. Persisted so the audit preference
 * sticks between sessions. Off by default — it's an opt-in audit, not noise.
 */
import { create } from "zustand";

const KEY = "draften-a11y";

interface A11yState {
  /** draw live WCAG contrast flags on failing text layers */
  contrastAudit: boolean;
  setContrastAudit: (on: boolean) => void;
  toggleContrastAudit: () => void;
}

function load(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
function persist(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage off */ }
}

export const useA11y = create<A11yState>((set) => ({
  contrastAudit: load(),
  setContrastAudit: (on) => { persist(on); set({ contrastAudit: on }); },
  toggleContrastAudit: () => set((s) => { persist(!s.contrastAudit); return { contrastAudit: !s.contrastAudit }; }),
}));

/**
 * commands — the command model + fuzzy matcher behind the ⌘K palette.
 *
 * A Command is a named action with an optional group, icon, shortcut and a
 * `disabled` flag (greyed out when it can't run yet, e.g. canvas not ready). The
 * list is assembled in App.tsx from the real handlers; this module only defines
 * the shape and the search. Kept pure (no React/DOM) so the matcher is unit-tested.
 */

import type { ReactNode } from "react";

export interface Command {
  id: string;
  title: string;
  /** section label shown under the title (e.g. "View", "File", "Insert") */
  group?: string;
  icon?: ReactNode;
  /** display-only hint, e.g. "⌘S" */
  shortcut?: string;
  /** extra words that should match this command but aren't in the title */
  keywords?: string;
  disabled?: boolean;
  run: () => void;
}

/**
 * Subsequence fuzzy match: every character of `query` must appear in `haystack`
 * in order (not necessarily adjacent) — the VS Code / Sublime feel. Returns a
 * score (lower = better) favouring matches that are earlier and more contiguous,
 * or null when it doesn't match at all.
 */
export function fuzzyScore(query: string, haystack: string): number | null {
  if (!query) return 0;
  const q = query.toLowerCase();
  const h = haystack.toLowerCase();
  let qi = 0;
  let score = 0;
  let lastHit = -1;
  for (let hi = 0; hi < h.length && qi < q.length; hi++) {
    if (h[hi] === q[qi]) {
      // reward contiguous runs (gap of 1) and early matches
      score += lastHit === hi - 1 ? 0 : hi - lastHit;
      lastHit = hi;
      qi++;
    }
  }
  return qi === q.length ? score : null;
}

/**
 * Filter + rank commands against a query. Matches the title first, then the
 * group and keywords (so "dark" finds "Toggle appearance" via its keywords).
 * With no query, returns the list unchanged (its author-defined order). Disabled
 * commands still appear (greyed) so the action is discoverable even when it can't
 * run yet — but they sort after enabled ones.
 */
export function filterCommands(commands: Command[], query: string): Command[] {
  const q = query.trim();
  if (!q) return commands;
  const scored: Array<{ cmd: Command; score: number }> = [];
  for (const cmd of commands) {
    const hay = `${cmd.title} ${cmd.group ?? ""} ${cmd.keywords ?? ""}`;
    // best of: title alone (weighted better) or the full haystack
    const titleScore = fuzzyScore(q, cmd.title);
    const hayScore = fuzzyScore(q, hay);
    const best = titleScore != null ? titleScore : hayScore != null ? hayScore + 50 : null;
    if (best != null) scored.push({ cmd, score: best + (cmd.disabled ? 1000 : 0) });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.cmd);
}

/**
 * support/ticket — file a support ticket as a GitHub Issue, no backend.
 *
 * Draften is Git-native and runs no server, so "support" rides on GitHub Issues
 * (which also feed any GitHub Projects/kanban the repo uses). We build a
 * pre-filled new-issue URL: the user writes the report in-app, we attach the
 * app version + OS + a short diagnostics block, and open the GitHub issue form
 * with everything already typed in. One click there submits it.
 */

export type TicketKind = "feature" | "bug" | "problem";

export const TICKET_KINDS: { kind: TicketKind; label: string; hint: string; emoji: string }[] = [
  { kind: "feature", label: "Feature request", hint: "Something you want Draften to do", emoji: "✨" },
  { kind: "bug", label: "Bug", hint: "Something behaves wrong", emoji: "🐞" },
  { kind: "problem", label: "Problem", hint: "You're stuck or something's off", emoji: "❓" },
];

const REPO = "sinhaankur/Draften";

export interface Diagnostics {
  appVersion: string;
  os: string;         // macos | windows | linux | web
  shell: string;      // desktop | web
  board?: string;     // active board name
  mode?: string;      // spectrum mode
  userAgent: string;
}

/** Read what we can about the running environment for the diagnostics block. */
export function collectDiagnostics(partial: Partial<Diagnostics> = {}): Diagnostics {
  const root = typeof document !== "undefined" ? document.documentElement : null;
  return {
    appVersion: partial.appVersion ?? "dev",
    os: partial.os ?? root?.getAttribute("data-os") ?? "web",
    shell: partial.shell ?? root?.getAttribute("data-shell") ?? "web",
    board: partial.board,
    mode: partial.mode,
    userAgent: partial.userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "unknown"),
  };
}

/** The issue title GitHub will pre-fill. */
export function ticketTitle(kind: TicketKind, summary: string): string {
  const tag = kind === "feature" ? "Feature" : kind === "bug" ? "Bug" : "Problem";
  return `[${tag}] ${summary.trim()}`.slice(0, 120);
}

/** The issue body: the user's description + a collapsed diagnostics block. */
export function ticketBody(description: string, diag: Diagnostics): string {
  const diagLines = [
    `- Draften: ${diag.appVersion}`,
    `- OS / shell: ${diag.os} / ${diag.shell}`,
    diag.mode ? `- Mode: ${diag.mode}` : null,
    diag.board ? `- Board: ${diag.board}` : null,
    `- UA: ${diag.userAgent}`,
  ].filter(Boolean).join("\n");

  return [
    description.trim() || "_No description provided._",
    "",
    "<details><summary>Diagnostics</summary>",
    "",
    diagLines,
    "",
    "</details>",
  ].join("\n");
}

/** Build the GitHub "new issue" URL with everything pre-filled. */
export function ticketUrl(kind: TicketKind, summary: string, description: string, diag: Diagnostics): string {
  const labels = kind === "feature" ? "enhancement" : kind === "bug" ? "bug" : "question";
  const params = new URLSearchParams({
    title: ticketTitle(kind, summary),
    body: ticketBody(description, diag),
    labels,
  });
  return `https://github.com/${REPO}/issues/new?${params.toString()}`;
}

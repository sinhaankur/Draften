/**
 * find-replace — the matching + replacement logic behind the ⌘F FindBar.
 *
 * Ported from the @draften/ui reference (draften-ui/src/panels/FindBar.tsx): find
 * text across the canvas (and optionally layer names), with case-sensitive and
 * whole-word options, then replace one hit or all. Pure functions over the element
 * list so they're unit-tested; the FindBar component is just the surface.
 */

export interface FindEl {
  id: string;
  type: string;
  text?: string;
  isDeleted?: boolean;
  customData?: { name?: string } | null;
}

export interface FindOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  /** also search (and replace in) layer names, not just text content */
  names: boolean;
}

export const DEFAULT_FIND_OPTIONS: FindOptions = { caseSensitive: false, wholeWord: false, names: false };

/** Escape a user string so it's matched literally, not as a regex pattern. */
export function escapeRegExp(t: string): string {
  return t.replace(/[-[\]{}()*+?.,\\^$|#]/g, "\\$&");
}

/** Build the search RegExp for a query + options, or null for an empty query. */
export function buildFindRegExp(query: string, opts: FindOptions): RegExp | null {
  if (!query) return null;
  const b = opts.wholeWord ? "\\b" : "";
  return new RegExp(b + escapeRegExp(query) + b, "g" + (opts.caseSensitive ? "" : "i"));
}

/** The name a layer searches under (customData.name, else its text). */
function nameOf(e: FindEl): string {
  return e.customData?.name || e.text || "";
}

/** Does this element match the query (in its text, or its name when enabled)? */
function matches(e: FindEl, re: RegExp, opts: FindOptions): boolean {
  const test = (s?: string) => { if (!s) return false; re.lastIndex = 0; return re.test(s); };
  return test(e.text) || (opts.names && test(nameOf(e)));
}

/**
 * All elements matching the query, in scene order (deleted ones skipped). The
 * FindBar cycles through these for next/prev and counts them.
 */
export function findMatches(elements: FindEl[], query: string, opts: FindOptions): FindEl[] {
  const re = buildFindRegExp(query, opts);
  if (!re) return [];
  return elements.filter((e) => !e.isDeleted && matches(e, re, opts));
}

/** A replacement patch for one element (new text and/or new name). */
export interface ReplacePatch { text?: string; name?: string }

/** Build the replace patch for one element against the query + replacement. */
export function replacePatchFor(e: FindEl, query: string, replacement: string, opts: FindOptions): ReplacePatch {
  const re = buildFindRegExp(query, opts);
  const p: ReplacePatch = {};
  if (!re) return p;
  if (e.text) { re.lastIndex = 0; p.text = e.text.replace(re, replacement); }
  if (opts.names) { re.lastIndex = 0; p.name = nameOf(e).replace(re, replacement); }
  return p;
}

/** Patches for every match (replace-all). Keyed by element id. */
export function replaceAllPatches(elements: FindEl[], query: string, replacement: string, opts: FindOptions): Record<string, ReplacePatch> {
  const out: Record<string, ReplacePatch> = {};
  for (const e of findMatches(elements, query, opts)) out[e.id] = replacePatchFor(e, query, replacement, opts);
  return out;
}

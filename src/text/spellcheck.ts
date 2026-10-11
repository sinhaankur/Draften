/**
 * Text support — spell-check + light proofing for canvas text nodes.
 *
 * Tiering mirrors the AI stack: the browser's built-in spellchecker (free,
 * offline, per-locale) handles the common case with zero cost, and the on-device
 * LLM (Apple Intelligence / tiny WebLLM) can offer grammar/tone suggestions when
 * available. No cloud, no subscription for the baseline.
 */

/** Config applied to the text-edit overlay so the OS/browser spellchecks it. */
export interface TextEditConfig {
  spellCheck: boolean;
  autoCorrect: "on" | "off";
  autoCapitalize: "off" | "sentences" | "words";
  lang?: string;
}

export const defaultTextEditConfig: TextEditConfig = {
  spellCheck: true,
  // On by default — "it should just work" like every modern editor. Autocorrect +
  // sentence capitalization while typing; the native red squiggle catches the rest.
  autoCorrect: "on",
  autoCapitalize: "sentences",
  lang: typeof navigator !== "undefined" ? navigator.language : "en",
};

/** DOM attributes for a contentEditable / textarea text-edit overlay. */
export function textEditAttrs(cfg: TextEditConfig = defaultTextEditConfig): Record<string, string> {
  return {
    spellcheck: String(cfg.spellCheck),
    autocorrect: cfg.autoCorrect,
    autocapitalize: cfg.autoCapitalize,
    ...(cfg.lang ? { lang: cfg.lang } : {}),
  };
}

/** Apply the spellcheck/autocorrect attrs to one element (textarea/input/CE). */
export function applyTextEditAttrs(el: HTMLElement, cfg: TextEditConfig = defaultTextEditConfig): void {
  for (const [k, v] of Object.entries(textEditAttrs(cfg))) el.setAttribute(k, v);
}

/**
 * Turn on native spellcheck + autocorrect for EVERY text surface, by default.
 *
 * Draften's own inputs can carry the attrs in JSX, but the canvas text editor is
 * Excalidraw's — a `textarea.excalidraw-wysiwyg` it creates on the fly when you
 * edit text. So we watch the DOM: whenever that editor (or any bare textarea/
 * contentEditable without an explicit setting) appears, apply the attrs. Returns
 * a stop() to disconnect the observer. Safe to call once at app start; no-op when
 * there's no document (tests/SSR).
 */
export function enableSpellcheckEverywhere(cfg: TextEditConfig = defaultTextEditConfig): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};

  const apply = (root: ParentNode) => {
    const nodes = root.querySelectorAll<HTMLElement>(
      "textarea.excalidraw-wysiwyg, .excalidraw-textEditorContainer textarea, textarea:not([spellcheck]), [contenteditable]:not([spellcheck])",
    );
    nodes.forEach((el) => applyTextEditAttrs(el, cfg));
  };

  apply(document);
  const obs = new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((n) => {
        if (n instanceof HTMLElement) {
          if (n.matches?.("textarea, [contenteditable]")) applyTextEditAttrs(n, cfg);
          apply(n);
        }
      });
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return () => obs.disconnect();
}

/** A proofreading suggestion for a text run. */
export interface ProofSuggestion {
  /** character range in the source text */
  start: number;
  end: number;
  original: string;
  suggestion: string;
  kind: "spelling" | "grammar" | "style";
  note?: string;
}

/**
 * Ask the active on-device model to proofread a text run. Returns structured
 * suggestions the UI can show as underlines with accept/dismiss. Falls back to an
 * empty list when no model is available (the browser's own red-squiggle
 * spellcheck still works on the edit overlay, independent of this).
 */
export async function proofread(
  text: string,
  chat: (messages: { role: "system" | "user"; content: string }[]) => Promise<string>,
): Promise<ProofSuggestion[]> {
  if (!text.trim()) return [];
  const prompt =
    `Proofread the text between <t></t>. Return ONLY a JSON array of ` +
    `{start,end,original,suggestion,kind} for spelling/grammar/style fixes, ` +
    `character offsets into the text, no prose.\n<t>${text}</t>`;
  try {
    const out = await chat([
      { role: "system", content: "You are a concise proofreader. Output JSON only." },
      { role: "user", content: prompt },
    ]);
    const json = out.slice(out.indexOf("["), out.lastIndexOf("]") + 1);
    const parsed = JSON.parse(json) as ProofSuggestion[];
    return parsed.filter(
      (s) => typeof s.start === "number" && typeof s.suggestion === "string",
    );
  } catch {
    return []; // model unavailable or bad output → rely on native spellcheck
  }
}

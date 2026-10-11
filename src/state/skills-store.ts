/**
 * Skills store — the registry of capability skills the app has loaded.
 *
 * Built-in defaults load on startup from `src/skills/*.md`; users add more by
 * dropping `.md` files on the window (from Claude, Codex, anywhere). "By default,
 * add more and more": the default set is just the files in that folder, and the
 * app gets more capable as the library grows — no release needed.
 *
 * Dropped skills persist to localStorage so they survive a reload; built-ins are
 * always re-derived from the bundled files (so a code update ships new defaults).
 */

import { create } from "zustand";

import { parseSkill, type Skill } from "../model/skill";

// Vite bundles every default skill file as a raw string at build time. Adding a
// new default is literally dropping a .md into src/skills/ — it's picked up here.
const builtinFiles = import.meta.glob("../skills/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const DROPPED_KEY = "draften-skills-dropped-v1";

interface SkillsState {
  skills: Skill[];
  /** add a user-dropped skill from raw markdown; returns its name or throws */
  addDropped: (md: string) => string;
  /** remove a dropped skill (built-ins can't be removed, only disabled) */
  remove: (name: string) => void;
  setEnabled: (name: string, enabled: boolean) => void;
  /** skills that should surface for a given trigger (enabled only) */
  forTrigger: (t: Skill["trigger"]) => Skill[];
}

/** Parse all bundled default skills (bad ones are skipped, never crash startup). */
function loadBuiltins(): Skill[] {
  const out: Skill[] = [];
  for (const raw of Object.values(builtinFiles)) {
    try { out.push(parseSkill(raw, "builtin")); } catch { /* skip a malformed default */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Restore user-dropped skills from localStorage (tolerant of corruption). */
function loadDropped(): Skill[] {
  try {
    const raw = localStorage.getItem(DROPPED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as Skill[]).filter((s) => s && s.name && s.body) : [];
  } catch { return []; }
}

function persistDropped(skills: Skill[]): void {
  try {
    const dropped = skills.filter((s) => s.origin === "dropped");
    localStorage.setItem(DROPPED_KEY, JSON.stringify(dropped));
  } catch { /* storage full/disabled — defaults still work */ }
}

/** Built-ins first, then dropped; a dropped skill with a built-in's name overrides it. */
function merge(builtins: Skill[], dropped: Skill[]): Skill[] {
  const byName = new Map<string, Skill>();
  for (const s of builtins) byName.set(s.name, s);
  for (const s of dropped) byName.set(s.name, s);
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const useSkills = create<SkillsState>((set, get) => ({
  skills: merge(loadBuiltins(), loadDropped()),

  addDropped: (md) => {
    const skill = parseSkill(md, "dropped"); // throws on invalid → caller toasts
    set((s) => {
      const next = s.skills.filter((x) => x.name !== skill.name).concat(skill)
        .sort((a, b) => a.name.localeCompare(b.name));
      persistDropped(next);
      return { skills: next };
    });
    return skill.name;
  },

  remove: (name) => set((s) => {
    const next = s.skills.filter((x) => !(x.name === name && x.origin === "dropped"));
    persistDropped(next);
    return { skills: next };
  }),

  setEnabled: (name, enabled) => set((s) => {
    const next = s.skills.map((x) => (x.name === name ? { ...x, enabled } : x));
    persistDropped(next);
    return { skills: next };
  }),

  forTrigger: (t) => get().skills.filter((s) => s.enabled && s.trigger === t),
}));

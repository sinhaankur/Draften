/**
 * Skill model — a capability the app can gain from a Markdown file.
 *
 * A skill is a `.md` file with YAML-ish frontmatter (name, description, category,
 * trigger…) and a body of instructions. Users drop them in from Claude, Codex or
 * anywhere; Draften ships a default library in `src/skills/` and grows as more are
 * added. This module is the type + a dependency-free parser so it's unit-tested.
 */

/** When a skill offers to run — surfaced in the Skills panel. */
export type SkillTrigger = "manual" | "on-import" | "on-command";

/** What a skill reads: the whole canvas, the selection, or an imported file. */
export type SkillInput = "canvas" | "selection" | "pdf" | "any";

export interface Skill {
  /** stable id slug (from frontmatter `name`) */
  name: string;
  /** one-line summary shown in the panel + used for relevance */
  description: string;
  /** grouping chip: convert · analyze · refine · handoff · diagram · accessibility · other */
  category: string;
  trigger: SkillTrigger;
  /** declared inputs (free-form list; first is primary) */
  inputs: SkillInput[];
  version: string;
  /** the instruction body (Markdown after the frontmatter) */
  body: string;
  /** where it came from: a built-in default, or a user-dropped file */
  origin: "builtin" | "dropped";
  /** user toggle — a disabled skill stays listed but doesn't run/surface */
  enabled: boolean;
}

/** Parse errors are thrown with a readable message (the UI toasts them). */
export class SkillParseError extends Error {}

const TRIGGERS: SkillTrigger[] = ["manual", "on-import", "on-command"];
const INPUTS: SkillInput[] = ["canvas", "selection", "pdf", "any"];

/**
 * Parse a `.md` skill file into a Skill. Tolerant of missing optional fields
 * (sensible defaults) but requires `name` + `description`. Never throws on a
 * malformed body — only on a missing/empty required field or absent frontmatter.
 */
export function parseSkill(md: string, origin: Skill["origin"] = "dropped"): Skill {
  if (!md || !md.trim()) throw new SkillParseError("Empty skill file.");
  const fm = extractFrontmatter(md);
  if (!fm) throw new SkillParseError("Skill is missing its --- frontmatter --- block.");

  const name = slug(fm.fields.name ?? "");
  if (!name) throw new SkillParseError("Skill frontmatter needs a `name`.");
  const description = (fm.fields.description ?? "").trim();
  if (!description) throw new SkillParseError("Skill frontmatter needs a `description`.");

  const trigger = TRIGGERS.includes(fm.fields.trigger as SkillTrigger)
    ? (fm.fields.trigger as SkillTrigger) : "manual";
  const inputs = parseInputs(fm.fields.inputs);

  return {
    name,
    description,
    category: (fm.fields.category ?? "other").trim().toLowerCase(),
    trigger,
    inputs,
    version: (fm.fields.version ?? "1.0.0").trim(),
    body: fm.body.trim(),
    origin,
    enabled: true,
  };
}

/** Split a `---\n…\n---\n…` document into { fields, body }, or null if no block. */
function extractFrontmatter(md: string): { fields: Record<string, string>; body: string } | null {
  // normalize newlines; the block must start at the very top (after optional BOM)
  const text = md.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const fields: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim());
    if (kv) fields[kv[1].toLowerCase()] = kv[2].trim();
  }
  return { fields, body: m[2] ?? "" };
}

/** `inputs: pdf` or `inputs: canvas, selection` → a validated list (default ["any"]). */
function parseInputs(raw: string | undefined): SkillInput[] {
  if (!raw) return ["any"];
  const list = raw.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
    .filter((s): s is SkillInput => (INPUTS as string[]).includes(s));
  return list.length ? list : ["any"];
}

/** A safe id slug — letters, digits, hyphens; lowercased. */
function slug(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

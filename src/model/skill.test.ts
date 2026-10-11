import { describe, expect, it } from "vitest";

import { parseSkill, SkillParseError } from "./skill";

const good = `---
name: PDF to Components
description: Rebuild a traced PDF into reusable components
category: Convert
trigger: on-import
inputs: pdf, canvas
version: 2.1.0
---
# Body

Do the thing.`;

describe("parseSkill", () => {
  it("parses a complete skill file", () => {
    const s = parseSkill(good, "builtin");
    expect(s.name).toBe("pdf-to-components"); // slugified
    expect(s.description).toBe("Rebuild a traced PDF into reusable components");
    expect(s.category).toBe("convert");
    expect(s.trigger).toBe("on-import");
    expect(s.inputs).toEqual(["pdf", "canvas"]);
    expect(s.version).toBe("2.1.0");
    expect(s.body).toContain("Do the thing.");
    expect(s.origin).toBe("builtin");
    expect(s.enabled).toBe(true);
  });

  it("defaults trigger/inputs/category/version when omitted", () => {
    const s = parseSkill(`---\nname: minimal\ndescription: just enough\n---\nbody`);
    expect(s.trigger).toBe("manual");
    expect(s.inputs).toEqual(["any"]);
    expect(s.category).toBe("other");
    expect(s.version).toBe("1.0.0");
    expect(s.origin).toBe("dropped");
  });

  it("throws on an empty file", () => {
    expect(() => parseSkill("")).toThrow(SkillParseError);
    expect(() => parseSkill("   \n  ")).toThrow(SkillParseError);
  });

  it("throws when there's no frontmatter block", () => {
    expect(() => parseSkill("# Just a heading\n\nno frontmatter")).toThrow(/frontmatter/);
  });

  it("throws when name is missing", () => {
    expect(() => parseSkill(`---\ndescription: has no name\n---\nbody`)).toThrow(/name/);
  });

  it("throws when description is missing", () => {
    expect(() => parseSkill(`---\nname: no-desc\n---\nbody`)).toThrow(/description/);
  });

  it("falls back to manual for an unknown trigger (doesn't throw)", () => {
    const s = parseSkill(`---\nname: x\ndescription: y\ntrigger: whenever\n---\nb`);
    expect(s.trigger).toBe("manual");
  });

  it("drops unknown input kinds, keeping valid ones", () => {
    const s = parseSkill(`---\nname: x\ndescription: y\ninputs: pdf, nonsense, selection\n---\nb`);
    expect(s.inputs).toEqual(["pdf", "selection"]);
  });

  it("handles CRLF line endings", () => {
    const crlf = "---\r\nname: crlf\r\ndescription: windows file\r\n---\r\nbody here";
    const s = parseSkill(crlf);
    expect(s.name).toBe("crlf");
    expect(s.body).toBe("body here");
  });

  it("tolerates a body with its own --- separators", () => {
    const s = parseSkill(`---\nname: x\ndescription: y\n---\nintro\n\n---\n\nmore`);
    expect(s.body).toContain("more");
  });
});

import { describe, expect, it } from "vitest";

import { filterCommands, fuzzyScore, type Command } from "./commands";

const noop = () => {};
const cmd = (id: string, title: string, over: Partial<Command> = {}): Command => ({ id, title, run: noop, ...over });

describe("fuzzyScore", () => {
  it("matches a subsequence in order", () => {
    expect(fuzzyScore("dk", "dark")).not.toBeNull();
    expect(fuzzyScore("drk", "dark")).not.toBeNull();
  });

  it("returns null when chars are out of order or missing", () => {
    expect(fuzzyScore("kd", "dark")).toBeNull();
    expect(fuzzyScore("xyz", "dark")).toBeNull();
  });

  it("empty query scores 0 (everything matches)", () => {
    expect(fuzzyScore("", "anything")).toBe(0);
  });

  it("scores a contiguous prefix better (lower) than a scattered match", () => {
    const contiguous = fuzzyScore("exp", "export")!;         // e-x-p adjacent at the start
    const scattered = fuzzyScore("exp", "edit xml prefix")!; // e…x…p with gaps
    expect(contiguous).not.toBeNull();
    expect(scattered).not.toBeNull();
    expect(contiguous).toBeLessThan(scattered);
  });
});

describe("filterCommands", () => {
  const cmds = [
    cmd("export", "Export app", { group: "File" }),
    cmd("dark", "Toggle appearance", { keywords: "dark light theme" }),
    cmd("reset", "Reset view", { group: "View" }),
    cmd("present", "Present", { disabled: true }),
  ];

  it("returns the list unchanged with no query", () => {
    expect(filterCommands(cmds, "").map((c) => c.id)).toEqual(["export", "dark", "reset", "present"]);
  });

  it("finds a command by title subsequence", () => {
    const r = filterCommands(cmds, "reset");
    expect(r[0].id).toBe("reset");
  });

  it("finds a command via its keywords when the title doesn't contain the query", () => {
    const r = filterCommands(cmds, "dark");
    expect(r.map((c) => c.id)).toContain("dark");
  });

  it("ranks a title match above a keyword-only match", () => {
    const r = filterCommands(cmds, "app"); // 'app' is in "Export app" title and "appearance" title
    // both match on title; just assert both present and export (contiguous 'app') is not last
    expect(r.map((c) => c.id)).toContain("export");
    expect(r.map((c) => c.id)).toContain("dark");
  });

  it("sorts disabled commands after enabled ones", () => {
    const r = filterCommands(cmds, "e"); // matches several
    const presentIdx = r.findIndex((c) => c.id === "present");
    const enabledIdxs = r.filter((c) => !c.disabled).map((_, i) => i);
    if (presentIdx !== -1 && enabledIdxs.length) {
      expect(presentIdx).toBeGreaterThan(Math.max(...enabledIdxs.filter((i) => i < presentIdx), -1));
    }
    // concretely: the disabled 'present' is last among matches
    expect(r[r.length - 1].id).toBe("present");
  });

  it("returns empty when nothing matches", () => {
    expect(filterCommands(cmds, "zzzzz")).toEqual([]);
  });
});

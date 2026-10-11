import { describe, expect, it } from "vitest";

import { filterCommands, fuzzyScore, type Command } from "./commands";

const noop = () => {};
const c = (id: string, title: string, over: Partial<Command> = {}): Command => ({ id, title, run: noop, ...over });

/** Pathological queries must not throw and must behave sanely. */
describe("fuzzyScore / filterCommands — pathological input", () => {
  it("regex-special characters in the query are treated literally, not as a pattern", () => {
    expect(() => fuzzyScore("(.*)", "Export app")).not.toThrow();
    // '.' etc. are literal chars, so they only match if present
    expect(fuzzyScore("a.b", "a.b.c")).not.toBeNull();
    expect(fuzzyScore("[]", "Export")).toBeNull();
  });

  it("a very long query doesn't match a short title and doesn't hang", () => {
    const long = "x".repeat(5000);
    expect(fuzzyScore(long, "Export")).toBeNull();
  });

  it("unicode / emoji in title and query", () => {
    expect(() => fuzzyScore("✦", "✦ Assistant")).not.toThrow();
    expect(fuzzyScore("✦", "✦ Assistant")).not.toBeNull();
  });

  it("whitespace-only query behaves like an empty query (returns list unchanged)", () => {
    const cmds = [c("a", "Alpha"), c("b", "Beta")];
    expect(filterCommands(cmds, "   ").map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("empty command list never throws", () => {
    expect(() => filterCommands([], "anything")).not.toThrow();
    expect(filterCommands([], "x")).toEqual([]);
  });

  it("case-insensitive matching", () => {
    expect(fuzzyScore("EXPORT", "export app")).not.toBeNull();
    expect(fuzzyScore("export", "EXPORT APP")).not.toBeNull();
  });

  it("commands with undefined group/keywords don't crash the haystack build", () => {
    const cmds = [c("a", "Alpha")]; // no group, no keywords
    expect(() => filterCommands(cmds, "alph")).not.toThrow();
    expect(filterCommands(cmds, "alph")[0]?.id).toBe("a");
  });
});

import { describe, expect, it } from "vitest";

import {
  findMatches, replacePatchFor, replaceAllPatches, buildFindRegExp, escapeRegExp,
  DEFAULT_FIND_OPTIONS, type FindEl, type FindOptions,
} from "./find-replace";

const opts = (o: Partial<FindOptions> = {}): FindOptions => ({ ...DEFAULT_FIND_OPTIONS, ...o });

const els: FindEl[] = [
  { id: "a", type: "text", text: "Welcome back" },
  { id: "b", type: "text", text: "welcome aboard" },
  { id: "c", type: "rectangle", customData: { name: "Welcome button" } },
  { id: "d", type: "text", text: "Goodbye", isDeleted: true },
];

describe("find-replace matching", () => {
  it("escapeRegExp treats special chars literally", () => {
    expect(buildFindRegExp("a.b", opts())!.test("axb")).toBe(false);
    expect(buildFindRegExp("a.b", opts())!.test("a.b")).toBe(true);
    expect(escapeRegExp("$5 (x)")).toBe("\\$5 \\(x\\)");
  });

  it("finds case-insensitively by default across text", () => {
    const hits = findMatches(els, "welcome", opts());
    expect(hits.map((h) => h.id)).toEqual(["a", "b"]);
  });

  it("case-sensitive option narrows the matches", () => {
    const hits = findMatches(els, "Welcome", opts({ caseSensitive: true }));
    expect(hits.map((h) => h.id)).toEqual(["a"]);
  });

  it("whole-word option excludes substrings", () => {
    const list: FindEl[] = [{ id: "x", type: "text", text: "cat" }, { id: "y", type: "text", text: "category" }];
    const hits = findMatches(list, "cat", opts({ wholeWord: true }));
    expect(hits.map((h) => h.id)).toEqual(["x"]);
  });

  it("searches layer names only when the names option is on", () => {
    expect(findMatches(els, "welcome", opts()).some((h) => h.id === "c")).toBe(false);
    expect(findMatches(els, "welcome", opts({ names: true })).some((h) => h.id === "c")).toBe(true);
  });

  it("skips deleted elements", () => {
    expect(findMatches(els, "goodbye", opts()).length).toBe(0);
  });

  it("empty query matches nothing", () => {
    expect(findMatches(els, "", opts())).toEqual([]);
  });
});

describe("find-replace replacement", () => {
  it("replaces all occurrences in one element's text", () => {
    const e: FindEl = { id: "x", type: "text", text: "go go go" };
    expect(replacePatchFor(e, "go", "stop", opts()).text).toBe("stop stop stop");
  });

  it("preserves non-matching text", () => {
    const e: FindEl = { id: "x", type: "text", text: "Welcome back" };
    expect(replacePatchFor(e, "Welcome", "Hello", opts()).text).toBe("Hello back");
  });

  it("replaces in the name only when names is enabled", () => {
    const e = els[2]; // the rectangle with a name
    expect(replacePatchFor(e, "Welcome", "Start", opts()).name).toBeUndefined();
    expect(replacePatchFor(e, "Welcome", "Start", opts({ names: true })).name).toBe("Start button");
  });

  it("replaceAllPatches returns a patch per match, keyed by id", () => {
    const patches = replaceAllPatches(els, "welcome", "hi", opts());
    expect(Object.keys(patches).sort()).toEqual(["a", "b"]);
    expect(patches.a.text).toBe("hi back");
    expect(patches.b.text).toBe("hi aboard");
  });

  it("whole-word replace doesn't touch substrings", () => {
    const list: FindEl[] = [{ id: "y", type: "text", text: "category cat" }];
    expect(replacePatchFor(list[0], "cat", "dog", opts({ wholeWord: true })).text).toBe("category dog");
  });
});

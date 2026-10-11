import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadSaved } from "./persist";

const KEY = "draften-canvas-v1";

/**
 * loadSaved runs on EVERY app launch. A corrupt/partial localStorage blob (an
 * interrupted write, a schema from an old build, a tampered value) must return
 * null — never throw — or the whole app white-screens on open.
 */
describe("loadSaved — corrupt localStorage never crashes the launch", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
  });
  afterEach(() => { store.clear(); vi.unstubAllGlobals(); });

  it("returns null when nothing is saved", () => {
    expect(loadSaved()).toBeNull();
  });

  it("returns null on invalid JSON (interrupted write)", () => {
    store.set(KEY, "{not valid json");
    expect(loadSaved()).toBeNull();
  });

  it("returns null when `elements` is not an array (old/foreign schema)", () => {
    store.set(KEY, JSON.stringify({ elements: "oops", savedAt: 1 }));
    expect(loadSaved()).toBeNull();
  });

  it("returns null for a JSON primitive, not an object", () => {
    store.set(KEY, "42");
    expect(loadSaved()).toBeNull();
  });

  it("returns the data when the blob is well-formed", () => {
    store.set(KEY, JSON.stringify({ elements: [], appState: {}, files: {}, savedAt: 123 }));
    const got = loadSaved();
    expect(got).not.toBeNull();
    expect(Array.isArray(got!.elements)).toBe(true);
  });

  it("returns null when localStorage.getItem itself throws (private mode / disabled)", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("storage disabled"); } });
    expect(loadSaved()).toBeNull();
  });
});

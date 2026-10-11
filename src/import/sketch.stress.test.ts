import { describe, expect, it } from "vitest";

import { SketchImporter } from "./sketch";

/**
 * A .sketch file is an untrusted zip the user hands us. Garbage, truncated, or
 * non-zip bytes must fail with a readable thrown error (the import contract), not
 * an unhandled rejection or a hang — the UI catches the throw and toasts it.
 */
describe("SketchImporter — malformed files fail cleanly", () => {
  const imp = new SketchImporter();

  it("rejects when there are no bytes", async () => {
    await expect(imp.import({ filename: "x.sketch" } as never)).rejects.toThrow();
  });

  it("rejects random non-zip bytes with an error (not a hang)", async () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await expect(imp.import({ bytes: junk, filename: "x.sketch" })).rejects.toBeTruthy();
  });

  it("rejects a truncated zip header", async () => {
    // "PK\x03\x04" is the zip magic; give just the header and nothing else
    const truncated = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]);
    await expect(imp.import({ bytes: truncated, filename: "x.sketch" })).rejects.toBeTruthy();
  });

  it("an empty byte array rejects, doesn't resolve with a blank doc", async () => {
    await expect(imp.import({ bytes: new Uint8Array(0), filename: "x.sketch" })).rejects.toBeTruthy();
  });
});

import { describe, it, expect } from "vitest";
import { toCss, toFramer, toLottie, toLottieString } from "./export";
import { motionClip, livingImageClip } from "./presets";
import { isLottie, parseLottie } from "../canvas/lottie";
import type { Clip } from "./clip";

describe("toCss", () => {
  it("emits @keyframes + an animation rule with the clip's name", () => {
    const css = toCss(motionClip("float"));
    expect(css).toContain("@keyframes float");
    expect(css).toContain(".float {");
    expect(css).toContain("animation: float");
    expect(css).toContain("0% {");
    expect(css).toContain("100% {");
  });
  it("loops get `infinite`, one-shots get a fixed count + forwards", () => {
    expect(toCss(motionClip("pulse"))).toContain("infinite");
    const once = toCss(motionClip("attention"));
    expect(once).toMatch(/animation: attention [\d.]+s linear 1 forwards/);
  });
  it("animates opacity for a fade preset", () => {
    const css = toCss(motionClip("fadeInUp"));
    expect(css).toMatch(/opacity: 0(\.0+)?;/); // starts invisible
    expect(css).toContain("translate(");       // and rises
  });
  it("notes that shader uniforms are omitted (living image)", () => {
    const css = toCss(livingImageClip());
    expect(css).toContain("canvas-only");
    // scale (push-in) is a transform, so it still exports
    expect(css).toContain("scale(");
  });
});

describe("toFramer", () => {
  it("emits a motion.div with animate arrays, times, and duration", () => {
    const code = toFramer(motionClip("float"));
    expect(code).toContain("import { motion }");
    expect(code).toContain("<motion.div");
    expect(code).toContain("y: [");            // float animates y
    expect(code).toContain("times: [");
    expect(code).toContain("duration:");
  });
  it("loops include repeat: Infinity", () => {
    expect(toFramer(motionClip("spin"))).toContain("repeat: Infinity");
    expect(toFramer(motionClip("attention"))).not.toContain("repeat: Infinity");
  });
  it("rotate preset exports a rotate array", () => {
    expect(toFramer(motionClip("spin"))).toContain("rotate: [");
  });
  it("a shader-only clip reports nothing to export", () => {
    // a clip with only u:* channels
    const shaderOnly: Clip = { name: "x", durationMs: 1000, loop: true, tracks: [
      { channel: "u:fire", kind: "osc", shape: "sine", center: 0.5, amplitude: 0.2, cycles: 1 },
      { channel: "u:halo", kind: "osc", shape: "pulse", center: 0.5, amplitude: 0.5, cycles: 1 },
    ] };
    expect(toFramer(shaderOnly)).toContain("no transform channels");
  });
});

describe("toLottie", () => {
  it("produces a structurally valid Lottie (passes the import validator)", () => {
    const json = toLottie(motionClip("bounce"));
    expect(isLottie(json)).toBe(true);
    // and round-trips through parseLottie (string → validated object)
    const parsed = parseLottie(toLottieString(motionClip("bounce")));
    expect(parsed.layers!.length).toBe(1);
    expect(parsed.w).toBeGreaterThan(0);
    expect(parsed.op).toBeGreaterThan(0);
  });
  it("keyframes the transform (position/scale/rotation/opacity)", () => {
    const l = toLottie(motionClip("float")) as { layers: Array<{ ks: Record<string, { a: number; k: unknown[] }> }> };
    const ks = l.layers[0].ks;
    expect(ks.p.a).toBe(1);                 // position animated
    expect(Array.isArray(ks.p.k)).toBe(true);
    expect((ks.p.k as unknown[]).length).toBeGreaterThan(2);
    expect(ks.o.a).toBe(1);                 // opacity track present
    expect(ks.s.a).toBe(1);                 // scale track present
  });
  it("out point matches the clip duration at 60fps", () => {
    const l = toLottie(motionClip("pulse", 2000)) as { op: number; fr: number };
    expect(l.fr).toBe(60);
    expect(l.op).toBe(120); // 2s * 60fps
  });
});

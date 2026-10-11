import { describe, expect, it } from "vitest";

import { defaultTextEditConfig, textEditAttrs, applyTextEditAttrs } from "./spellcheck";

describe("text edit config — spellcheck on by default", () => {
  it("spellcheck and autocorrect are ON by default (it should just work)", () => {
    expect(defaultTextEditConfig.spellCheck).toBe(true);
    expect(defaultTextEditConfig.autoCorrect).toBe("on");
    expect(defaultTextEditConfig.autoCapitalize).toBe("sentences");
  });

  it("textEditAttrs emits the DOM attribute strings", () => {
    const a = textEditAttrs({ spellCheck: true, autoCorrect: "on", autoCapitalize: "sentences", lang: "en-GB" });
    expect(a.spellcheck).toBe("true");
    expect(a.autocorrect).toBe("on");
    expect(a.autocapitalize).toBe("sentences");
    expect(a.lang).toBe("en-GB");
  });

  it("omits lang when not provided", () => {
    const a = textEditAttrs({ spellCheck: false, autoCorrect: "off", autoCapitalize: "off" });
    expect(a.spellcheck).toBe("false");
    expect("lang" in a).toBe(false);
  });

  it("applyTextEditAttrs sets every attribute on an element", () => {
    const el = { attrs: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attrs[k] = v; } };
    applyTextEditAttrs(el as unknown as HTMLElement);
    expect(el.attrs.spellcheck).toBe("true");
    expect(el.attrs.autocorrect).toBe("on");
    expect(el.attrs.autocapitalize).toBe("sentences");
  });
});

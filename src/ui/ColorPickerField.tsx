/**
 * ColorPickerField — an accessible colour control built on Adobe's React Aria
 * (react-aria-components), styled to Draften's native/Sketch look.
 *
 * Why React Aria and not a raw <input type="color">: the browser picker is
 * unstyleable, inconsistent across OSes, has no alpha/hex entry, and no keyboard
 * story. React Aria gives us a headless, fully a11y colour area + hue slider +
 * alpha slider + hex field that we skin with our own tokens — so it reads as part
 * of Draften, not the OS. Plus a native-EyeDropper button to sample any on-screen
 * pixel. Reused by the Styles panel and the inspector's fill/stroke fields.
 */
import { useEffect, useRef, useState } from "react";
import { Pipette } from "lucide-react";
import {
  ColorArea,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  ColorThumb,
  Dialog,
  DialogTrigger,
  Input,
  Label,
  Popover,
  SliderTrack,
  parseColor,
} from "react-aria-components";

import { ContrastBadge } from "./ContrastBadge";

type Props = {
  /** current colour as #rrggbb(aa) (or any CSS colour React Aria can parse) */
  value: string;
  /** called with a #rrggbb (or #rrggbbaa when alpha < 1) string on change */
  onChange: (hex: string) => void;
  /** accessible label for the trigger (defaults to "Colour") */
  label?: string;
  /** size of the swatch trigger in px */
  size?: number;
  /** optional surface to grade contrast against in the live badge */
  contrastAgainst?: string;
  /** show the alpha/opacity slider (default true) */
  alpha?: boolean;
};

const FALLBACK = "#3d6b5f";

/** Parse safely — React Aria throws on malformed strings; fall back to teal. */
function safeParse(v: string) {
  try {
    return parseColor(/^#[0-9a-f]{3,8}$/i.test(v) ? v : FALLBACK);
  } catch {
    return parseColor(FALLBACK);
  }
}

/** Serialise a colour to #rrggbb, or #rrggbbaa when it has alpha < 1. */
function toHexString(c: ReturnType<typeof parseColor>): string {
  const a = c.getChannelValue("alpha");
  return (a < 1 ? c.toString("hexa") : c.toString("hex")).toLowerCase();
}

export function ColorPickerField({ value, onChange, label = "Colour", size = 22, contrastAgainst, alpha = true }: Props) {
  const [color, setColor] = useState(() => safeParse(value));
  const lastEmitted = useRef<string>(toHexString(color));

  // Resync to the external value when it changes from *outside* (e.g. the
  // inspector selection changes), but ignore the echo of our own onChange.
  useEffect(() => {
    const parsed = safeParse(value);
    const next = toHexString(parsed);
    if (next !== lastEmitted.current) {
      setColor(parsed);
      lastEmitted.current = next;
    }
  }, [value]);

  const emit = (c: ReturnType<typeof parseColor>) => {
    const hex = toHexString(c);
    lastEmitted.current = hex;
    setColor(c);
    onChange(hex);
  };

  const canPick = typeof window !== "undefined" && "EyeDropper" in window;
  const pick = async () => {
    try {
      const Ctor = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
      const res = await new Ctor().open();
      if (res?.sRGBHex) emit(safeParse(res.sRGBHex));
    } catch { /* user cancelled */ }
  };

  return (
    <ColorPicker value={color} onChange={emit}>
      <DialogTrigger>
        <button aria-label={label} className="dft-color-trigger" style={{ width: size, height: size }}>
          <ColorSwatch className="dft-color-swatch" style={{ width: size, height: size }} />
        </button>
        <Popover className="dft-color-popover" placement="bottom start">
          <Dialog className="dft-color-dialog" aria-label={`${label} picker`}>
            <ColorArea
              className="dft-color-area"
              colorSpace="hsb"
              xChannel="saturation"
              yChannel="brightness"
            >
              <ColorThumb className="dft-color-thumb" />
            </ColorArea>
            <ColorSlider className="dft-color-hue" colorSpace="hsb" channel="hue">
              <SliderTrack className="dft-color-hue-track">
                <ColorThumb className="dft-color-thumb" />
              </SliderTrack>
            </ColorSlider>
            {alpha && (
              <ColorSlider className="dft-color-hue" colorSpace="hsb" channel="alpha">
                <SliderTrack className="dft-color-alpha-track">
                  <ColorThumb className="dft-color-thumb" />
                </SliderTrack>
              </ColorSlider>
            )}
            <div className="dft-color-field-row">
              <ColorField className="dft-color-field" aria-label={`${label} hex value`}>
                <Label className="dft-color-field-label">Hex</Label>
                <Input className="dft-color-input" />
              </ColorField>
              {canPick && (
                <button type="button" onClick={pick} className="dft-color-pick"
                  aria-label="Sample a colour from anywhere on screen" title="Eyedropper — sample any pixel on screen">
                  <Pipette size={14} />
                </button>
              )}
            </div>
            {/* Live WCAG readout — updates as you drag (Leonardo). */}
            <div className="dft-color-contrast">
              <ContrastBadge color={color.toString("hex")} against={contrastAgainst} />
              <span className="dft-color-contrast-hint">
                {contrastAgainst ? "vs surface" : "best of light / dark"}
              </span>
            </div>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </ColorPicker>
  );
}

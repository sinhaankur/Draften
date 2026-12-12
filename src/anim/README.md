# `anim` — Draften's animation engine

Framer-Motion-style animation, brought *into the canvas model*. This is the
foundation that lets a Draften layer move, breathe, and loop — from a one-shot
micro-animation on a button to a living-image fire loop on a photo.

## Why this exists

Draften already animates its **UI** (`ui/motion.ts` — the house ease, springs,
drawer/overlay variants) and plays **Lottie** media over placeholder nodes. What
it has *not* had is a way to animate **canvas nodes themselves** on a timeline:
no phase clock, no keyframes, no per-property tracks. This module is that missing
layer, and it is deliberately small, pure, and testable — no React, no canvas, no
DOM. Overlays and the inspector consume it; it depends on nothing but `ui/motion`.

## The one idea: everything is a function of `phase`

A clip has a **duration** and a **loop phase** `p ∈ [0, 1)`. Every track is a pure
function of `p`. This is what makes loops seamless *by construction*: if each
track completes a whole number of cycles across the clip, `p = 0` and `p → 1`
resolve to the same value, so the end **is** the beginning — no stitching, no
cross-fade. (It's the same trick the standalone fire shader uses; here it's a
first-class model.)

```
            duration (e.g. 10s)
   |------------------------------------|
   p=0                                 p→1   (== p=0, seamless)
   └─ tracks sampled at p give the node's animated props
```

## Model

- **`Clip`** — a named, looping (or one-shot) timeline with a `durationMs` and a
  set of **tracks**. This is what a node carries (in `customData.anim`), mirroring
  how a node carries `customData.lottie`.
- **`Track`** — animates ONE target: a transform channel (`opacity`, `x`, `y`,
  `scale`, `rotate`) or a named **uniform** (e.g. a shader's `fireIntensity`).
  A track is either:
  - **keyframed** — `keys: [{ at, value, ease? }]`, interpolated; or
  - **oscillator** — a closed-form loop (`sine`/`pulse`/`drift`) that is seamless
    for free, for the "breathe / flicker / shimmer" motions.
- **`sampleClip(clip, tMs)`** → `AnimState` — the resolved values at a time. Pure.

## How it reuses the house motion

Easing comes from `ui/motion.ts`'s `EASE` (`[0.16, 1, 0.3, 1]`) by default, so a
canvas node accelerates and settles with the *same* curve as a panel sliding in.
Named eases map to cubic-bézier; `linear` is available for continuous loops.

## What consumes it (next passes, not in this module)

1. **`LivingImageOverlay`** — the WebGL fire overlay reads a clip's phase +
   uniforms to drive the shader (mirrors `LottieOverlay`).
2. **Inspector** — scrub/play/pause + edit tracks (the Framer-style editing UI).
3. **Skill executor** — the `living-image` skill attaches a default fire clip to
   an imported image node.

Static design tool, live motion on top — the same principle as Lottie, now
generalized to any node and any property.

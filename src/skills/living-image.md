---
name: living-image
description: Turn a still image into a seamless cinematic loop by reading it as layers — hold the subject still, let the element (fire, water, light) move
category: animate
trigger: on-import
inputs: any
version: 1.0.0
---

# Skill: Living image

Make a still image breathe. Read the picture as a painter would — as decisions, not pixels — then move only what *should* move, in a loop that never betrays the original. Built for fire, but the method generalizes to water, smoke, light, cloth and sky.

## Read the layers first
Before animating anything, decompose the image into intent layers and classify each:

1. **Anchor** — the subject that must stay still (a figure, a face, a product). Dark / low-warmth / high-detail regions. *Motion: none.* Its stillness is what makes the rest read as real.
2. **Radiance** — bright, near-white glow (a halo, a rim light, a sun). High-luminance, moderate-warmth. *Motion: one slow pulse per loop + fine ray shimmer.* Light breathes; it does not flicker.
3. **Element** — the thing that lives (fire, water, smoke). Isolate by property, not by outline: for fire, `warm × bright` → a soft mask. *Motion: directional flow + flicker + lifted particles.*
4. **Ground** — everything behind. *Motion: a slow camera push-in for parallax; optional color shimmer.*

Derive masks from color/luminance so no manual cutout is needed:
- `warmth = clamp(r*0.9 + g*0.5 − b*1.2, 0, 1)`
- `fire = smoothstep(.15,.55, warmth) × smoothstep(.18,.5, luminance)`

## Animate by meaning
Movement maps to what each layer *is* — never a preset applied to the whole frame.

1. **Element rise.** Warp the UV lookup along domain-warped flow-noise, scrolling the noise domain *upward* (for fire) by a **whole number of cycles** over the loop. Self-advect the domain (warp the warp) so tongues curl and lick rather than slide. Scale displacement by the element mask so the anchor never moves.
2. **Flicker.** Multiply element brightness by a faster turbulence layer (±30%), masked to the element.
3. **Particles.** Lift embers/droplets off the hottest/wettest tips; fade them toward the top; gate by the element mask.
4. **Radiance pulse.** `0.5 + 0.5·sin(phase·2π)` on the radiance mask, plus an angular ray shimmer around the glow's center.
5. **Camera.** One gentle push-in, eased with a cosine so it returns to start.

## Seamless by construction
Everything is a function of a single `phase ∈ [0,1)`. Every time-driven term must complete an **integer number of cycles** across the loop, so `phase 0 == phase 1` exactly — the end *is* the beginning. Never key by wall-clock seconds; key by loop phase.

## Present it cinematic
When asked to present, not just export:
- **Dark editorial** staging — black ground, the image glows, a display serif, generous space.
- **Scroll-reveal** each layer with a one-line idea: the anchor, the radiance, the element, the ground.
- Offer an **exploded view** — the layers fan apart as parallax planes so the decomposition is legible.
- Keep it **restrained**: one push-in, one pulse, one rising element. Restraint is what makes it read as film, not filter.

## Steps
1. Detect layers (anchor / radiance / element / ground) from color + luminance masks; let the user confirm or repaint a mask.
2. Assign each layer its motion per **Animate by meaning**; expose strength + loop-length controls.
3. Drive it all from one loop phase so the result is seamless.
4. Preview live on the canvas; export a vertical loop (MP4 / WebM / Lottie) or a cinematic scroll page.

## Result
A still image that loops forever without ever appearing to repeat — the artwork unchanged, with only the living element taught to breathe.

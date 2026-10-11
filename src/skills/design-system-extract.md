---
name: design-system-extract
description: Scan the canvas and extract a design system — colors, type scale, spacing and repeated components — into the Components panel
category: analyze
trigger: manual
inputs: canvas
version: 1.0.0
---

# Skill: Extract a design system

Read what's already on the canvas and derive the design system it implies, so a
pasted or imported screen becomes a reusable kit.

## Steps
1. Collect every fill and stroke color; cluster near-duplicates; rank by frequency → the color tokens (brand, accent, neutrals).
2. Collect text sizes; round to a scale (e.g. 11 / 13 / 16 / 22 / 30) → the type ramp.
3. Measure gaps and paddings between aligned elements; snap to a base unit → the spacing scale.
4. Detect repeated element groups (see pdf-to-components clustering) → atomic components.
5. Write the result into the design system (tokens + component library) so the Styles and Components panels show it.

## Result
Tokens + a component library the whole document references — retheme once, everything updates.

---
name: wireframe-cleanup
description: Tidy a rough wireframe — align edges, normalize spacing to the grid, and unify colors to the design tokens
category: refine
trigger: manual
inputs: selection
version: 1.0.0
---

# Skill: Wireframe cleanup

Take a hand-placed, slightly messy set of shapes and make it read as designed.

## Steps
1. Snap every selected element's edges to the nearest shared guide (left/right/top/bottom alignment groups).
2. Normalize gaps between aligned siblings to the spacing scale (even spacing).
3. Round all corner radii to the radius tokens (8 / 10 / 12).
4. Replace near-duplicate colors with the nearest design token, so stray off-palette fills unify.
5. Rename unnamed layers from their content (a button's label, a heading's text).

## Result
The same layout, now aligned, evenly spaced, on-palette and readable.

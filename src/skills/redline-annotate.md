---
name: redline-annotate
description: Generate developer handoff redlines — dimensions, spacing and a CSS spec for the selected layers
category: handoff
trigger: manual
inputs: selection
version: 1.0.0
---

# Skill: Redline & annotate

Produce the measurements a developer needs to build the selected design exactly.

## Steps
1. For the selection, measure width / height and the gaps to neighbouring elements and the containing frame.
2. Draw dimension lines + labels on a non-exported annotation layer (the Measure overlay).
3. Emit the CSS for each layer (size, color, radius, shadow, type) — the same output as Copy CSS.
4. List the design tokens each property maps to, so handoff speaks the system's language, not raw values.

## Result
Annotated redlines + a copyable CSS spec — handoff without a second tool.

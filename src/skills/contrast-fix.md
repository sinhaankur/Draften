---
name: contrast-fix
description: Audit the canvas for WCAG contrast failures and recolor failing text to the nearest accessible color
category: accessibility
trigger: manual
inputs: canvas
version: 1.0.0
---

# Skill: Contrast fix

Make every text/background pair meet WCAG AA, using the live contrast audit.

## Steps
1. Audit every text element against its background color (Leonardo).
2. Flag pairs below AA (4.5:1 for body, 3:1 for large text).
3. For each failure, compute the nearest accessible color that preserves hue.
4. Apply the fix (or offer Fix / Fix all), and re-audit to confirm it clears.

## Result
An accessible design, with the smallest color change that passes — not a redesign.

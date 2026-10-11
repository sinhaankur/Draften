---
name: screens-to-flow
description: Connect artboards into a user flow — draw smart connectors between screens based on their buttons and links
category: diagram
trigger: manual
inputs: canvas
version: 1.0.0
---

# Skill: Screens → flow

Turn a set of screen artboards into a navigable flow diagram (the OmniGraffle half).

## Steps
1. Find every frame (artboard) on the canvas.
2. In each, find primary actions (solid buttons, links) and infer their likely target screen from the label ("Continue" → next screen, "Back" → previous).
3. Draw a bound connector from each action to its target frame, so the arrow follows the screens when moved.
4. Label each connector with the triggering action.
5. Arrange the frames left-to-right by flow order where it's unambiguous.

## Result
A living flow: screens plus the connections between them, editable as one diagram.

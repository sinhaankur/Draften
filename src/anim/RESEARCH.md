# Motion in design tools — research & what Draften should reuse

Research for the Draften animation system (Oct 2026). Question behind it: *how do
pro tools model motion, what can we reuse, and which capability is Draften
actually capturing?* Findings map to concrete decisions for `src/anim/`.

## The capability we're capturing

Design tools split motion into **three distinct capabilities**. They are usually
separate products. Draften's opening is to put the first two on the *same canvas*
as the design, with code export — nobody does all of that in one free, git-backed
tool.

1. **Transition / prototype motion** — animate *between two states/frames*. The
   tool diffs the frames and interpolates. → Figma **Smart Animate**, Draften's
   existing `state/prototype.ts`.
2. **Timeline / keyframe motion** — author *one element's* motion over time with
   keyframes + easing curves. → After Effects, Theatre.js, Jitter, **Draften's new
   `anim/` engine + the timeline UI we're building**.
3. **Interactive / stateful motion** — a logic graph where inputs drive which
   animation plays/blends. → **Rive** state machines. (Out of scope now; noted as
   the far horizon — our `Clip` could later be a "state" in such a graph.)

Draften sits at **#2, reaching toward #1**, with the differentiators: *on the
design canvas*, *seamless-by-construction loops*, and *export to real code*.

## How each tool models it (and the lesson for us)

### Figma Smart Animate — matching engine, not a timeline
Matches layers between two frames by **exact name + hierarchy + type**, then
interpolates position, size, opacity, rotation, corner radius, fill/stroke. No
keyframes. Fails *silently* to a dissolve when a match breaks.
- **Lesson:** matching-by-identity is powerful but brittle; the silent failure is
  a notorious UX wart. If Draften ever does frame-to-frame motion, make
  match failures *visible*. Our channel model (x/y/scale/rotate/opacity) is
  deliberately the same property set Smart Animate interpolates — good alignment
  for a future "tween between two nodes" feature reusing `anim/clip`.

### After Effects — the graph editor is the gold standard for authoring
Two views: **dope sheet** (keyframe timing as dots on a strip) and **graph
editor** (value graph vs speed graph, with per-keyframe **bezier handles**).
"Keyframes control WHERE; the graph controls HOW." Overshoot/bounce come from
dragging handles *past* the target value, not extra keyframes.
- **Lesson / build order:** ship the **dope sheet first** (draggable keyframe dots
  on a per-channel strip) — it's 80% of the value for 20% of the effort. The
  **graph editor with bezier handles** is phase 2. Our `Keyframe.ease` already
  carries per-segment easing; a later `cubic` ease per keyframe = the graph
  editor. We should keep `EaseName` extensible toward custom cubic-bezier.

### Theatre.js — the closest architectural precedent, and it's reusable
OSS (`@theatre/core` Apache-2.0 runtime + `@theatre/studio` AGPL editor). Model:
**Project → Sheet → Sheet Object → Sequence**, per-property/per-keyframe
interpolation, scrub/reverse/nest, **exports animation as JSON**. Studio is
tree-shaken out of production.
- **Lesson:** our model is the same shape — `Clip` ≈ Sequence, `Track` ≈ a
  property, node `customData.motion` ≈ Sheet Object. Validates our design. **Reuse
  question:** we could *adopt* Theatre for the editor, but AGPL on `studio` is a
  licensing problem for a tool we ship, and it's built for its own object model
  (not Excalidraw nodes). **Decision: don't vendor Theatre; mirror its concepts.**
  Keep our runtime tiny and ours; borrow its "editor is design-time, runtime is
  what ships" split (we already have this: `MotionRunner` vs `anim/export`).

### Motion (ex-Framer Motion) — the runtime + export target
Rebranded `framer-motion` → `motion`. **Hybrid engine**: runs on WAAPI +
ScrollTimeline (compositor thread, 120fps) and falls back to JS for springs/
gestures/interruptible keyframes. Keyframes API = value arrays + a `times` array
(0..1). `useAnimate` gives an imperative timeline with relative `at` timing.
- **Lesson:** our `toFramer` export already emits exactly their shape
  (`animate={{ y: [...] }}` + `transition.times`). Confirmed correct by this
  research. Their `times` array is literally our sampled `p` values. Consider a
  future **spring** track type to match their headline feature.

### Lottie / Bodymovin — the portable interchange format
JSON: top-level `v/fr/ip/op/w/h/layers`; each layer has `ty`, `nm`, and `ks`
(transform keyframes: `o`/`r`/`p`/`a`/`s`). Authoring is moving *off* After
Effects → browser tools (Lottie Creator, Lottielab, Jitter, SVGator) and even
**AI/agent-generated structural Lottie**.
- **Lesson:** our `toLottie` matches the spec (verified: round-trips through our
  own `parseLottie`). The industry trend — *generate structured Lottie
  programmatically, edit in-browser* — is **exactly Draften's lane**. We're an
  in-browser, node-native Lottie authoring path with AI/skill generation. Lean in.

### Rive — the horizon (interactive state machines)
Binary `.riv`, **state machine** = graph of states (each playing a timeline) +
typed **inputs** (bool/number/trigger) + transitions + listeners; **blend states**
mix animations by a number input. Not Lottie-compatible; its own runtime.
- **Lesson:** this is capability #3, a bigger bet. If pursued, our `Clip` becomes
  a "state" and we add an input/transition layer. Note it for the roadmap; don't
  build now.

## Runtime decision: rAF vs WAAPI
- **WAAPI**: compositor-thread, 120fps, survives a busy main thread — *great for
  fire-and-forget playback of transform/opacity*. But **arbitrary-time scrubbing
  is its weak spot** (`currentTime` seeking is janky vs a rAF/GSAP timeline).
- **Our `MotionRunner` uses rAF** writing to Excalidraw elements. That's the right
  call *for authoring*, because the timeline's **scrubber needs smooth arbitrary
  seeking** — exactly where WAAPI is weak. rAF also lets us drive non-CSS targets
  (canvas nodes, WebGL uniforms) uniformly.
- **Future optimization:** for *exported/published* playback (not authoring), emit
  WAAPI/CSS so shipped animations run on the compositor. We already export CSS +
  Framer; a WAAPI target is a natural third.

## Concrete decisions for the build
1. **Dope sheet before graph editor.** Draggable keyframe dots per channel + a
   scrubber. Graph editor (bezier handles) is a fat phase 2.
2. **Keep the runtime ours and tiny**; mirror Theatre's concepts, don't vendor it
   (AGPL + wrong object model).
3. **rAF for authoring** (smooth scrub); **WAAPI/CSS as an export target** for
   shipped playback.
4. **Channel set stays x/y/scale/rotate/opacity** — matches Smart Animate + Motion
   + Lottie `ks`, so every export/import path lines up.
5. **Roadmap, not now:** spring tracks (match Motion), frame-to-frame tween
   (reuse `clip` for a Smart-Animate-like feature with *visible* match failures),
   state machines (Rive-style, capability #3).

## Sources
- Theatre.js — deepwiki.com/theatre-js/theatre; theatrejs.com
- Rive state machines — rive.app/docs/runtimes/web/state-machines
- Figma Smart Animate — figma.com/blog/announcing-smart-animate-and-advanced-transitions
- Motion (ex-Framer Motion) — motion.dev/docs/react
- Lottie format — docs.lottiefiles.com/en/format/lottie-json/specification
- WAAPI vs rAF — css-tricks.com/css-animations-vs-web-animations-api; smashingmagazine.com/2022/06/precise-timing-web-animations-api
- AE graph editor — helpx.adobe.com/after-effects/using/keyframe-interpolation.html

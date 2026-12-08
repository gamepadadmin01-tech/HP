---
name: project-flat-redesign
description: "The flat redesign (branch redesign-flat, shipped from 2.1.0): flat warm-dark UI with one orange accent, reference app's sizes/spacing, dark only, controller screen untouched; key rules that came out of it"
metadata:
  type: project
  updated: 2026-12-08
---

Started 2026-11-06 on branch `redesign-flat` (still the working branch); shipped to users from 2.1.0. Owner's call:
"we design everything based on the reference app, they designed their app very well" — follow its sizes and spacing on
every screen except the **controller screen and the editor canvas, which stay untouched**.

**What it is now:**
- Flat: no boxed panels; section heading + rows on the page background; bigger text (body ~16 dp); outlined pill
  buttons; solid pill behind the active tab; centred top bar with only its buttons.
- One warm accent (controller orange) on a warm dark brown `#1A1210`; green only for Connected. **Dark only** (light mode
  removed, 45f6e4e). Fonts: weight 500+ maps to Semibold, so use 400 for labels/chips/outline pills.
- Styles in `controller-ui/src/styles/redesign.css` (loaded last) over `calm-shell.css`; Settings in `CalmSettings.tsx`.
- Tap a layout card to play (no Play button); the preview must never get a transform or the tap is lost.
- "Create a layout" = text rows (Standard Controller, Touchpad Camera Controller, Create custom pad, Import from code).
- Reference screenshots: `projects/gamepados/docs/design-reference-2026-11/` (never name that app in the product —
  [[feedback-no-reference-app-in-product]]).

Motion rules from the same period: [[feedback-app-motion-rules]].

---
name: controller-animation-performance-rules
description: Why controller/app animations ran at low frames on his 120 Hz phone and the rules that fixed it (2026-11-10)
metadata:
  type: feedback
---

Akhil judged the circle-burst controller opening "crazy and good but laggy and slow, frames very low" on his 120 Hz
phone (2026-11-10, test build 26). Three causes, fixed in build 27 (HP 5394305):

1. Never animate children INSIDE the pad's `<svg>` (per-button pop-in, stagger): SVG children are not separate
   graphics layers, so the whole pad repaints every frame. Animate the `<svg>` element itself (one layer).
2. Never scale a huge element down/up (a disc bigger than the screen with `will-change`): use a small element
   (96 px) and scale it UP.
3. The app must ask for 120 Hz: the "only seamless rates" filter (`Display.Mode.alternativeRefreshRates`) left phones
   that list none at 60 Hz. Keep only the same-resolution rule in MainActivity.

**Why:** these are invisible in the desktop browser checks; only the phone shows them.
**How to apply:** new motion = transform/opacity on one HTML-level layer, CSS-driven, short (about 0.2 s); when the
pad is scaled, the native touch layer must wait (`gp-pad-settled`) before reading `getScreenCTM`. He likes the
circle-burst + pop-in style, fill-up on hold, and glass with strong contrast. See [[launch-glitch-surfaceview-2026-11-09]].

**Build 27 was still bad ("not even 1 percent improved"); he sent a screen recording** (D:\AKHIL\HP\projects\gamepados\docs\design-reference-2026-11\gamepadOS\,
2026-11-10). Frame-by-frame (ffmpeg tile sheets) it showed the real problem was SEQUENCING, not frame rate: Android
takes 0.2-0.25 s to turn the screen and the steps ran one after another, so ~0.4 s of a 0.67 s opening was a blank
cover and the circle showed for 2 frames. Build 28 (HP 673502a): request the turn and build the next screen DURING a
full 0.2 s burst, redraw immediately on the turn (a 150 ms resize debounce in ControllerScreen was the blank sideways
frames), burst state outside App state (App re-render cost 0.14 s before the first frame).
**How to apply:** when he says an animation is bad, ask for a screen recording and analyse it frame by frame BEFORE
changing code; anything that waits on the OS turn must overlap with visible motion.

**Then he asked: "keep it simple as much as possible"** (2026-11-10, build 29, HP 481179a). The circle burst, rings
and tap tracking were removed. Controller/editor open-close is now ONE full-screen cover in the controller colour
fading in (0.12 s) and out (0.15 s) with a small pad zoom (94% -> 100%, 0.2 s); `CoverLayer` + `coverThrough` in
App.tsx, redesign.css section 27. Prefer the simplest motion that works; do not re-add fancy effects unless he asks.

**Next ask: "keep the animation like one then it will feel smooth" + "check online resources, I can't say every
single minute thing"** (build 30, HP: "ONE motion"). Old and new screen now move the SAME direction on one curve pair
(Material fade-through / shared axis): out = scale to 106% + fade 0.1 s, in = 92% -> 100% + fade 0.22 s; closing
mirrored; `html[data-nav]` + `.gp-nav` (Home, pad svg, editor root). **How to apply:** he wants me to decide small
details from established practice (research, then build) instead of asking him each one; a transition must read as
a single continuous movement.

**2026-11-11, build 31 (HP 5dfc498): "make it smooth and consistent, check 1 to 10 times".** Added
`apps/controller-ui/transitions.test.mjs` (frame-by-frame, ROUNDS=10 for the long run, CPU 4x, simulated 0.22 s
turn; checks no blank frame, clean end state, touch layer full-size positions, frame gaps only while something
visibly changes). It found real bugs: Home's data-screen was swallowed by ShellScreenTransition; a timer-based swap
ran before the cover was solid on a slow phone (now waits for the cover's animationend); `opacity:0` on the waiting
screen made Chrome skip drawing it, so the pad was drawn on the first visible frame (now it draws under the solid
cover). Only the leaving (`data-nav-out`) and arriving (`data-nav-in`) screens animate; the arriving one is hidden
(`data-nav-wait`, !important) only until the cover is solid. **How to apply:** run transitions.test.mjs after any
change to screen transitions; trust only "frames where something visibly changes" as a stutter measure.

**2026-11-11, build 32 (HP f3ce211): he asked for a BASIC smooth animation and was frustrated by the iterations.**
Final: one plain fade (cover in 0.16 s, turn + build behind it, cover out 0.24 s), nothing else moves, same for the
editor. **How to apply:** default to the simplest motion that works; don't stack effects; verify with
transitions.test.mjs (ROUNDS=10) before handing over, and keep the report short.

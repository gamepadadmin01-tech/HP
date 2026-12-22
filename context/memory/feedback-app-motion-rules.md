---
name: feedback-app-motion-rules
description: "All animation rules for the GamepadOS/CamOS app in one place: controller open/close = the 1.4.16 LOADING curtain, simplest motion that works, one layer with transform/opacity, pop-ups via motion.ts + AnimatePresence, no backdrop blur, judge on the phone"
metadata:
  type: feedback
  updated: 2026-12-22
---

This merges four older notes (Nov 1–11, 2026) that partly contradicted each other. What is true now:

**1. Controller / editor open-close = version 1.4.16's flow (final decision 2026-11-11).** Doc:
`projects/gamepados/docs/CONTROLLER_OPEN_CLOSE_FLOW.md`; reference code = 1.4.16, commit 89702ef. Sequence
(`runCurtainSequence`): LOADING curtain fades in (0.18 s) → at 0.1 s call setScreenOrientation and swap the screen →
0.18 s later the curtain lifts → Android's own turn animation covers the turn (never JUMPCUT/CROSSFADE).
Before that Claude tried circle bursts, pop-outs, a fade-through, a follow-the-phone icon (builds 26–32); every one
glitched on his phone and he was very frustrated. **Before inventing any animation, look at how the last version he
liked did it and reuse it; change only the visuals unless he asks.**

**2. Keep motion simple.** "Keep it simple as much as possible"; "make it like one motion". Default to the simplest
motion that works; never stack effects; the same kind of action gets the same motion (`components/Motion.tsx`:
ChoiceBar glide pill, SwapIn fade-up, Collapse drop-down).

**3. Performance on his 120 Hz phone** (lessons from build 26–28): animate one HTML-level layer with transform/opacity,
never the children inside the pad's `<svg>`; scale a small element up, never a huge one down; the app must request
120 Hz (same-resolution modes only). These problems don't show in desktop checks — only on the phone.

**4. Pop-ups, sheets, toasts** (rule since 2026-11-01): use the presets in `src/app/motion.ts` (backdrop/card/sheet/
toast; exits are quicker than entrances); wrap in `AnimatePresence` so they can animate out (not `{open && …}`, not
`display:none`); **no backdrop blur** anywhere (a global rule in redesign.css kills it; the old glass layer had put a
live blur on every top bar until 2026-12-19); **pop-ups open with the website's soft overshoot** (owner 2026-12-19, "yes, with the
bounce", matching the website Apps menu): motion.ts `BOUNCE` (stiffness 420, damping 24), from scale 0.92 / y -8, rows
0.06 s apart (`ROW_STAGGER`; drop-downs via CSS in redesign.css), exits quick and plain — never on bottom sheets or the curtain; anything fading out stops taking taps
(`pointerEvents:"none"` in exit). Tests: `overlay-motion.test.mjs`, `add-popup.test.mjs`, `transitions.test.mjs`.

**Motion runs on the GPU (2026-12-20, owner: "smooth on the website, not in the app").** Write every movement as ONE
`transform` string (motion.ts `tf`, `AT_REST`, `outTo`, `still`), never framer's separate x / y / scale: those are redrawn
by JavaScript every frame and skip frames while React is busy; a `transform` string is handed to the browser (WAAPI,
spring turned into a linear() curve) like the website's CSS. Never animate TO "none" (framer reads it as scale(0));
end at the explicit rest + `transitionEnd: none`; exits start from the rest keyframe; wrap strings in `still()` so
"Remove animations" phones only fade. Tests that guard this: overlay-motion, add-popup.

**How to judge:** when he says an animation is bad, ask for a screen recording and look at it frame by frame before
changing code. Anything waiting on the OS screen turn must overlap with visible motion.

**Drop-downs open DOWNWARD only (owner, 2026-12-22):** the tapped row and everything above it stay exactly still; content opens under it. Use `Collapse` under a row that stays (never swap the row for the content), and never scroll the page by itself after opening. `.calm-main` has `overflow-anchor: none` for this. Test: `dropdown-down-only.test.mjs` (dev server 5187).

Related: [[feedback-gyro-user-mandates]], CLAUDE.md "Scars" (launch glitch: never a surface under the WebView, never
`setKeepOnScreenCondition`).

**Never animate a size that moves the page (2026-12-20, measured on the owner's 120 Hz POCO X6 Pro).** Drop-downs used
to grow grid rows, which re-measured the whole page on every frame: 3-9 of the first 30 frames dropped. `Collapse`
(Motion.tsx) now lays out once, slides everything below with WAAPI transforms and reveals the card with a clip: 0-1
dropped. Same rule killed framer `layoutId` (nav pill -> WAAPI slide by a ResizeObserver-cached pitch), `layout="position"`
(notification rows), `whileTap` (CSS :active) and the fold glow shadow. Motion is now ~20% slower: BOUNCE 300/21
(0.36 s), SPRING 300/29, EXIT 0.18 s, drop-downs open 0.46 s / close 0.34 s.
**How to measure on his phone:** wireless debugging (he pairs; code from him), `adb shell dumpsys SurfaceFlinger
--latency <layer>` = presented-frame gaps (8.3 ms = clean at 120 Hz). Inside view: build with `VITE_PERF=1` +
`gradle -PwebDebug=true` -> src/app/perfProbe.ts logs taps / frame gaps / slow frames to `adb logcat -s GPM`
(DevTools does not attach on his HyperOS). Never ship those flags. Left: first-ever open of a pop-up still loses ~2-3
frames (cold code); the controller first-open freeze (transitions.test round 1) is older and still open.
**Pop-up cards (cardIn) = one movement (2026-12-20, owner: "stuck… like two animations").** Card opacity 0.12 s so it
shows WITH the backdrop, scale 0.94 -> 1 only (no slide), spring 420/27 (tiny bounce, done ~0.35 s). Never let the card
fade slower than its backdrop.
**REVERTED 2026-12-20 (owner: drop-downs open/close wrong):** Collapse is back to the plain CSS grid-rows grow (0.46 s open / 0.34 s close). The GPU transform+clip Collapse (backup context/recovery/Motion.tsx.gpu-collapse-final-2026-12-20) broke inside pop-ups; don't retry it without testing on the phone first.
**Lag after the phone sleeps (2026-12-20, measured):** first pop-up after screen-on froze 58 ms; gfxinfo framestats showed
50 ms in RenderThread "issue draw commands" (WebView rebuilding GPU resources freed while the screen was off), JS < 1 ms.
Fix: NotificationsBell draws a ghost Sheet at opacity 0.01 for 0.45 s, 0.3 s after visibilitychange->visible (must be
really drawn; visibility:hidden did nothing). Pop-up box-shadow removed. Background->return was already clean.

- **Drop-down speed (2026-12-20, owner):** every Collapse opens at Language's pace: time = 0.46 s x height/230 px, between 0.46 and 0.8 s (Motion.tsx sets --collapse-open, measured while closed). Do not go back to one fixed time for all drop-downs.

- **Notifications (2026-12-20, owner):** a notification is ONE box (GrowBox in NotificationsBell.tsx) that grows from its "…" line to the full text + buttons and shrinks back; no separate Collapse inside it (two moves at once read as a "double animation"). Listen only to the box's own height transitionend.

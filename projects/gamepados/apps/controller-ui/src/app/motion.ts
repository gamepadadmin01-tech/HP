// ─── Motion vocabulary ────────────────────────────────────────────────────────
//
// One place that decides how things move, so every surface decelerates the same
// way. Before this, dialogs used four different springs and five different
// durations, which is what made the app feel like separate pieces bolted
// together rather than one product.
//
// Two rules behind the numbers:
//
//  1. Things that APPEAR scale and fade from where they already are. They never
//     travel across the screen — a panel that flies in from an edge reads as
//     "coming from somewhere else", and on a controller app the eye is already
//     at the centre.
//
//  2. Motion is short. A UI spring that keeps wobbling looks slow even when it
//     is fast, so SPRING and SPRING_SNAP settle without bouncing; the one soft overshoot is BOUNCE (pop-ups in).

/** Overlays, dialogs, sheets — anything that takes over the screen. */
export const SPRING = {
  type: "spring" as const,
  stiffness: 300,
  damping: 29,
  mass: 0.85,
};

/** Small things: menus, chips, inline reveals. Slightly quicker. */
export const SPRING_SNAP = {
  type: "spring" as const,
  stiffness: 380,
  damping: 31,
  mass: 0.7,
};

/** Website-style open (owner, 2026-12-19: "yes, with the bounce"): the soft overshoot of the website's Apps menu
 *  (cubic-bezier(.34,1.56,.64,1)). Goes a touch past full size and settles in about 0.45 s. Used for every pop-up,
 *  menu, card and toast on the way IN; the way out stays EXIT (quick, plain). Not for bottom sheets (an overshoot
 *  would lift the sheet off the bottom edge) and never for the controller's 1.4.16 curtain. */
export const BOUNCE = {
  type: "spring" as const,
  stiffness: 300,
  damping: 21,
  mass: 1,
};

/** Seconds between one row and the next when rows arrive one after another (the website's 0.06 s). */
export const ROW_STAGGER = 0.06;

/** The app's easing curve. Fast out, gentle settle — matches the tab slide
 *  already used by the dashboard, so nothing feels out of step. */
export const EASE = [0.16, 1, 0.3, 1] as [number, number, number, number];

/** Backdrops and cross-fades. */
export const FADE = { duration: 0.22, ease: EASE };

/** Leaving. Always quicker than arriving and accelerating (ease-in), so a dismissed pop-up gets
 *  out of the way instead of lingering: arriving is a decision the eye follows, leaving is not.
 *  This is the only exit curve; every overlay's exit goes through it. */
export const EXIT = { duration: 0.18, ease: [0.4, 0, 1, 1] as [number, number, number, number] };

/** A bottom sheet leaving travels the whole way down, so it gets a touch more time than a card. */
export const EXIT_SHEET = { duration: 0.24, ease: [0.4, 0, 1, 1] as [number, number, number, number] };

// ─── Reusable variants ────────────────────────────────────────────────────────
//
// ON THE GPU (2026-12-19, owner: "smooth on the website but not in the app"). Every movement below is ONE
// `transform` string, never separate x / y / scale values. framer-motion hands a `transform` (and `opacity`)
// animation to the browser (Web Animations), which runs it on the compositor -- the same place the website's
// CSS transitions run, untouched by JavaScript work. Separate x / y / scale are recomputed in JavaScript every
// frame instead, so they skipped frames whenever React was busy building the pop-up. The springs still apply:
// framer turns them into a linear() easing curve for the browser.

/** The phone asks for less motion ("Remove animations"). MotionConfig reducedMotion="user" (main.tsx) only stills
 *  framer's own x / y / scale values, not a `transform` string, so the strings below do it themselves. */
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A transform as given, or -- with reduced motion -- the same shape at rest (no travel, full size): only the fade is left. */
export const still = (t: string) =>
  REDUCED ? t.replace(/-?[\d.]+(px|%)/g, "0$1").replace(/scale\([-\d.]+\)/g, "scale(1)") : t;

/** "translateY(…) scale(…)" -- the one shape every pop-up movement takes. */
export const tf = (y: number | string, scale = 1) =>
  still(`translateY(${typeof y === "number" ? `${y}px` : y}) scale(${scale})`);

// Two framer-motion rules for transform strings (the overlay-motion test caught the first):
//  • never animate TO "none" -- framer reads "none" as the zero of the other end, i.e. scale(0), and the
//    pop-up shrank to nothing. Animate to the explicit rest (tf(0, 1)), then drop the transform at the end
//    (transitionEnd), because any transform left on an element becomes the frame for its fixed children;
//  • so an exit starts from "none" -- give it the rest as its first keyframe, or it would start at scale(0).
/** The end of every entrance: full size, in place, then no transform at all. */
export const AT_REST = { transform: tf(0, 1), transitionEnd: { transform: "none" } };
/** An exit's transform: from rest to `to`. */
export const outTo = (to: string) => [tf(0, 1), to];

/** A dialog or overlay card. Scale + fade only: no travel. */
export const cardIn = {
  // One movement (owner, 2026-12-20: "notifications opening is stuck… like two animations are coming"). The card
  // used to fade in slower than the dark backdrop (8% visible at 50 ms, full at 0.27 s) and then slide, grow and
  // bounce on its own until 0.7 s: a dark screen first, then a second animation. Now it is visible as the backdrop
  // darkens, only grows (no slide), and its small bounce is over in about 0.35 s.
  initial: { opacity: 0, transform: tf(0, 0.94) },
  animate: { opacity: 1, ...AT_REST, transition: { type: "spring" as const, stiffness: 420, damping: 27, opacity: { duration: 0.12, ease: "easeOut" as const } } },
  exit: { opacity: 0, transform: outTo(tf(0, 0.98)), transition: EXIT },
};

/** A backdrop behind a card. */
export const backdropIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: EXIT },
};

/** A bottom sheet: slides up from the edge it is attached to and leaves the same way. Transform
 *  only (no height/top), so it stays on the GPU. Pair with SPRING for the way in. */
export const sheetIn = {
  initial: { transform: "translateY(100%)" },
  animate: { transform: "translateY(0%)", transitionEnd: { transform: "none" } },
  exit: { transform: "translateY(100%)", transition: EXIT_SHEET },
};

/** A small floating message (toast, hint) that drops in from just above where it sits. */
export const toastIn = {
  initial: { opacity: 0, transform: tf(-10, 0.96) },
  animate: { opacity: 1, ...AT_REST, transition: { ...BOUNCE, opacity: { duration: 0.24 } } },
  exit: { opacity: 0, transform: outTo(tf(-8, 1)), transition: EXIT },
};

/** A small message that rises from just below where it sits (CamOS's messages above the bottom bar, 2026-11-29),
 *  with a touch of scale so it feels placed rather than slid; leaves the way it came, quicker. */
export const toastUpIn = {
  initial: { opacity: 0, transform: tf(14, 0.97) },
  animate: { opacity: 1, ...AT_REST, transition: { ...BOUNCE, opacity: { duration: 0.24 } } },
  exit: { opacity: 0, transform: outTo(tf(10, 0.98)), transition: EXIT },
};

/** A small drop-down menu under the button that opened it (the ⋯ menu on a layout card): it unfolds DOWN from
 *  its top-right corner (the button) with the quick spring, and folds back up quicker. */
export const menuIn = {
  initial: { opacity: 0, transform: tf(-8, 0.92) },
  animate: { opacity: 1, ...AT_REST, transition: { ...BOUNCE, opacity: { duration: 0.24 } } },
  exit: { opacity: 0, transform: outTo(tf(-2, 0.97)), transition: EXIT },
};

// ─── The editor "+" popup ─────────────────────────────────────────────────────
//
// A panel that GROWS OUT OF the button that opened it, then its tiles arrive one after another.
// It grows out of the "+" with the soft website overshoot (BOUNCE) and the tiles follow one after another.
// Closing is the same move backwards, quicker and plain (EXIT).
// Only transform and opacity move, so it stays on the GPU. Reduced motion is global (main.tsx).

/** Where the popup starts: a little smaller than its final size, anchored at the "+" button. */
export const POPUP_FROM = 0.92;

/** Seconds between one tile and the next. Only the first POPUP_STAGGER_COUNT tiles are delayed: the
 *  rest arrive with the last of them, so a long list never makes the player wait. */
export const POPUP_STAGGER = 0.03;     // many tiles: half the website's row gap, so the last one is not late
export const POPUP_STAGGER_COUNT = 8;

/** The panel itself. Pair with SPRING on the way in; the exit already carries EXIT and stops taking taps, so a quick second tap cannot add a second button. */
export const popupIn = {
  initial: { opacity: 0, transform: tf(-8, POPUP_FROM) },
  animate: { opacity: 1, ...AT_REST, transition: { ...BOUNCE, opacity: { duration: 0.24 } } },
  exit: { opacity: 0, transform: outTo(tf(0, 0.94)), pointerEvents: "none" as const, transition: EXIT },
};

/** One tile inside the panel. `custom` is the tile's number. They only appear: leaving is done by
 *  the panel fading away, so there is no stagger on the way out. */
export const tileIn = {
  initial: { opacity: 0, transform: tf(-6, 1) },
  animate: (i: number) => ({
    opacity: 1, ...AT_REST,
    transition: { ...BOUNCE, delay: 0.02 + Math.min(i, POPUP_STAGGER_COUNT) * POPUP_STAGGER },
  }),
};

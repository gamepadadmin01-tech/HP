// ─── CamOS Heat Manager: the governor (owner, 2026-11-29) ───────────────────────────────────────────────────────
//
// The phone reports, once a second while live, how warm it is (cool / warm / hot / veryhot, Thermo.kt) and how many
// minutes are left before Android starts slowing it down (a straight line through 3 minutes of Android's headroom
// forecasts, Thermo.minutesUntil). This file decides what to do about it, following the rule the user picked:
//
//   Keep my quality  never touches the stream. Only the phone's own screen saves heat, step by step, in the order
//                    the user allows: preview at half speed → screen dimmed → preview hidden until tapped.
//   Balanced         the same, plus changes the call can't see (the camera follows the frame rate the PC app really
//                    takes: the PC's virtual camera reports it).
//   Coolest          also lowers the stream when the phone is about to overheat: bitrate (on the phone), then
//                    60 → 30 fps, then 1080p → 720p, and brings each back once the phone has cooled for 3 minutes.
//
// Steps go UP quickly (at most one per 15 s) and come DOWN slowly (one per 90 s of lower heat), so nothing flickers.
// Pure code with no React or phone calls: tested by camos-heat.test.mjs.

export type HeatRule = "quality" | "balanced" | "coolest";
export type HeatLevel = "cool" | "warm" | "hot" | "veryhot";
export type HeatSteps = { preview: boolean; dim: boolean; hide: boolean };
export type HeatReading = { heat?: HeatLevel; minutesLeft?: number };

/** Bits for the phone (MainActivity.applySaver): 1 preview at half speed, 2 screen dimmed, 4 preview hidden. */
export const SAVER_BIT = { preview: 1, dim: 2, hide: 4 } as const;
const ORDER = ["preview", "dim", "hide"] as const;

export type Gov = {
  /** How many phone-saving steps are on, counted over the steps the user allows, in ORDER. */
  phone: number;
  /** Coolest only: the stream is at 30 instead of 60 fps / at 720p instead of 1080p for now. */
  fpsDown: boolean;
  qualityDown: boolean;
  changedAt: number;
  calmSince: number | null;
  hotSince: number | null;
  veryHotSince: number | null;
  coolSince: number | null;
  lastRestart: number;
};

export const UP_GAP = 15_000;
export const DOWN_AFTER = 90_000;
export const COOLEST_HOT = 60_000;
export const COOLEST_RESTORE = 180_000;
export const RESTART_GAP = 180_000;

export function startGov(now = 0): Gov {
  return { phone: 0, fpsDown: false, qualityDown: false, changedAt: now - UP_GAP, calmSince: null, hotSince: null,
    veryHotSince: null, coolSince: null, lastRestart: now - RESTART_GAP };
}

/** 0 cool · 1 warm · 2 hot (or under 8 minutes left) · 3 very hot (or under 3 minutes left). */
export function pressure(r: HeatReading): 0 | 1 | 2 | 3 {
  const m = typeof r.minutesLeft === "number" && r.minutesLeft >= 0 ? r.minutesLeft : -1;
  if (r.heat === "veryhot" || (m >= 0 && m <= 3)) return 3;
  if (r.heat === "hot" || (m >= 0 && m <= 8)) return 2;
  if (r.heat === "warm") return 1;
  return 0;
}

export function enabledSteps(steps: HeatSteps): (typeof ORDER)[number][] {
  return ORDER.filter((k) => steps[k]);
}

/** The phone's bit mask for `phone` steps on. */
export function saverMask(phone: number, steps: HeatSteps): number {
  return enabledSteps(steps).slice(0, Math.max(0, phone)).reduce((m, k) => m | SAVER_BIT[k], 0);
}

/** One governor tick. `stream` is what the user chose (before any Coolest change). */
export function govern(g: Gov, r: HeatReading, rule: HeatRule, steps: HeatSteps, stream: { fps: number; quality: number }, now: number): Gov {
  const p = pressure(r);
  const n = { ...g };
  const allowed = enabledSteps(steps).length;
  if (n.phone > allowed) n.phone = allowed;   // the user switched a step off
  const target = Math.min(p, allowed);

  // Phone savings: up fast, down slow.
  if (target > n.phone) {
    n.calmSince = null;
    if (now - n.changedAt >= UP_GAP) { n.phone += 1; n.changedAt = now; }
  } else if (target < n.phone) {
    if (n.calmSince === null) n.calmSince = now;
    else if (now - n.calmSince >= DOWN_AFTER) { n.phone -= 1; n.changedAt = now; n.calmSince = now; }
  } else {
    n.calmSince = null;
  }

  // Coolest: the stream itself, as a last resort.
  n.hotSince = p >= 2 ? (n.hotSince ?? now) : null;
  n.veryHotSince = p >= 3 ? (n.veryHotSince ?? now) : null;
  n.coolSince = p <= 1 ? (n.coolSince ?? now) : null;
  if (rule !== "coolest") {
    n.fpsDown = false; n.qualityDown = false;
    return n;
  }
  const canRestart = now - n.lastRestart >= RESTART_GAP;
  if (canRestart && !n.fpsDown && stream.fps >= 60 && n.hotSince !== null && now - n.hotSince >= COOLEST_HOT) {
    n.fpsDown = true; n.lastRestart = now;
  } else if (canRestart && !n.qualityDown && stream.quality >= 1080 && n.veryHotSince !== null && now - n.veryHotSince >= COOLEST_HOT
    && (n.fpsDown || stream.fps < 60)) {
    n.qualityDown = true; n.lastRestart = now;
  } else if (canRestart && (n.qualityDown || n.fpsDown) && n.coolSince !== null && now - n.coolSince >= COOLEST_RESTORE) {
    // Back one step at a time: resolution first (it was the last to go), then the frame rate.
    if (n.qualityDown) n.qualityDown = false; else n.fpsDown = false;
    n.lastRestart = now; n.coolSince = now;
  }
  return n;
}

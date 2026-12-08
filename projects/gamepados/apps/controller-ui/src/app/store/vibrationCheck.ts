// ─── Why isn't my phone vibrating? (owner, 2026-12-08) ───────────────────────
//
// From a support ticket: "Vibration not working on my device". Nothing in the app was broken — the PHONE decides
// whether an app may vibrate, and it says nothing when it refuses. Our buzzes carry no special label, so Android treats
// them as "general" vibration: battery saver blocks those outright, and the phone's vibration switches turn them off.
// Silent mode and Do Not Disturb block them on some brands.
//
// So the phone side reads those switches (AndroidBridge.getVibrationStatusJson) and this file turns them into ONE plain
// sentence for Settings → Feel, with a button to the phone's page that fixes it. The same reading goes into every
// feedback ticket (feedback.ts), so the support desk sees the cause at once.
//
// The rule is a pure function (vibrationProblem) so a test can check the order: the strongest cause is shown first.

export type VibrationStatus = {
  hasVibrator?: boolean;
  batterySaver?: boolean;
  ringer?: "silent" | "vibrate" | "normal";
  dnd?: boolean;
  /** "Use vibration & haptics" (Android 13+); absent when the phone will not share it. */
  vibrationSwitch?: boolean;
  /** Media-vibration level, 0 = off; absent when the phone will not share it. */
  mediaVibration?: number;
  /** The phone's touch-feedback switch (support detail only: our buzzes are not touch vibrations). */
  touchFeedback?: boolean;
};

export type VibrationProblem = {
  key: "noMotor" | "batterySaver" | "vibrationOff" | "silent" | "dnd";
  /** English; the screen translates it. */
  text: string;
  /** Which phone settings page fixes it; none when nothing can (no motor). */
  open?: "battery" | "sound";
  button?: string;
};

/** What the phone says, or null on a phone side that cannot tell (an older app, the web preview). */
export function readVibrationStatus(): VibrationStatus | null {
  const b = (window as any).AndroidBridge;
  if (!b || typeof b.getVibrationStatusJson !== "function") return null;
  try {
    const raw = JSON.parse(b.getVibrationStatusJson());
    return raw && typeof raw === "object" ? (raw as VibrationStatus) : null;
  } catch { return null; }
}

/** The one thing to tell the player, strongest cause first; null when nothing on the phone blocks vibration. */
export function vibrationProblem(s: VibrationStatus | null): VibrationProblem | null {
  if (!s) return null;
  if (s.hasVibrator === false)
    return { key: "noMotor", text: "Your phone has no vibration motor, so it can't vibrate." };
  if (s.batterySaver === true)
    return { key: "batterySaver", text: "Battery saver is on. Android stops app vibration while it is on.", open: "battery", button: "Open battery settings" };
  if (s.vibrationSwitch === false || s.mediaVibration === 0)
    return { key: "vibrationOff", text: "Vibration is turned off in your phone's settings.", open: "sound", button: "Open sound settings" };
  if (s.ringer === "silent")
    return { key: "silent", text: "Your phone is on silent. Some phones stop app vibration then.", open: "sound", button: "Open sound settings" };
  if (s.dnd === true)
    return { key: "dnd", text: "Do Not Disturb is on. Some phones stop app vibration then.", open: "sound", button: "Open sound settings" };
  return null;
}

export function openPhoneSettings(kind: "battery" | "sound"): void {
  try { (window as any).AndroidBridge?.openPhoneSettings?.(kind); } catch { /* older phone side */ }
}

/** One line for a support ticket, e.g. "motor yes · battery saver OFF · ringer silent · DND on · phone vibration on". */
export function vibrationSummary(s: VibrationStatus | null): string {
  if (!s) return "unknown (older app)";
  const yn = (v: boolean | undefined, yes: string, no: string) => (v === undefined ? null : v ? yes : no);
  return [
    yn(s.hasVibrator, "motor yes", "NO MOTOR"),
    yn(s.batterySaver, "battery saver ON", "battery saver off"),
    s.ringer ? `ringer ${s.ringer}` : null,
    yn(s.dnd, "DND on", "DND off"),
    yn(s.vibrationSwitch, "phone vibration on", "PHONE VIBRATION OFF"),
    s.mediaVibration === undefined ? null : `media vibration ${s.mediaVibration}`,
    yn(s.touchFeedback, "touch feedback on", "touch feedback off"),
  ].filter(Boolean).join(" · ") || "unknown";
}

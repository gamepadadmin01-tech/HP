// ─── Durable storage ──────────────────────────────────────────────────────────
//
// One place that knows every persisted key, what shape it holds, and how old
// installs are brought forward. Repositories build on this; components never
// call localStorage directly.
//
// Why: the app persists across ~11 keys read and written inline from wherever
// they happened to be needed. Nothing records which version wrote them, so a
// shape change means hand-written repair code at the call site — as
// `splitLegacyLtrt` already had to be. With 20+ shipped versions in the field
// and cloud sync coming, that does not scale.
//
// Two rules, both deliberate:
//
//  1. KEY NAMES NEVER CHANGE. Every key below is already on real phones. A
//     rename is silent data loss for anyone upgrading, so new data gets new
//     keys and old ones are migrated in place.
//
//  2. A read never throws. WebView storage can be disabled, full, or holding
//     text some earlier build wrote. Corrupt data yields the default and is
//     reported, because a broken preference must never stop the controller
//     from launching.

/** Every key this app persists. Adding one here is what makes it official. */
export const KEYS = {
  // Layouts and editor state
  customPads: "custom_pads",
  presetOverrides: "preset_overrides",
  posOverrides: "pos_overrides",
  lastPc: "gp_last_confirmed_pc",
  connectionMode: "gp_connection_mode",
  selectedLayout: "gp_selected_layout",
  dashboardTab: "gp_dashboard_tab",
  language: "gp_language",            // "auto" (follow the phone) or a code from i18n.ts LANGS (2.1)

  // Motion
  gyroOn: "gyro_on",
  gyroMaxAngle: "gyro_maxAngle",
  gyroMode: "gyro_mode",
  gyroDeadzone: "gyro_deadzone",
  gyroHaptic: "gyro_haptic",
  gyroThrottle: "gyro_throttle",
  gyroIdleDetect: "gyro_idle_detect",
  gyroWheel: "gyro_wheel",
  gyroWheelRange: "gyro_wheel_range",
  rumbleOn: "gp_rumble_on",           // Game rumble (2.1: was never saved, reset to ON every launch)
  hapticLevel: "gp_haptic_level",     // App vibration strength, 1..10 (2.1.2; 7 = default = 20% above 2.1.1)
  rumbleLevel: "gp_rumble_level",     // Game rumble strength, 1..10 (2.1.2; 7 = default = 20% above 2.1.1)
  rightGain: "gp_right_gain",         // right stick sensitivity; written by stickFeel.ts under this same name

  // Settings backup (2.1, settingsSync.ts)
  settingsUpdatedAt: "gp_settings_updated_at",   // ISO time the player last changed a setting on this phone
  settingsSeen: "gp_settings_seen",               // fingerprint of the settings as last seen / synced
  settingsOwner: "gp_settings_owner",             // which account the backed-up settings belong to

  // Transport
  nativeInput: "gp_native_input",
  wiredPref: "gp_wired_pref",
  // Where the player dragged the on-controller time chip (fractions of the screen).
  timeChipPos: "gp_time_chip_pos",
  // The id of the last notification the player opened from the bell (no dot until a new one arrives).
  noticeSeen: "gp_notice_seen",

  // Signed-in user, absent while a guest
  account: "gp_account",

  // Layout sync
  deletedPads: "gp_deleted_pads",   // tombstones, so a delete propagates
  lastSync: "gp_last_sync",         // ISO time of the last successful sync
  autoSync: "gp_auto_sync",         // "1"/"0" — back up automatically after edits
  syncMark: "gp_sync_mark",         // fingerprint of the last synced library

  // Plan + quota, cached so the Account tab renders instantly and still shows
  // something useful offline. Never authoritative — the server decides.
  billing: "gp_billing",

  // Stable per-install id for the playtime session. A random UUID, not a
  // hardware identifier: it only has to distinguish "this install" from "the
  // other device you were playing on".
  deviceId: "gp_device_id",
  // Locally counted playtime for the current period. The server is
  // authoritative when reachable, but this is what governs offline and what
  // stops a clear-data wipe from restoring a spent quota.
  playtime: "gp_playtime",
  // Ad time given on the phone while our server could not be reached (billing.ts).
  offlineAd: "gp_offline_ad",
  adCooldown: "gp_ad_cooldown",       // {next, fails}: the "Watch an ad" wait (rewardedAd.ts, 2026-12-20)
  guestTrial: "gp_guest_trial_preview",

  // Set once the user has actually sent app feedback, so the launch notice can
  // stop asking for it.
  feedbackSent: "gp_feedback_sent",

  // Which account's data the pad-related keys above currently hold. Compared
  // on every sign-in so a second account signing in on the same device gets a
  // clean pull instead of inheriting (and then, on delete, retroactively
  // wiping) whatever the previous account left behind. See sync.ts.
  syncOwner: "gp_sync_owner",

  // Tester program (Play build, 2026-12-07; store/testers.ts)
  testerGuest: "gp_tester_guest",             // a guest asked to join from this phone: { email, at }. Never restored on reinstall
  testerPrompted: "gp_tester_prompted_v1",    // the first-launch tester invitation has been shown and answered

  // Storage schema
  schemaVersion: "gp_schema_version",
} as const;

export type StorageKey = (typeof KEYS)[keyof typeof KEYS];

// ─── Primitives ───────────────────────────────────────────────────────────────

function rawGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function rawSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Quota or disabled storage. Callers keep their in-memory value, so the
    // session still works — it just will not survive a restart.
    return false;
  }
}

function rawRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing sensible to do */
  }
}

/** Read JSON, falling back on absent, unparseable, or wrong-shaped data.
 *  `validate` is what stops a half-written array from reaching the UI. */
export function readJson<T>(
  key: StorageKey,
  fallback: T,
  validate?: (value: unknown) => value is T,
): T {
  const raw = rawGet(key);
  if (raw === null || raw === "") return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(`[storage] ${key} is not valid JSON — using default`);
    return fallback;
  }
  if (validate && !validate(parsed)) {
    console.warn(`[storage] ${key} failed validation — using default`);
    return fallback;
  }
  return parsed as T;
}

export function writeJson(key: StorageKey, value: unknown): boolean {
  try {
    return rawSet(key, JSON.stringify(value));
  } catch {
    // Circular structure — a programming error, not user data.
    console.error(`[storage] ${key} could not be serialised`);
    return false;
  }
}

/** Booleans are persisted as "1"/"0" — the format already on every phone. */
export function readBool(key: StorageKey, fallback: boolean): boolean {
  const raw = rawGet(key);
  if (raw === null) return fallback;
  return raw === "1";
}

export function writeBool(key: StorageKey, value: boolean): void {
  rawSet(key, value ? "1" : "0");
}

export function readNumber(key: StorageKey, fallback: number): number {
  const raw = rawGet(key);
  if (raw === null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function writeNumber(key: StorageKey, value: number): void {
  rawSet(key, String(value));
}

export function readString(key: StorageKey, fallback: string): string {
  return rawGet(key) ?? fallback;
}

export function writeString(key: StorageKey, value: string): void {
  rawSet(key, value);
}

export function remove(key: StorageKey): void {
  rawRemove(key);
}

// ─── Schema versioning ────────────────────────────────────────────────────────
//
// Version 0 = every install that predates this file, which is all of them. Each
// migration moves exactly one version forward and must be idempotent: an
// interrupted run (the user kills the app mid-migration) has to be safe to
// repeat.

export const CURRENT_SCHEMA_VERSION = 1;

type Migration = {
  to: number;
  describe: string;
  run: () => void;
};

const MIGRATIONS: Migration[] = [
  {
    to: 1,
    describe: "adopt versioned storage; existing keys are already correct",
    // Deliberately empty. v0 data is valid v1 data — this migration exists to
    // stamp the version so future ones have a floor to work from. Renaming or
    // rewriting keys here would risk every install in the field for no gain.
    run: () => {},
  },
];

/** Bring stored data up to CURRENT_SCHEMA_VERSION. Call once at boot, before
 *  any repository reads. Returns the version now stored. */
export function migrate(): number {
  let from = readNumber(KEYS.schemaVersion, 0);
  if (from >= CURRENT_SCHEMA_VERSION) return from;

  for (const m of MIGRATIONS) {
    if (m.to <= from) continue;
    try {
      m.run();
      writeNumber(KEYS.schemaVersion, m.to);
      from = m.to;
    } catch (e) {
      // Stop at the first failure and keep the old version stamped, so the next
      // launch retries this step instead of skipping past it with half-migrated
      // data. The app keeps running on whatever shape it has.
      console.error(`[storage] migration to v${m.to} failed (${m.describe})`, e);
      return from;
    }
  }
  return from;
}

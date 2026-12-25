// ─── Plan + quota state ───────────────────────────────────────────────────────
//
// What the signed-in user is allowed to do, and how much of today they have
// left. Kept separate from store/account.ts on purpose: identity changes rarely
// and survives offline, whereas an entitlement is a server fact with a clock
// attached and has to be re-read.
//
// Three things this file is careful about:
//
//   • The phone's clock is never trusted. The server sends `serverTime` with
//     every answer; we record the offset once against a MONOTONIC timer
//     (performance.now) and tick from that. Changing the timezone in Settings
//     must not roll "today" over and hand out a second free hour.
//
//   • The last answer is cached, so opening the Account tab shows the plan
//     immediately instead of a spinner, and still says something useful with no
//     signal. The cache is display only — it can never grant anything.
//
//   • Signing out clears it. An entitlement belongs to an account, and leaving a
//     stale "Lifetime" on screen after a sign-out would be a lie.

import { readJson, writeJson, remove, KEYS } from "./storage";
import { getSession, onSessionChange } from "./account";
import * as api from "../api/billing";
import { ApiError } from "../api/account";
import { getAppInfo } from "../platform/native";

export type BillingState = {
  /** "stale" = showing a cached answer while a fresh one is in flight. */
  status: "signedOut" | "loading" | "ready" | "stale" | "error";
  entitlement: api.Entitlement | null;
  catalogue: api.Catalogue | null;
  /** Only set when status is "error", and safe to show the user. */
  message: string;
};

const EMPTY: BillingState = {
  status: "signedOut",
  entitlement: null,
  catalogue: null,
  message: "",
};

const listeners = new Set<() => void>();
let state: BillingState = EMPTY;
let inFlight: Promise<void> | null = null;
let loadedCache = false;

/** Milliseconds to add to Date.now() to get server time. Set from the last
 *  answer; 0 until we have heard from the server at all. */
let clockSkewMs = 0;

/** The ad time in the server's bank, from its latest answer of any kind (this plan, a session start, a heartbeat). The
 *  plan's own number can be a whole sitting old. */
let lastBank: number | undefined;
export function knownBank(): number {
  return lastBank ?? state.entitlement?.adTime?.bankSeconds ?? 0;
}

function emit() {
  listeners.forEach((fn) => fn());
}

function set(next: Partial<BillingState>) {
  state = { ...state, ...next };
  emit();
}

// ─── Cache ────────────────────────────────────────────────────────────────────

type Cached = { entitlement: api.Entitlement; catalogue: api.Catalogue | null; email: string };

function loadCache() {
  if (loadedCache) return;
  loadedCache = true;
  const session = getSession();
  if (!session) return;
  const c = readJson<Cached | null>(KEYS.billing, null);
  // Bound to the email it was written for: a different account must never
  // inherit the previous one's plan, even for the half-second before the
  // network answers.
  if (c && c.entitlement?.today && c.email === session.user.email) {
    state = { status: "stale", entitlement: c.entitlement, catalogue: Array.isArray(c.catalogue?.plans) ? c.catalogue : null, message: "" };
  }
}

function saveCache() {
  const session = getSession();
  if (!session || !state.entitlement) return;
  writeJson(KEYS.billing, {
    entitlement: state.entitlement,
    catalogue: state.catalogue,
    email: session.user.email,
  });
}

// ─── Subscription ─────────────────────────────────────────────────────────────

export function onBillingChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Safe to call during render. */
export function getBillingState(): BillingState {
  loadCache();
  return state;
}

// Signing in or out invalidates everything here.
onSessionChange(() => {
  lastBank = undefined;
  const session = getSession();
  if (!session) {
    state = EMPTY;
    loadedCache = true;
    remove(KEYS.billing);
    emit();
    return;
  }
  state = { ...EMPTY, status: "loading" };
  loadedCache = true;
  emit();
  void refresh();
});

// The Play screen reads the saved copy. Re-read the server when the app opens and each time it comes back to the
// front (at most once a minute): a days-old copy (bank over 1 hour) hid the ad button at 30 minutes left (2026-12-15).
let lastFetchedAt = 0;
function refreshIfOld() {
  if (!getSession() || Date.now() - lastFetchedAt < 60_000) return;
  void refresh();
}
if (typeof document !== "undefined") {
  setTimeout(refreshIfOld, 0);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refreshIfOld(); });
}

// ─── The clock ────────────────────────────────────────────────────────────────

function noteServerTime(iso: string) {
  const t = Date.parse(iso);
  if (Number.isFinite(t)) clockSkewMs = t - Date.now();
}

/** Server time as a millisecond timestamp. Use this for every countdown and
 *  every "resets at" comparison — never Date.now() on its own. */
export function serverNow(): number {
  return Date.now() + clockSkewMs;
}

// ─── Loading ──────────────────────────────────────────────────────────────────

/**
 * Re-read the plan and the catalogue.
 *
 * Concurrent callers share one request — the Account tab mounting while a
 * purchase is settling must not fire two.
 */
export function refresh(): Promise<void> {
  if (inFlight) return inFlight;
  const session = getSession();
  if (!session) {
    state = EMPTY;
    emit();
    return Promise.resolve();
  }

  // Always announce "loading", not just on the first-ever call. Gating this
  // on `!state.entitlement` was the actual reason the refresh button in
  // PlanPanel looked broken: after the first successful load, every later tap
  // fetched fine in the background but never flipped status away from
  // "ready", so the button's spin icon (bound to status === "loading") never
  // moved — no feedback that anything happened at all, especially when the
  // numbers coming back were unchanged. The full-panel loading view is still
  // guarded elsewhere by `state.status === "loading" && !ent`, so this does
  // not regress into a blank screen on a manual refresh — it only makes the
  // small spinner honest.
  set({ status: "loading", message: "" });

  const channel = getAppInfo().channel || "direct";

  inFlight = (async () => {
    try {
      // The catalogue is public and rarely changes; the entitlement is the one
      // that matters. Fetched together so the panel never renders half-filled.
      const [me, plans] = await Promise.all([
        api.getMe(session.token),
        api.getPlans(channel).catch(() => null),   // a missing catalogue hides
      ]);                                          // the cards, not the plan
      noteServerTime(me.serverTime);
      lastFetchedAt = Date.now();
      if (me.unlimited) remove(KEYS.offlineAd); else noteBank(me.adTime?.bankSeconds);
      state = {
        status: "ready",
        entitlement: me,
        catalogue: plans ? { ...plans } : state.catalogue,
        message: "",
      };
      saveCache();
      emit();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Could not load your plan.";
      // Offline with a cached answer is not an error worth shouting about —
      // keep showing what we had and stay quiet.
      if (state.entitlement && e instanceof ApiError && e.code === "network") {
        set({ status: "stale", message: "" });
      } else {
        set({ status: "error", message: msg });
      }
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** Redeem a promo code, then re-read the plan so the panel reflects it. */
export async function redeemPromo(code: string): Promise<api.PlanCode> {
  const session = getSession();
  if (!session) throw new ApiError("You are not signed in.", "unauthenticated");
  const r = await api.redeemPromo(session.token, code);
  await refresh();
  return r.plan;
}

// ─── Ad time given while our server was down ──────────────────────────────────
//
// Owner, 2026-12-15: a player who watches an ad while our server cannot be reached still gets the
// time, on the phone, at once. Google keeps retrying its reward call to our server, so the server
// banks the same 30 minutes once it is back; this phone-side copy only bridges the gap and is
// dropped when an answer shows the server's bank has grown, or after OFFLINE_AD_TTL_MS at most
// (so it can never turn into free time for good). Honest-player mechanism, like the playtime clock.

type OfflineAd = { email: string; seconds: number; bankAt: number; at: number };
const OFFLINE_AD_TTL_MS = 3 * 60 * 60 * 1000;

function readOfflineAd(): OfflineAd | null {
  const s = getSession();
  const v = readJson<OfflineAd | null>(KEYS.offlineAd, null);
  if (!s || !v || v.email !== s.user.email || Date.now() - v.at > OFFLINE_AD_TTL_MS) return null;
  return v;
}

/** Seconds of ad time this phone is holding for the server. 0 when none. */
export function offlineAdSeconds(): number {
  return readOfflineAd()?.seconds ?? 0;
}

/** An ad was watched: hold its time on the phone until our server has it. `bankBefore` = the server's bank when the ad
 *  began: Google can be quicker than the end of the ad, and then the latest answer has it already. */
export function addOfflineAdSeconds(seconds: number, bankBefore = knownBank()) {
  const s = getSession();
  if (!s) return;
  const prev = readOfflineAd();
  writeJson(KEYS.offlineAd, {
    email: s.user.email,
    seconds: (prev?.seconds ?? 0) + seconds,
    bankAt: prev?.bankAt ?? bankBefore,
    at: prev?.at ?? Date.now(),
  });
  noteBank(lastBank);
  emit();
}

/** The server said it will not bank this ad (the player was at the cap): take the phone's copy back. */
export function dropOfflineAd() {
  if (readJson<OfflineAd | null>(KEYS.offlineAd, null)) { remove(KEYS.offlineAd); emit(); }
}

/** Every server answer that carries the bank goes through here: once it has grown, the server holds the ad's time itself
 *  and the phone's copy goes. Playing shrinks the bank, so the mark to compare with follows it down. An ad is 30 minutes;
 *  the 90 seconds only keep an older answer that arrives late from passing for one. True = the server has it now. */
export function noteBank(bank: number | undefined): boolean {
  if (typeof bank !== "number") return false;
  lastBank = bank;
  const v = readJson<OfflineAd | null>(KEYS.offlineAd, null);
  if (!v) return false;
  if (!readOfflineAd() || bank > v.bankAt + 90) { remove(KEYS.offlineAd); return true; }
  if (bank < v.bankAt) writeJson(KEYS.offlineAd, { ...v, bankAt: bank });
  return false;
}

// ─── Derived helpers ──────────────────────────────────────────────────────────

/** Seconds left today, or null when the plan is unlimited. Includes ad time the phone is holding
 *  while the server is unreachable. */
export function remainingSeconds(s: BillingState): number | null {
  if (!s.entitlement) return null;
  if (s.entitlement.unlimited) return null;
  return Math.max(0, s.entitlement.today.remainingSeconds ?? 0) + offlineAdSeconds();
}

/** "1h 00m" / "42m" / "38s" — the shape the quota is actually read in. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** ₹400 from 40000. Minor units, and the currency symbol only for the ones we
 *  actually sell in — anything else falls back to the ISO code so a new
 *  currency reads as "USD 5.00" rather than "₹5.00". */
export function formatPrice(minor: number, currency: string): string {
  const major = minor / 100;
  const text = Number.isInteger(major) ? String(major) : major.toFixed(2);
  if (currency === "INR") return `₹${text}`;
  if (currency === "USD") return `$${text}`;
  return `${currency} ${text}`;
}

/** When today's quota comes back, in the user's own words. The reset boundary
 *  is decided server-side per account, so this only formats what it is told. */
export function formatResetsAt(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const left = Math.max(0, t - serverNow());
  const hours = Math.floor(left / 3600000);
  const mins = Math.floor((left % 3600000) / 60000);
  if (hours >= 1) return `Resets in ${hours}h ${String(mins).padStart(2, "0")}m`;
  if (mins >= 1) return `Resets in ${mins}m`;
  return "Resets shortly";
}

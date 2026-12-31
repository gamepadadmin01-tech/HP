// ─── Rewarded ads: "Watch an ad · +30 min" ────────────────────────────────────
//
// The app's only ads, and only ever on a tap. Owner's rules (2026-09-28): one
// ad = 30 minutes, they stack and never expire, Lifetime never sees the button,
// signed in or out makes no difference. Since 2026-09-30: no daily free time
// (a one-time 30 minutes instead), and the button shows only while under an
// hour is left -- one ad still adds the full 30, so up to 89 minutes.
//
// Who grants the time is the whole design:
//   • Signed in — the SERVER, from Google's signed callback
//     (/api/ads/admob/reward). The phone only learns about it by re-reading
//     /api/billing/me, so after the ad this polls until the bank grows. Nothing
//     here can add a second to an account.
//   • Signed out — the phone (GuestTrial.creditAd), because there is no account
//     to credit; the one-time 30 free minutes are counted on the phone too.
//
// Android shows the ad and answers on window.onRewardedAdResult. A build
// without the AdMob SDK has no showRewardedAd at all, and the button never
// renders there (canShowAdButton).

import { getSession } from "./account";
import { addOfflineAdSeconds, dropOfflineAd, getBillingState, knownBank, offlineAdSeconds, refresh as refreshBilling } from "./billing";
import { claimUnityAd, reportAdOutcome, type AdOutcomeResult } from "../api/billing";
import { guestTrial } from "./guestTrial";
import { adsSupported, getAppInfo, nativeCreditGuestFreeTime, showRewardedAd } from "../platform/native";
import { getAppConfig, minutesText, ruleWords } from "./appConfig";
import { getInstallId } from "../feedback";
import { KEYS, readJson, writeJson } from "./storage";

export type AdPhase = "idle" | "loading" | "crediting" | "done" | "error";
export type AdState = { phase: AdPhase; message: string };

const IDLE: AdState = { phase: "idle", message: "" };
let state: AdState = IDLE;
const listeners = new Set<() => void>();
const credited = new Set<() => void>();
let settleTimer: ReturnType<typeof setTimeout> | undefined;
let watchdog: ReturnType<typeof setTimeout> | undefined;

function set(next: AdState) {
  state = next;
  listeners.forEach((fn) => fn());
}

/** Show a result, then fall back to idle so the button is usable again. */
function settle(phase: "done" | "error", message: string) {
  if (watchdog) clearTimeout(watchdog);
  set({ phase, message });
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => set(IDLE), 7000);
}

export function onAdChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getAdState(): AdState {
  return state;
}

/** Fires once the 30 minutes are really there (or on their way, for a slow
 *  server) — e.g. the out-of-time screen restarts play. */
export function onAdCredited(fn: () => void): () => void {
  credited.add(fn);
  return () => credited.delete(fn);
}

/** Whether the button belongs on screen at all. */
export function canShowAdButton(): boolean {
  if (!adsSupported()) return false;
  // Ads only while under 30 minutes are left (an hour until 2026-10-30). The phone says so; an
  // older native side without the field falls back to the same sum here.
  if (!getSession()) {
    const t = guestTrial();
    return t.canEarnAd ?? t.remainingSeconds < getAppConfig().guest.adCapSeconds;
  }
  const ent = getBillingState().entitlement;
  // Until the plan is known, say nothing: offering an ad to a Lifetime holder
  // for the half-second before /billing/me answers would be wrong.
  if (!ent) return false;
  if (ent.unlimited) return false;
  return ent.adTime?.canEarn !== false;
}

/** Ads exist here and this player could earn, but already holds 30 minutes or
 *  more: the button is hidden and a short note says why. */
export function adCapReached(): boolean {
  if (!adsSupported() || canShowAdButton()) return false;
  if (!getSession()) return true;
  const ent = getBillingState().entitlement;
  return !!ent && !ent.unlimited && ent.adTime?.canEarn === false;
}

// ─── The wait between ad requests (owner, 2026-12-20) ─────────────────────────
//
// One player tapped "Watch an ad" 7 times in 20 s; the ad network answered the rapid repeats with
// "no ad", and that looked like AdMob was down. Now: at most one request every 10 s per phone. The
// clock starts at the REQUEST, whatever happens, and keeps running while the ad plays: an ad lasts about
// 30 s, so after a watched ad the button is ready at once. After "no ad" the button greys out with a
// countdown; each failure in a row makes the next wait longer (10 -> 40 -> 60 s), a watched ad resets it.
// Saved on the phone, so leaving the screen or reopening the app does not reset it.

type Cooldown = { next: number; fails: number; at?: number };   // at = when the last ad was requested
const COOLDOWN_MS = [10_000, 40_000, 60_000];      // the first was 20 s until 2.2.2 (owner, 2026-12-31)

function readCooldown(): Cooldown {
  const v = readJson<Cooldown | null>(KEYS.adCooldown, null);
  return v && typeof v.next === "number" ? { next: v.next, fails: Math.max(0, v.fails | 0), at: v.at } : { next: 0, fails: 0 };
}
let cooldown: Cooldown = readCooldown();

function saveCooldown(c: Cooldown) {
  cooldown = c;
  writeJson(KEYS.adCooldown, c);
  listeners.forEach((fn) => fn());
}

/** Milliseconds until the next ad may be requested (0 = now). More than the longest wait means the phone's clock was
 *  set back: no wait then, or the button would stay locked until the clock has caught up (hours). */
export function adCooldownLeft(): number {
  const left = cooldown.next - Date.now();
  return left > 0 && left <= COOLDOWN_MS[COOLDOWN_MS.length - 1] ? left : 0;
}

/** How this request ended: a watched ad resets the wait; a failure makes the next one longer. */
function noteAdOutcome(ok: boolean) {
  // A watched ad: back to the plain 10 s from its request (already over after a ~30 s ad), even if failures
  // before it had made this wait longer.
  if (ok) saveCooldown({ next: Math.min(cooldown.next, (cooldown.at ?? 0) + COOLDOWN_MS[0]), fails: 0, at: cooldown.at });
  else saveCooldown({ next: cooldown.next, fails: Math.min(cooldown.fails + 1, COOLDOWN_MS.length - 1), at: cooldown.at });
}

/** The tap. Returns false when nothing will happen (no ads in this build, one is already in progress, or
 *  the wait since the last request is not over). */
export function watchAd(): boolean {
  if (state.phase === "loading" || state.phase === "crediting") return false;
  if (adCooldownLeft() > 0) return false;
  const now = Date.now();
  saveCooldown({ next: now + COOLDOWN_MS[Math.min(cooldown.fails, COOLDOWN_MS.length - 1)], fails: cooldown.fails, at: now });
  const session = getSession();
  if (settleTimer) clearTimeout(settleTimer);
  set({ phase: "loading", message: "Loading an ad…" });
  // The ad opens at once -- nothing waits on our server (owner, 2026-12-15: a slow tap costs ads).
  // The REAL bank is read at the same time, while the ad plays: the saved copy can be days old (it
  // said 0 while the server held 60 minutes, so a refused ad came out as "+30 min added").
  before = session ? readBankFresh() : null;
  if (!showRewardedAd(session?.user.id ?? "")) {
    settle("error", "Ads are not available in this version of the app.");
    return false;
  }
  // The answer normally comes when the ad closes. If Android never answers
  // (the app was killed mid-ad, a bridge fault), do not leave the button
  // spinning forever.
  if (watchdog) clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (state.phase === "loading") { noteAdOutcome(false); settle("error", "The ad did not start. Try again in a minute."); }
  }, 120_000);
  return true;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What the server said just before (or while) the ad played. ok=false: it could not be reached; bank is then the last
 *  one known at the tap. */
type BankRead = { ok: boolean; bank: number; canEarn: boolean };
let before: Promise<BankRead> | null = null;

function readBankFresh(): Promise<BankRead> {
  const known = knownBank();
  return refreshBilling().catch(() => { /* fails soft */ }).then(() => {
    const s = getBillingState(), ok = s.status === "ready", ad = s.entitlement?.adTime;
    return { ok, bank: ok ? ad?.bankSeconds ?? 0 : known, canEarn: ad?.canEarn !== false };
  });
}

/** The ad was watched but our server cannot be reached: give the time on the phone now (owner,
 *  2026-12-15). Google keeps retrying its reward call, so the server banks it once it is back. */
function creditOnPhone(bankBefore?: number) {
  addOfflineAdSeconds(getAppConfig().guest.adRewardSeconds, bankBefore);   // same 30 minutes the server gives
  settle("done", `+${ruleWords().reward} added. They never expire.`);
  credited.forEach((fn) => fn());
}

/** kind (on "failed"): who is to blame. "nofill" = the ad network had no ad, "error" = it failed on its
 *  own side (both earn the player free time, see below); "network" = the player's own connection;
 *  "other" = anything else (nothing is given). network = which ad network this build plays. */
type NativeResult = {
  status: "rewarded" | "closed" | "failed" | "consent"; message?: string; guest?: boolean; claim?: string;
  kind?: "nofill" | "error" | "network" | "other"; code?: string; network?: string;
};

/** Tell the server what happened to this tap -- it counts them (the portal's "How ads are doing")
 *  and decides whether a failure earns free time. Resolves null if it could not be reached. */
async function reportOutcome(r: NativeResult, result: AdOutcomeResult) {
  if (r.network !== "admob" && r.network !== "unity") return null;     // an app too old to say
  const info = getAppInfo();
  try {
    return await reportAdOutcome({
      installId: getInstallId(), network: r.network, result, code: r.code,
      channel: info.channel || "direct", versionCode: info.build || 0,
    }, getSession()?.token);
  } catch {
    return null;
  }
}

/** The ad network could not supply an ad: ask the server for the "sorry" time (20 minutes, 3 a day)
 *  and add it. A guest's minutes are added on the phone (like "Get free time"); a signed-in player's
 *  were banked by the server, so we only re-read the bank. Returns "" when the player got the time,
 *  a sentence to show when the daily limit stopped it, null when nothing could be given. */
async function compensate(r: NativeResult, result: "nofill" | "error"): Promise<string | null> {
  const signedIn = !!getSession();
  const out = await reportOutcome(r, result);
  if (out && !out.compensated && out.reason === "limit") {
    return "No ad is available right now, and today's free time is already used. Try again a bit later.";
  }
  if (!out || !out.compensated || !out.seconds) return null;
  if (signedIn) {
    await refreshBilling().catch(() => { /* refresh fails soft */ });
  } else {
    const c = nativeCreditGuestFreeTime(out.seconds, getAppConfig().guest.adCapSeconds);
    if (!c?.credited) return null;
    guestTrial();                                  // re-read the phone's clock: the bank just grew
  }
  settle("done", `We couldn't get an ad for you just now, so here are ${minutesText(out.seconds)} of free time.`);
  credited.forEach((fn) => fn());
  return "";
}

async function handle(r: NativeResult) {
  if (r.status === "rewarded") noteAdOutcome(true);
  else if (r.status === "failed") noteAdOutcome(false);     // "no ad" (also when free time is given instead)
  if (r.status === "rewarded") void reportOutcome(r, "rewarded");
  else if (r.status === "closed") void reportOutcome(r, "closed");
  if (r.status === "rewarded") {
    if (r.guest || !getSession()) {
      guestTrial();                      // re-read the phone's clock: the bank just grew
      settle("done", `+${ruleWords().reward} added. They never expire.`);
      credited.forEach((fn) => fn());
      return;
    }
    // Lightning fast (owner, 2026-12-16): the 30 minutes appear the instant the ad ends, held on the
    // phone; the server banks them in the background and the phone's copy is dropped as soon as a
    // server answer shows it (billing.ts noteBank), so the time is never counted twice. The one
    // case with no time: the read taken while the ad played already said the player is at the cap.
    const pending = before;
    before = null;
    const b = pending ? await Promise.race([pending, sleep(0).then(() => null)]) : null;   // only if already answered
    if (b && b.ok && !b.canEarn) {
      settle("error", `You already had ${ruleWords().cap} or more saved, so this ad didn't add time.`);
      return;
    }
    creditOnPhone(b?.bank);
    const session = getSession();
    if (r.claim && session) {
      // Unity builds (direct, uptodown): no signed callback, so the phone hands over a one-time claim
      // id and the server credits it (it applies the cap rule). No answer: the phone keeps the time (3 h at
      // most, billing.ts) and asks again, 8 times in 7 minutes. Only the first claim of an id counts.
      const claim = r.claim;
      void (async () => {
        for (let i = 0; i < 8; i++) {
          if (i) await sleep(i * 15_000);
          try {
            const out = await claimUnityAd(session.token, claim);
            if (!out.credited) dropOfflineAd();
            await refreshBilling().catch(() => { /* refresh fails soft */ });
            return;
          } catch { /* unreachable: the phone holds it */ }
        }
      })();
      return;
    }
    // AdMob: Google calls our server a moment after the ad ends. Re-read a few times so the phone's
    // copy is swapped for the server's as soon as it lands; if the read taken during the ad only now
    // says the player was at the cap, take the time back.
    void (async () => {
      const early = pending ? await pending : null;
      if (early && early.ok && !early.canEarn) { dropOfflineAd(); return; }
      for (let i = 0; i < 10 && offlineAdSeconds() > 0; i++) {
        await sleep(i === 0 ? 1500 : 3000);
        await refreshBilling().catch(() => { /* refresh fails soft */ });
      }
    })();
    return;
  }
  if (r.status === "closed") { settle("error", `Watch the ad to the end to get the ${ruleWords().reward}.`); return; }
  const sorry = r.message || "No ad is available right now. Try again in a minute.";
  if (r.status === "failed" && r.kind) {
    if (r.kind === "nofill" || r.kind === "error") {
      set({ phase: "crediting", message: "No ad for you right now. Adding free time…" });
      const done = await compensate(r, r.kind);
      if (done === "") return;                    // the free time was added and announced
      if (done) { settle("error", done); return; }
    } else {
      void reportOutcome(r, r.kind);
    }
  }
  settle("error", sorry);
}

/** Time added another way (the guest "Get free time" button): shown like an ad's result and
 *  told to the same listeners, so the out-of-time screen restarts play and every plans screen
 *  re-reads the phone's clock. */
export function announceExtraTime(message: string) {
  guestTrial();
  settle("done", message);
  credited.forEach((fn) => fn());
}

(window as unknown as { onRewardedAdResult?: (json: string) => void }).onRewardedAdResult = (json: string) => {
  let r: NativeResult;
  try { r = JSON.parse(json) as NativeResult; } catch { return; }
  void handle(r);
};

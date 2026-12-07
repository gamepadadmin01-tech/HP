// ─── Tester program state (Google Play build, 2026-12-07) ────────────────────
//
// What this phone knows about the tester program: the signed-in account's status (from the server, never guessed),
// and whether a GUEST on this phone asked to join. A guest is told only "request received": the server answers
// nothing else, and the phone keeps nothing but the typed email and the time. Reinstalling therefore forgets a guest
// (the status comes back by itself only for a signed-in account, because the server holds it).
//
// The "what should be on screen at start-up" rule is a pure function (startupStep) so a test can check the order:
//   1. an Added tester who has not started the 3 days -> the Activate card, on EVERY open until Activate;
//   2. otherwise, on the first launch of this version only -> the sign-in invitation (signed out) or the tester
//      question (signed in, not joined yet);
//   3. nothing else. (The rating card has its own rule, FeatureIntroOverlay.ts.)

import { useSyncExternalStore } from "react";
import { readJson, writeJson, readString, writeString, KEYS } from "./storage";
import { getSession, onSessionChange } from "./account";
import { refresh as refreshBilling } from "./billing";
import * as api from "../api/testers";
import { ApiError } from "../api/account";

export type TesterState = {
  /** The signed-in account's status; null while signed out or not loaded yet. */
  me: api.TesterMe | null;
  /** The last load of `me` failed (offline): show what we have, say nothing scary. */
  failed: boolean;
  /** A guest asked to join from this phone. */
  guest: { email: string; at: number } | null;
};

export const TESTERS_URL = "https://gamepad.space/testers";

const isGuest = (v: unknown): v is { email: string; at: number } =>
  !!v && typeof v === "object" && typeof (v as any).email === "string" && typeof (v as any).at === "number";

let state: TesterState = { me: null, failed: false, guest: readJson<{ email: string; at: number } | null>(KEYS.testerGuest, null, (v): v is { email: string; at: number } | null => v === null || isGuest(v)) };
const listeners = new Set<() => void>();
function set(next: Partial<TesterState>) { state = { ...state, ...next }; listeners.forEach((fn) => fn()); }

export function getTesterState(): TesterState { return state; }
export function onTesterChange(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function useTester(): TesterState { return useSyncExternalStore(onTesterChange, getTesterState, getTesterState); }

// ── Pure rules ───────────────────────────────────────────────────────────────

/** A Google account (the Play test list takes only these). */
export function isGmail(email: string): boolean { return /^[^\s@]+@(gmail|googlemail)\.com$/i.test(String(email || "").trim()); }

export type StartupStep = "activate" | "invite" | "prompt" | null;

/** What to show now. `activateShown`: the Activate card was already shown since the app opened (Later / Back). */
export function startupStep(c: {
  play: boolean; signedIn: boolean; me: api.TesterMe | null; guest: boolean; prompted: boolean; activateShown: boolean;
}): StartupStep {
  if (!c.play) return null;
  if (c.signedIn && c.me?.offer.state === "available" && !c.activateShown) return "activate";
  if (c.prompted) return null;
  if (c.signedIn) return c.me && !c.me.joined ? "prompt" : null;   // still loading: decide when it has loaded
  return c.guest ? null : "invite";
}

/** The label of the Tester button on the Play page: someone who is in (or asked as a guest) sees "Tester status". */
export function statusButtonLabel(s: TesterState): "Tester status" | "Join as a tester" {
  return s.me?.joined || s.guest ? "Tester status" : "Join as a tester";
}

// ── First-launch memory ──────────────────────────────────────────────────────

export function promptedBefore(): boolean { return readString(KEYS.testerPrompted, "") === "1"; }
export function markPrompted(): void { writeString(KEYS.testerPrompted, "1"); }

let activateShown = false;
/** The Activate card was shown (or put off with Later) since the app opened: it comes back on the next open. */
export function activateShownThisOpen(): boolean { return activateShown; }
export function markActivateShown(): void { activateShown = true; }

// ── Server calls ─────────────────────────────────────────────────────────────

/** Fill in whatever the server left out. An older server (or one mid-deploy) answers /me without `offer`, `stage`,
 *  `playLink`…; reading `me.offer.state` from that crashed the whole page to a blank screen for every signed-in
 *  player on the next open (2026-12-07). Every field the screens read gets a safe default here. */
export function normaliseMe(raw: unknown): api.TesterMe {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const states = ["none", "available", "active", "expired"] as const;
  const stages = ["none", "waiting", "added", "activated"] as const;
  const o = r.offer && typeof r.offer === "object" ? r.offer : {};
  const joined = r.joined === true;
  return {
    email: str(r.email) ?? "",
    joined,
    status: str(r.status),
    stage: stages.includes(r.stage) ? r.stage : (joined ? "waiting" : "none"),
    playEmail: str(r.playEmail),
    activatedAt: str(r.activatedAt),
    offer: { state: states.includes(o.state) ? o.state : "none", endsAt: str(o.endsAt) },
    premiumUntil: str(r.premiumUntil),
    playLink: str(r.playLink),
  };
}

let inFlight: Promise<void> | null = null;

/** Re-read the signed-in account's status. Offline keeps what we had. */
export function refreshTester(): Promise<void> {
  if (inFlight) return inFlight;
  const session = getSession();
  if (!session) { set({ me: null, failed: false }); return Promise.resolve(); }
  inFlight = (async () => {
    try {
      const raw = await api.getTesterMe(session.token);
      if (getSession()?.token === session.token) set({ me: normaliseMe(raw), failed: false });
    } catch (e) {
      // A rejected token is handled by store/account.ts; here an error only means "couldn't load right now".
      if (!(e instanceof ApiError) || e.code !== "unauthenticated") set({ failed: true });
    } finally { inFlight = null; }
  })();
  return inFlight;
}

/** Join with the signed-in account. `playEmail` is required when the account's own email is not a Gmail. */
export async function joinSignedIn(playEmail?: string): Promise<void> {
  const session = getSession();
  if (!session) throw new ApiError("You are not signed in.", "unauthenticated");
  await api.joinSignedIn(session.token, playEmail ? playEmail.trim().toLowerCase() : undefined);
  await refreshTester();
}

/** Ask to join as a guest. Remembers only the email and the time on this phone. */
export async function joinAsGuest(email: string, confirmEmail: string): Promise<void> {
  const e = email.trim().toLowerCase();
  await api.joinAsGuest(e, confirmEmail.trim().toLowerCase());
  const guest = { email: e, at: Date.now() };
  writeJson(KEYS.testerGuest, guest);
  set({ guest });
}

/** Start the 3 days. Re-reads the plan so "Unlimited" shows at once. */
export async function activateOffer(): Promise<api.TesterOffer> {
  const session = getSession();
  if (!session) throw new ApiError("You are not signed in.", "unauthenticated");
  const r = await api.activate(session.token);
  await Promise.all([refreshTester(), refreshBilling()]);
  return r.offer;
}

// Signing in loads the status; signing out forgets it. (A guest's "request received" stays on the phone.)
// Only the Google Play build has tester screens, so only it asks the server anything here.
if (__PLAY__) {
  onSessionChange(() => { set({ me: null, failed: false }); if (getSession()) void refreshTester(); });
  if (getSession()) void refreshTester();
}

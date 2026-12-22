// Testers: this phone's side of /api/tests (website/backend/appTests.js). Two halves:
//   * in an app people already have: useTests() + join(), drawn by TesterCard;
//   * in the NEW app being tested: useTesterAccess(), which says whether this account has free Premium as a tester.
import { useEffect, useState, useSyncExternalStore } from "react";
import { API_ORIGIN, ApiError, apiFetch } from "../app/api/account";
import { kit, recall, remember } from "./host";
import { useServer, type OpenTest } from "./server";

/** none · waiting: asked · install: added, may install · done: already signed in inside that app. */
export type Stage = "none" | "received" | "waiting" | "install" | "done";
export type MyTest = { app: string; name: string; stage: Stage; playEmail: string | null; premiumUntil: string | null; playLink?: string; groupLink?: string };

const call = <T,>(path: string, body?: unknown) => apiFetch<T>(`${API_ORIGIN}/api/tests${path}`, { token: kit().session()?.token, ...(body ? { body } : {}) });
export const isGmail = (e: string) => /^[^\s@]+@(gmail|googlemail)\.com$/i.test(e.trim());

// null = signed in, but the server has not answered yet (or could not): show no card rather than a wrong one.
let mine: MyTest[] | null = null;
let owner: string | null = null;
let listening = false;
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach((f) => f()); };

export async function refreshMine(): Promise<void> {
  const s = kit().session();
  if ((s?.token ?? null) !== owner) { owner = s?.token ?? null; mine = null; changed(); }
  if (!s) return;
  try {
    const r = await call<{ tests: MyTest[] }>("/me");
    if (kit().session()?.token !== s.token) return;               // someone else signed in meanwhile
    mine = Array.isArray(r.tests) ? r.tests : [];
    changed();
  } catch { /* offline: keep what we had */ }
}

/** Ask to join. Signed in: the stage comes back. A guest hears only "received", never a status. */
export async function join(app: string, gmail: string): Promise<void> {
  const h = kit();
  const s = h.session();
  const email = gmail.trim().toLowerCase();
  if (!isGmail(email)) throw new ApiError("Please give a Google account (Gmail) for testing in Google Play.", "needgmail");
  await call("/join", { app, host: h.app, ...(s ? { playEmail: email } : { email }) });
  if (s) await refreshMine();
  else { remember("guest_tests", { ...recall<Record<string, string>>("guest_tests", {}), [app]: email }); changed(); }
}

// A closed card stays closed for two weeks, and comes back at once when there is news (the next stage).
const HIDE_MS = 14 * 24 * 3600 * 1000;
export function hide(app: string, stage: Stage): void {
  remember("tests_hidden", { ...recall<Record<string, number>>("tests_hidden", {}), [`${app}:${stage}`]: Date.now() });
  changed();
}

export type TestCardData = { test: OpenTest; stage: Stage; me: MyTest | null };
/** Which cards to show now. Pure, so a test can check it. */
export function cards(open: OpenTest[], my: MyTest[] | null, signedIn: boolean, guest: Record<string, string>, hidden: Record<string, number>, now = Date.now()): TestCardData[] {
  if (signedIn && !my) return [];
  return open.map((test) => {
    const me = signedIn ? my!.find((m) => m.app === test.app) ?? null : null;
    const stage: Stage = signedIn ? me?.stage ?? "none" : guest[test.app] ? "received" : "none";
    return { test, stage, me };
  }).filter(({ test, stage }) => stage !== "done"
    && !(test.endsAt && Date.parse(test.endsAt) <= now)
    && !(now - (hidden[`${test.app}:${stage}`] ?? 0) < HIDE_MS));
}

export function useTests(): TestCardData[] {
  const { tests } = useServer();
  useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => version, () => 0);
  const any = tests.length > 0;
  useEffect(() => {
    if (!any) return;                                             // no open test: the server is asked nothing extra
    void refreshMine();
    const back = () => { if (!document.hidden && kit().session()) void refreshMine(); };
    document.addEventListener("visibilitychange", back);
    if (!listening) { listening = true; kit().onSession(() => { void refreshMine(); }); }
    return () => document.removeEventListener("visibilitychange", back);
  }, [any]);
  const signedIn = !!kit().session();
  return cards(tests, mine, signedIn, recall("guest_tests", {}), recall("tests_hidden", {}));
}

/** For the NEW app: does this account have free Premium as a tester? Tells the server about the sign-in, which also
 *  marks a waiting tester as added. Kept on the phone until its end date, so it works offline. */
export function useTesterAccess(): { premium: boolean; until: string | null } {
  const read = () => {
    const s = kit().session();
    const c = recall<{ userId?: string; until?: string }>("tester_access", {});
    return s && c.userId === s.userId && c.until && Date.parse(c.until) > Date.now() ? c.until : null;
  };
  const [until, setUntil] = useState<string | null>(read);
  useEffect(() => {
    const ask = async () => {
      setUntil(read());
      const s = kit().session();
      if (!s) return;
      try {
        const r = await call<{ premiumUntil: string | null }>("/signin", { app: kit().app });
        if (kit().session()?.token !== s.token) return;
        remember("tester_access", { userId: s.userId, until: r.premiumUntil });
        setUntil(read());
      } catch { /* offline: the kept answer stands */ }
    };
    void ask();
    return kit().onSession(() => { void ask(); });
  }, []);
  return { premium: !!until, until };
}

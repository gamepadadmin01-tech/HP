import { useEffect, useState } from "react";
import { getSession, onSessionChange, revalidate, signOut, type Session } from "../app/store/account";
import { getMe } from "../app/api/billing";
import { ApiError } from "../app/api/account";

/**
 * CamOS's account (owner, 2026-11-26: payments "same as GamepadOS"). The shared account (called the "OS account"
 * from 2026-11-29; the same one GamepadOS uses) signs in here, and
 * Premium is simply "this account owns Lifetime" — bought in either app (or on the website), decided by the server.
 *
 * The last answer is kept on the phone, so Premium keeps working offline or when the server is slow; it is asked
 * again on opening the app, after signing in, and whenever CamOS comes back to the screen.
 */
const CACHE = "camos.lifetime";

type Cached = { userId: string; lifetime: boolean; pack?: boolean };

function readCache(session: Session): { lifetime: boolean; pack: boolean } {
  if (!session) return { lifetime: false, pack: false };
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null") as Cached | null;
    const mine = !!c && c.userId === session.user.id;
    return { lifetime: mine && c!.lifetime === true, pack: mine && c!.pack === true };
  } catch { return { lifetime: false, pack: false }; }
}

function writeCache(userId: string | null, lifetime: boolean, pack = false) {
  try {
    if (userId) localStorage.setItem(CACHE, JSON.stringify({ userId, lifetime, pack }));
    else localStorage.removeItem(CACHE);
  } catch { /* storage refused: the next check asks the server again */ }
}

export type Account = {
  session: Session;
  /** The account owns CamOS Premium: CamOS "App only" or the Pack (owner, 2026-11-29: GamepadOS Lifetime alone
   *  does NOT include CamOS). */
  lifetime: boolean;
  /** Owned through the Pack (every app). */
  pack: boolean;
  checking: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

export function useAccount(): Account {
  const [session, setSession] = useState<Session>(() => getSession());
  const [lifetime, setLifetime] = useState<boolean>(() => readCache(getSession()).lifetime);
  const [pack, setPack] = useState<boolean>(() => readCache(getSession()).pack);
  const [checking, setChecking] = useState(false);

  useEffect(() => onSessionChange(() => setSession(getSession())), []);
  useEffect(() => { revalidate().catch(() => {}); }, []);

  const refresh = async () => {
    const s = getSession();
    if (!s) { setLifetime(false); setPack(false); writeCache(null, false); return; }
    setChecking(true);
    try {
      const me = await getMe(s.token, "camos");
      // Only the server's per-app answer counts. An older server (no `apps`) can't tell CamOS apart: no Premium.
      const lt = me.apps?.camos === true;
      const pk = me.pack === true;
      setLifetime(lt); setPack(pk);
      writeCache(s.user.id, lt, pk);
    } catch (e) {
      // Signed out on the server (token expired): the account store notices on revalidate; keep the last answer
      // for anything else (no network), so a Premium user isn't locked out on a train.
      if (e instanceof ApiError && e.code === "unauthenticated") { setLifetime(false); setPack(false); writeCache(null, false); }
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => { const c = readCache(session); setLifetime(c.lifetime); setPack(c.pack); refresh(); }, [session?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [session?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  return { session, lifetime, pack, checking, refresh, signOut: async () => { await signOut(); setLifetime(false); setPack(false); writeCache(null, false); } };
}

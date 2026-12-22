// Google Play's own update screen and rating card. The phone side is projects/gamepados/apps/kit-android/PlayKit.kt,
// added only to an app's Google Play build; everywhere else `window.PlayKitBridge` is missing and all of this does nothing.
import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { say, recall, remember } from "./host";
import "./kit.css";

type PlayBridge = { checkUpdate(): void; startUpdate(): void; requestReview(): void };
const play = (): PlayBridge | undefined => (window as any).PlayKitBridge;

/** "Update available" on the Home screen, only when GOOGLE PLAY says so for this phone. */
export function UpdateCard() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!play()) return;
    (window as any).__onPlayKitUpdate = (yes: boolean) => setAvailable(yes === true);
    const ask = () => { if (!document.hidden) try { play()?.checkUpdate(); } catch { /* old phone side */ } };
    ask();
    // Also picks an interrupted update up again when the person comes back.
    document.addEventListener("visibilitychange", ask);
    return () => { document.removeEventListener("visibilitychange", ask); delete (window as any).__onPlayKitUpdate; };
  }, []);
  if (!available) return null;
  return <div className="kit-card" data-testid="kit-update">
    <button type="button" className="kit-card-hit" onClick={() => { try { play()?.startUpdate(); } catch { /* the next check offers it again */ } }}>
      <Download size={22} aria-hidden="true" />
      <span><strong>{say("Update available")}</strong><small>{say("Tap to update from Google Play.")}</small></span>
    </button>
  </div>;
}

// ── When to ask for a rating: GamepadOS's pacing (FeatureIntroOverlay.tsx, owner 2026-11-02 / 12-07) ──
//   * only after something went WELL and the person ended it themselves (the app calls goodSession then);
//   * the first time after 20 minutes of use in total; later at least 15 sessions AND 3 days apart; 3 times at most.
// Never ask "do you like the app?" first: Google forbids sending only happy people to the card. Google also limits how
// often it really appears, and never says whether someone rated.
export const RATING = { firstMs: 20 * 60e3, goodMs: 3 * 60e3, gapSessions: 15, gapMs: 3 * 24 * 3600e3, max: 3 };
export type Pacing = { usedMs: number; since: number; asks: number; lastAt: number };
export const FRESH: Pacing = { usedMs: 0, since: 0, asks: 0, lastAt: 0 };
/** One finished session: the new counters, and whether to ask now. Pure. */
export function pace(p: Pacing, ms: number, now: number): { next: Pacing; ask: boolean } {
  const good = ms >= RATING.goodMs;
  const next = { ...p, usedMs: p.usedMs + Math.max(0, ms), since: p.since + (good ? 1 : 0) };
  const ask = good && p.asks < RATING.max
    && (p.asks === 0 ? next.usedMs >= RATING.firstMs : next.since >= RATING.gapSessions && now - p.lastAt >= RATING.gapMs);
  return { next: ask ? { ...next, since: 0, asks: p.asks + 1, lastAt: now } : next, ask };
}
/** Call when the person ends something that went well, with how long it lasted. May show Google's rating card. */
export function goodSession(ms: number): void {
  if (!play()) return;
  const { next, ask } = pace({ ...FRESH, ...recall<Partial<Pacing>>("rating", {}) }, ms, Date.now());
  remember("rating", next);
  if (ask) setTimeout(() => { try { play()?.requestReview(); } catch { /* old phone side */ } }, 900);   // after the screen has settled
}

// ─── "Watch an ad · +30 min" beside the play-time card (owner, 2026-11-02) ────
//
// The Play tab's play-time card ("YOUR PLAY TIME" / "YOUR MEMBERSHIP") now has the ad button right next to
// it, so a player who is low on time does not have to open the Plans tab to earn more. Same rules as the
// full button on the Plans tab (AdRewardButton): it only exists where ads exist and work, only while the
// player holds under the cap, never for Lifetime, and the server (or the phone, for a guest) does the crediting.
//
// Lives in its own file, not in AdRewardButton, because CalmShell imports it and AdRewardButton pulls in
// AppControl, which imports CalmShell: that would be an import loop.

import { useEffect, useState, useSyncExternalStore } from "react";
import { PlayCircle, Loader2 } from "lucide-react";
import { getSession, onSessionChange } from "../store/account";
import { getBillingState, onBillingChange, refresh } from "../store/billing";
import { adCapReached, adCooldownLeft, canShowAdButton, getAdState, onAdChange, watchAd } from "../store/rewardedAd";
import { adsSupported, preloadRewardedAd } from "../platform/native";
import { getAppConfig, onAppConfigChange, ruleWords } from "../store/appConfig";

/** Whole seconds left before the next ad may be requested (0 = ready); ticks once a second only while waiting. */
export function useAdCooldownSeconds(): number {
  useSyncExternalStore(onAdChange, getAdState, getAdState);          // a new request starts a new wait
  const [, tick] = useState(0);
  const left = Math.ceil(adCooldownLeft() / 1000);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => tick((n) => n + 1), 1000 - (Date.now() % 1000) + 5);
    return () => window.clearTimeout(id);
  });
  return left;
}

/** The button. Renders nothing when there is nothing to watch for. */
export function AdRewardChip() {
  const ad = useSyncExternalStore(onAdChange, getAdState, getAdState);
  const billing = useSyncExternalStore(onBillingChange, getBillingState, getBillingState);
  const session = useSyncExternalStore(onSessionChange, getSession, getSession);
  const cfg = useSyncExternalStore(onAppConfigChange, getAppConfig, getAppConfig);
  const words = ruleWords();
  const usable = adsSupported() && cfg.ads.available;

  // Warm an ad so the tap is instant (the Plans tab does the same for its button), but only for a player who gets the
  // button: a Lifetime player's phone has no reason to load the ad network at all (2026-12-23).
  const offered = usable && canShowAdButton();
  const idle = ad.phase === "idle";   // re-warm after each ad, so back-to-back ads are instant too
  useEffect(() => { if (offered && idle) preloadRewardedAd(); }, [offered, idle]);
  // A signed-in player's plan is only known once /billing/me has been read; the Play tab never reads it
  // on its own, so ask once, or the button could never appear for them.
  useEffect(() => {
    if (usable && session && !billing.entitlement && billing.status !== "loading") void refresh();
  }, [usable, session]);                                       // eslint-disable-line react-hooks/exhaustive-deps

  const wait = useAdCooldownSeconds();
  if (!offered) return null;
  const busy = ad.phase === "loading" || ad.phase === "crediting";
  const waiting = !busy && wait > 0;
  return (
    <button type="button" className="calm-ad-chip" data-testid="watch-ad-chip" disabled={busy || waiting}
      data-waiting={waiting ? "1" : undefined}
      onClick={() => { watchAd(); }} aria-label={`Watch an ad for ${words.reward} more play time`}>
      {busy ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <PlayCircle size={20} aria-hidden="true" />}
      <span className="calm-ad-chip-main">{busy ? "Loading…" : waiting ? `Try again in ${wait} s` : "Watch an ad"}</span>
      <span className="calm-ad-chip-sub">+{words.rewardShort}</span>
    </button>
  );
}

/** What the last ad did ("+30 minutes added", or why not), under the card. Only while there is something to say. */
export function AdRewardStatus() {
  const ad = useSyncExternalStore(onAdChange, getAdState, getAdState);
  // Read so the small note below appears and disappears with the plan, the sign-in and the portal's ads switch.
  useSyncExternalStore(onBillingChange, getBillingState, getBillingState);
  useSyncExternalStore(onSessionChange, getSession, getSession);
  const cfg = useSyncExternalStore(onAppConfigChange, getAppConfig, getAppConfig);
  if (ad.phase === "done" || ad.phase === "error") return (
    <p role="status" className="calm-ad-status" data-phase={ad.phase} data-testid="watch-ad-status">{ad.message}</p>
  );
  // The rule, in small text (owner, 2026-11-10): ads can be watched only while play time is below the cap.
  // 2026-12-07 (owner's plan): shown only once the player is AT the cap or above it (the button is hidden then and the
  // note says why), not while the button is there; never to an unlimited player, and not while ads are switched off.
  if (!adsSupported() || !cfg.ads.available || !adCapReached()) return null;
  return <p className="calm-ad-note" data-testid="ad-cap-note">Ads are available when your play time is below {ruleWords().cap}.</p>;
}

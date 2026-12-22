// The Tester button on the Play page (Google Play build only, owner's plan 2026-12-07), beside Rate and Feedback.
//   Not in yet           "Join as a tester"  -> starts the question again (TesterFlow)
//   In, or asked as guest "Tester status"     -> a panel that grows out of the button and opens under the row (it no
//                                               longer covers the play-time card), with a pointer at the button,
//                                               the status and, once Added, the Play button.
// A guest sees "Request received" only: the status itself is shown only for a signed-in account.

import React, { useEffect, useRef, useState } from "react";
import { FlaskConical } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EXIT, FADE, SPRING, popupIn } from "../motion";
import { t } from "../i18n";
import { openUrl } from "../platform/native";
import { requestSignIn } from "../store/navIntent";
import { getSession } from "../store/account";
import { refreshTester, statusButtonLabel, useTester } from "../store/testers";
import { startTesterFlow } from "./TesterFlow";
import { useOverlayFocus } from "./useOverlayFocus";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

/** Open the status panel from elsewhere (the notification's "Tester status" button). */
export function openTesterStatus(): void { window.dispatchEvent(new Event("gamepados:tester-status")); }

/** `column`: its place in the round-button grid (RateFeedbackRow). `from`: the button's centre across the row, where the
 *  panel's pointer sits and where it grows from. */
export function TesterStatusButton({ column, from }: { column: number; from: string }) {
  const tester = useTester();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const label = statusButtonLabel(tester);

  const show = () => { void refreshTester(); setOpen(true); };
  const press = () => {
    if (label === "Join as a tester") { startTesterFlow(); return; }
    if (open) setOpen(false); else show();
  };
  useEffect(() => {
    const go = () => { if (statusButtonLabel(tester) === "Join as a tester") startTesterFlow(); else show(); };
    window.addEventListener("gamepados:tester-status", go);
    return () => window.removeEventListener("gamepados:tester-status", go);
  }, [tester.me, tester.guest]);
  // A tap anywhere else folds the panel back.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!row.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);
  useOverlayFocus(open, panel, () => setOpen(false));
  // It opens under the row, at the end of the Play page: bring it fully into view on a short screen.
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => panel.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }), 140);
    return () => window.clearTimeout(id);
  }, [open, reduced]);

  const me = tester.me;
  const signedIn = !!getSession();
  let body: React.ReactNode;
  if (!signedIn) {
    body = <>
      <h3>{t("Request received")}</h3>
      <p>{t("To see your status, sign in with the same email you gave.")}</p>
      <button type="button" className="calm-tissue-btn" onClick={() => { setOpen(false); requestSignIn(); }}>{t("Sign in")}</button>
    </>;
  } else if (!me) {
    body = <h3>{tester.failed ? t("Couldn't load your status") : t("Checking…")}</h3>;
  } else if (!me.joined) {
    body = <>
      <h3>{t("Not a tester yet")}</h3>
      <p>{t("Join the beta and get free time. Slots are limited.")}</p>
      <button type="button" className="calm-tissue-btn" onClick={() => { setOpen(false); startTesterFlow(); }}>{t("Join as a tester")}</button>
    </>;
  } else if (me.status !== "added") {
    body = <>
      <h3>{t("You are on the list")}</h3>
      <p>{t("Google account for Play:")} <strong>{me.playEmail || me.email}</strong></p>
      <p>{t("We add testers as slots free up.")}</p>
    </>;
  } else {
    body = <>
      <h3>{t("You are a tester")}</h3>
      <p>{t("Google account for Play:")} <strong>{me.playEmail || me.email}</strong></p>
      {me.premiumUntil && <p>{t("CamOS Premium is free for you until 31 December.")}</p>}
      {me.offer.state === "active" && <p>{t("Unlimited GamepadOS until {time}.", { time: when(me.offer.endsAt) })}</p>}
      {me.offer.state === "expired" && <p>{t("Your 3 days of unlimited playtime have ended.")}</p>}
      {me.playLink && <button type="button" className="calm-tissue-btn" data-testid="tester-play-button" onClick={() => openUrl(me.playLink!)}>{t("Open in the Play Store")}</button>}
      {me.offer.state === "available" && <button type="button" className="calm-tissue-btn" data-quiet={me.playLink ? "true" : undefined} data-testid="tester-activate-button"
        onClick={() => { setOpen(false); startTesterFlow(); }}>{t("Activate your 3 days")}</button>}
    </>;
  }

  // Redone 2026-12-07 on the app's motion rules (motion.ts): it grows out of the button like the editor's "+" popup —
  // scale and fade from the button's own point, on the critically damped SPRING (no overshoot, no bounce), and folds
  // back into it on the quicker EXIT curve. Its text arrives a beat later, so the card is never seen half-filled.
  const grow = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: FADE }, exit: { opacity: 0, transition: EXIT } }
    : { ...popupIn, transition: SPRING };

  return <div className="calm-tester-cell" ref={row} data-testid="tester-row">
    <button type="button" className="calm-round-btn" onClick={press} data-testid="tester-button" aria-expanded={label === "Tester status" ? open : undefined}
      data-open={open ? "true" : undefined} style={{ gridColumn: column }}>
      <span className="calm-round-icon" aria-hidden="true"><FlaskConical size={18} /></span>
      <span className="calm-round-label">{t(label)}</span>
    </button>
    <AnimatePresence>
      {open && <motion.div key="tissue" ref={panel} className="calm-tissue" role="dialog" aria-label={t("Tester status")} data-testid="tester-panel"
        style={{ "--from": from } as React.CSSProperties} {...grow}>
        <motion.div initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1, transition: { delay: reduced ? 0 : 0.06, duration: 0.16 } }}>{body}</motion.div>
      </motion.div>}
    </AnimatePresence>
  </div>;
}

// The tester screens of the Google Play build (owner's plan, 2026-12-07). One pop-up that moves between steps:
//
//   signed out, first launch      invite  ──Sign in──> (sign-in page) ──> prompt
//                                         └─Continue as guest──> guest-email ──> guest-confirm ──> received
//   signed in, not a tester yet   prompt  ──Yes / another Gmail──> waiting
//   Added, 3 days not started     activate ──Activate──> activated        (Later / Back: comes again on the next open)
//
// What it never does: show a guest anything but "request received" (the server says nothing else to a guest), mention
// how many Play slots exist, or start the 3 days by itself. The rules for what appears at start-up are the pure
// function startupStep (store/testers.ts); this file is the screens and their buttons.

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Beaker, Check, Gift, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FADE, SPRING_SNAP } from "../motion";
import { Sheet, SheetIcon, PrimaryButton, QuietButton } from "./SheetParts";
import { useOverlayFocus } from "./useOverlayFocus";
import { requestSignIn } from "../store/navIntent";
import { getSession, onSessionChange } from "../store/account";
import {
  activateOffer, activateShownThisOpen, getTesterState, isGmail, joinAsGuest, joinSignedIn, markActivateShown, markPrompted,
  promptedBefore, refreshTester, startupStep, useTester,
} from "../store/testers";
import { ApiError } from "../api/account";
import { t } from "../i18n";

export type TesterStep = null | "invite" | "guest-email" | "guest-confirm" | "received" | "prompt" | "prompt-email" | "waiting" | "activate" | "activated";

const INK = "var(--calm-ink)";
const MUTED = "var(--calm-muted)";
const ACCENT = "var(--calm-accent)";
const START_DELAY_MS = 1600;           // after the splash has lifted and the dashboard has settled
const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
/** Set by the invite's "Sign in": the first sign-in within this window carries on into the tester question. */
let signInPendingAt = 0;

/** Asks the flow to start again (the Tester button when the player is not in yet). */
export function startTesterFlow(): void { window.dispatchEvent(new Event("gamepados:tester-join")); }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

function Title({ children }: { children: React.ReactNode }) {
  return <h2 data-testid="tester-title" style={{ fontSize: 20, fontWeight: 600, margin: "0 0 10px", padding: "0 34px", textAlign: "center", color: INK, fontFamily: "var(--calm-display, var(--calm-body))" }}>{children}</h2>;
}
function Body({ children, small }: { children: React.ReactNode; small?: boolean }) {
  return <p style={{ fontSize: small ? 13 : 15, lineHeight: 1.55, color: small ? MUTED : INK, margin: small ? "10px 0 0" : "0 0 4px", textAlign: "center" }}>{children}</p>;
}
function Actions({ children }: { children: React.ReactNode }) {
  return <div style={{ marginTop: 18 }}>{children}</div>;
}

export function TesterFlow({ active }: { active: boolean }) {
  const tester = useTester();
  const reduced = useReducedMotion();
  const session = useSyncExternalStore(onSessionChange, getSession, getSession);
  const [step, setStep] = useState<TesterStep>(null);
  const [typed, setTyped] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [endsAt, setEndsAt] = useState<string | null>(null);
  const decided = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  const open = step !== null;

  const readVp = () => { const vv = window.visualViewport; return { top: vv ? Math.round(vv.offsetTop) : 0, height: vv ? Math.round(vv.height) : window.innerHeight }; };
  const [vp, setVp] = useState(readVp);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return;
    const on = () => setVp(readVp());
    on(); vv.addEventListener("resize", on); vv.addEventListener("scroll", on);
    return () => { vv.removeEventListener("resize", on); vv.removeEventListener("scroll", on); };
  }, [open]);

  function show(next: Exclude<TesterStep, null>) {
    setError(""); setBusy(false);
    if (next === "invite" || next === "prompt") markPrompted();        // asked: the first-launch question is not repeated
    if (next === "activate") markActivateShown();                      // asked on this open: Later waits for the next one
    setStep(next);
  }
  const close = () => { setStep(null); setTyped(""); setAgain(""); setError(""); setBusy(false); };

  // 1. At start-up: Activate first, then (first launch of this version only) the invitation or the question.
  useEffect(() => {
    if (!__PLAY__ || !active || open || decided.current) return;
    if (session && !tester.me && !tester.failed) return;                 // the account's status is still loading: decide when it has
    const next = startupStep({ play: true, signedIn: !!session, me: tester.me, guest: !!tester.guest, prompted: promptedBefore(), activateShown: activateShownThisOpen() });
    decided.current = true;
    if (!next) return;
    const timer = window.setTimeout(() => show(next), START_DELAY_MS);
    return () => { window.clearTimeout(timer); decided.current = false; };
  }, [active, open, session, tester.me, tester.failed, tester.guest]);

  // 2. The Tester button ("Join as a tester"): start the question again, whatever happened before.
  useEffect(() => {
    if (!__PLAY__) return;
    const go = async () => {
      if (!getSession()) { show("invite"); return; }
      await refreshTester();
      const me = getTesterState().me;
      if (me?.offer.state === "available") show("activate");
      else if (me && !me.joined) show("prompt");
      else show("waiting");
    };
    window.addEventListener("gamepados:tester-join", go);
    return () => window.removeEventListener("gamepados:tester-join", go);
  }, []);

  // 3. Signed in from the invitation: carry on into the question (or the Activate card for someone already Added).
  useEffect(() => {
    if (!__PLAY__) return;
    return onSessionChange(async () => {
      if (!getSession() || !signInPendingAt || Date.now() - signInPendingAt > SIGN_IN_WINDOW_MS) return;
      signInPendingAt = 0;
      await refreshTester();
      const me = getTesterState().me;
      if (!me) return;
      if (me.offer.state === "available") show("activate");
      else if (!me.joined) show("prompt");
    });
  }, []);

  const dismiss = () => close();
  useOverlayFocus(open, ref, dismiss);

  // ── What each button does ──
  const fail = (e: unknown) => { setError(e instanceof ApiError ? e.message : t("Something went wrong. Try again.")); setBusy(false); };

  async function sendSignedIn(playEmail?: string) {
    if (busy) return;
    if (playEmail !== undefined && !isGmail(playEmail)) { setError(t("Please give a Google account for testing in Play Store.")); return; }
    setBusy(true); setError("");
    try { await joinSignedIn(playEmail); show("waiting"); } catch (e) { fail(e); }
  }
  function guestNext() {
    if (!isGmail(typed)) { setError(t("Please give a Google account for testing in Play Store.")); return; }
    setError(""); setAgain(""); setStep("guest-confirm");
  }
  async function guestSend() {
    if (busy) return;
    if (again.trim().toLowerCase() !== typed.trim().toLowerCase()) { setError(t("The two emails are not the same.")); return; }
    setBusy(true); setError("");
    try { await joinAsGuest(typed, again); show("received"); } catch (e) { fail(e); }
  }
  async function activateNow() {
    if (busy) return;
    setBusy(true); setError("");
    try { const offer = await activateOffer(); setEndsAt(offer.endsAt); show("activated"); } catch (e) { fail(e); }
  }
  function signInFromInvite() {
    signInPendingAt = Date.now();
    close();
    requestSignIn();
  }

  const accountEmail = tester.me?.email || session?.user.email || "";
  const accountIsGmail = isGmail(accountEmail);

  const Close = <button type="button" aria-label={t("Close")} data-testid="tester-close" onClick={dismiss}
    style={{ position: "absolute", top: 8, right: 8, width: 44, height: 44, display: "grid", placeItems: "center", background: "none", border: "none", color: MUTED, padding: 0 }}>
    <X size={18} aria-hidden="true" /></button>;
  const Err = error ? <p role="alert" data-testid="tester-error" style={{ margin: "10px 0 0", fontSize: 13.5, color: "var(--calm-error, #ffaba6)", textAlign: "center" }}>{error}</p> : null;
  const Field = (value: string, set: (v: string) => void, onEnter: () => void, label: string) =>
    <input className="calm-lay-input" data-testid="tester-input" aria-label={label} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off"
      value={value} placeholder="name@gmail.com" onChange={(e) => { set(e.target.value); setError(""); }}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter(); } }} style={{ width: "100%", marginTop: 14 }} />;

  return <Sheet open={open} onClose={dismiss} label={t("Tester program")} z={2100} fit={vp}>
    <div ref={ref} data-testid="tester-flow" data-step={step ?? ""} style={{ position: "relative" }}>
      {/* Moving from one step to the next (2026-12-07): the old step fades out quickly, the new one settles in with a
          small scale on the quick spring (motion.ts), so the card never jumps from one text to another. */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div key={step ?? "none"} initial={reduced ? { opacity: 0 } : { opacity: 0, transform: "scale(0.97)" }} animate={{ opacity: 1, transform: "scale(1)", transitionEnd: { transform: "none" }, transition: reduced ? FADE : SPRING_SNAP }}
        exit={{ opacity: 0, transition: { duration: 0.1, ease: [0.4, 0, 1, 1] } }}>
      {step === "invite" && <>
        <SheetIcon><Beaker size={26} aria-hidden="true" /></SheetIcon>
        <Title>{t("Join our testers")}</Title>
        <Body>{t("Sign in and join the beta. Once you're added, you get 3 days of unlimited playtime and free CamOS Premium until 31 December.")}</Body>
        <Body small>{t("Testers try beta versions of new apps from Anekbit Labs, with Premium features. Slots are limited.")}</Body>
        <Actions>
          <PrimaryButton onClick={signInFromInvite}>{t("Sign in")}</PrimaryButton>
          <QuietButton onClick={() => show("guest-email")}>{t("Continue as guest")}</QuietButton>
        </Actions>
      </>}

      {step === "guest-email" && <>
        <Title>{t("Your Google account")}</Title>
        <Body>{t("Which Google account (Gmail) do you use in the Play Store? We add it to the tester list.")}</Body>
        {Field(typed, setTyped, guestNext, t("Gmail address"))}
        {Err}
        <Actions><PrimaryButton onClick={guestNext}>{t("Next")}</PrimaryButton></Actions>
      </>}

      {step === "guest-confirm" && <>
        <Title>{t("Confirm the email")}</Title>
        <Body>{t("Type it once more to be sure it is right:")}</Body>
        <p data-testid="tester-typed" style={{ margin: "8px 0 0", textAlign: "center", fontWeight: 600, color: ACCENT, wordBreak: "break-all" }}>{typed.trim()}</p>
        {Field(again, setAgain, guestSend, t("Confirm the Gmail address"))}
        {Err}
        <Actions>
          <PrimaryButton onClick={guestSend} disabled={busy}>{busy ? t("Sending…") : t("Send request")}</PrimaryButton>
          <QuietButton onClick={() => { setError(""); setStep("guest-email"); }}>{t("Change email")}</QuietButton>
        </Actions>
      </>}

      {step === "received" && <>
        <SheetIcon><Check size={26} aria-hidden="true" /></SheetIcon>
        <Title>{t("Request received")}</Title>
        <Body>{t("Thank you. We add testers as slots free up. To see your status, sign in with the same email.")}</Body>
        <Actions><PrimaryButton onClick={close}>{t("Done")}</PrimaryButton></Actions>
      </>}

      {step === "prompt" && <>
        <SheetIcon><Beaker size={26} aria-hidden="true" /></SheetIcon>
        <Title>{t("Become a tester")}</Title>
        <Body>{t("A tester installs beta versions of new apps from Anekbit Labs, with Premium features. Slots are limited.")}</Body>
        {accountIsGmail
          ? <>
              <Body small>{t("Use {email} for testing in the Play Store?", { email: accountEmail })}</Body>
              {Err}
              <Actions>
                <PrimaryButton onClick={() => sendSignedIn()} disabled={busy}>{busy ? t("Sending…") : t("Yes")}</PrimaryButton>
                <QuietButton onClick={() => { setTyped(""); setError(""); setStep("prompt-email"); }}>{t("Use another email")}</QuietButton>
              </Actions>
            </>
          : <>
              <Body small>{t("Please give a Google account for testing in Play Store.")}</Body>
              {Field(typed, setTyped, () => sendSignedIn(typed), t("Gmail address"))}
              {Err}
              <Actions><PrimaryButton onClick={() => sendSignedIn(typed)} disabled={busy}>{busy ? t("Sending…") : t("Send")}</PrimaryButton></Actions>
            </>}
      </>}

      {step === "prompt-email" && <>
        <Title>{t("Your Google account")}</Title>
        <Body>{t("Which Google account (Gmail) do you use in the Play Store? We add it to the tester list.")}</Body>
        {Field(typed, setTyped, () => sendSignedIn(typed), t("Gmail address"))}
        {Err}
        <Actions><PrimaryButton onClick={() => sendSignedIn(typed)} disabled={busy}>{busy ? t("Sending…") : t("Send")}</PrimaryButton></Actions>
      </>}

      {step === "waiting" && <>
        <SheetIcon><Check size={26} aria-hidden="true" /></SheetIcon>
        <Title>{tester.me?.status === "added" ? t("You are a tester") : t("You are on the list")}</Title>
        <Body>{tester.me?.status === "added"
          ? t("Open Tester status on the Play page to get the Play link.")
          : t("We add testers as slots free up. Open Tester status on the Play page any time to see where you are.")}</Body>
        <Actions><PrimaryButton onClick={close}>{t("Done")}</PrimaryButton></Actions>
      </>}

      {step === "activate" && <>
        <SheetIcon><Gift size={26} aria-hidden="true" /></SheetIcon>
        <Title>{t("You got 3 days unlimited")}</Title>
        <Body>{t("You are a tester now. Tap Activate to start 3 days of unlimited GamepadOS playtime. The 3 days start the moment you tap, and it works once.")}</Body>
        <Body small>{t("CamOS Premium is free for you until 31 December.")}</Body>
        {Err}
        <Actions>
          <PrimaryButton onClick={activateNow} disabled={busy}>{busy ? t("Starting…") : t("Activate")}</PrimaryButton>
          <QuietButton onClick={close}>{t("Later")}</QuietButton>
        </Actions>
      </>}

      {step === "activated" && <>
        <SheetIcon><Check size={26} aria-hidden="true" /></SheetIcon>
        <Title>{t("Unlimited is on")}</Title>
        {endsAt && <Body>{t("Enjoy GamepadOS without limits until {time}.", { time: when(endsAt) })}</Body>}
        <Actions><PrimaryButton onClick={close}>{t("Continue")}</PrimaryButton></Actions>
      </>}
      </motion.div>
      </AnimatePresence>
      {/* Last in the page order so the first thing focused is the main button, not the X (it sits at the top corner). */}
      {Close}
    </div>
  </Sheet>;
}

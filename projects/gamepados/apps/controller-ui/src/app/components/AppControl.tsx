// ─── What the server says the app should show (store/appConfig.ts) ──────────
//
//   AdsDownNote      the plans-screen message while rewarded ads are switched off
//   FreeTimeButton   guests only, while ads are off: tap → server → time on the phone
//   NoticeBell       the bell in the top bar: a dot for a new notification, tap for the whole text
//   KillScreen       this build was switched off: a full-screen lock with an update button
//
// Everything that pops up is a Sheet: rendered into <body> (so it sits above the controller
// and any transformed container), frosted see-through backdrop, one card in the middle.

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AlertTriangle, Gift, Loader2, RefreshCw } from "lucide-react";
import { Sheet, PrimaryButton, QuietButton, SheetIcon } from "./SheetParts";
import { NotificationsBell } from "./NotificationsBell";
import type { AppNote } from "../store/notifications";
import { API_ORIGIN } from "../api/account";
import { getAppConfig, minutesShort, minutesText, onAppConfigChange, refreshAppConfig, type NoticeAction } from "../store/appConfig";
import { getSession, onSessionChange } from "../store/account";
import { guestTrial } from "../store/guestTrial";
import { announceExtraTime } from "../store/rewardedAd";
import { requestSignIn } from "../store/navIntent";
import { adNetwork, getAppInfo, nativeCreditGuestFreeTime, openUrl } from "../platform/native";
import { getInstallId } from "../feedback";
import { KEYS, readString } from "../store/storage";
import { useLang } from "../../kit/i18n";

// Theme tokens (styles/calm-shell.css). Sheets render into <body>, so Sheet wraps them in a
// .gp-shell element: these resolve exactly as on the page.
const ACCENT = "var(--calm-accent)";
const MUTED = "var(--calm-muted)";
const GOOD = "var(--calm-good)";
const DANGER = "var(--calm-error)";
const CARD_BG = "var(--calm-surface)";
const CARD_LINE = "var(--calm-line)";
const INK = "var(--calm-ink)";
const SOFT = "var(--calm-muted)";

const useConfig = () => useSyncExternalStore(onAppConfigChange, getAppConfig, getAppConfig);
const useSession = () => useSyncExternalStore(onSessionChange, getSession, getSession);


// ── Plans screens: why ads are off ──────────────────────────────────────────

export function AdsDownNote() {
  const cfg = useConfig();
  if (cfg.ads.available || !cfg.ads.message) return null;
  return <div role="status" data-testid="ads-down-note" style={{
    display: "flex", gap: 10, alignItems: "flex-start", padding: "11px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.5,
    background: "var(--calm-warning-bg)", color: INK,
  }}>
    <AlertTriangle size={16} aria-hidden="true" style={{ flex: "none", marginTop: 2, color: "var(--calm-warning)" }} />
    <span>{cfg.ads.message}</span>
  </div>;
}

// ── The ad button while ads are off: visible, never tappable ───────────────

export function DisabledAdButton({ rewardSeconds }: { rewardSeconds: number }) {
  return <button disabled data-testid="watch-ad-button-disabled" aria-disabled="true"
    className="w-full rounded-xl text-sm font-semibold flex flex-col items-center justify-center"
    style={{
      padding: "10px 8px", minHeight: 58, cursor: "not-allowed", opacity: 0.75,
      background: "var(--calm-soft)", border: `1px dashed ${CARD_LINE}`, color: MUTED,
    }}>
    <span>Watch an ad</span>
    <small style={{ fontSize: 11, fontWeight: 500, marginTop: 2 }}>+{minutesShort(rewardSeconds)} · not working now</small>
  </button>;
}

// ── "Get free time" (guests, while ads are off) ─────────────────────────────

type Phase = "idle" | "loading" | "done" | "error";

export function FreeTimeButton({ onSignIn }: { onSignIn?: () => void }) {
  const cfg = useConfig();
  const session = useSession();
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [tapsLeft, setTapsLeft] = useState<number | null>(null);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    // The phone's clock moves while this is on screen; re-read it so the button opens on time.
    const t = window.setInterval(() => setTick((n) => n + 1), 15000);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); clearInterval(t); };
  }, []);

  const ft = cfg.guest.freeTime;
  if (session || !ft.enabled) return null;
  const remaining = guestTrial().remainingSeconds;
  const tooMuch = remaining >= ft.belowSeconds;
  const disabled = tooMuch || !online || phase === "loading";

  const close = () => { setPhase("idle"); setMessage(""); };
  const signIn = () => { close(); if (onSignIn) onSignIn(); else requestSignIn(); };

  async function claim() {
    if (disabled) return;
    setPhase("loading"); setMessage(""); setTapsLeft(null);
    try {
      const info = getAppInfo();
      const res = await fetch(`${API_ORIGIN}/api/guest/free-time`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installId: getInstallId(), channel: info.channel || "direct", versionCode: info.build || 0, network: adNetwork() || undefined }),
      });
      const json = await res.json().catch(() => ({} as any));
      if (!res.ok || json.success !== true) {
        if (json.code === "closed") void refreshAppConfig();   // ads are back: the button goes away
        if (json.code === "limit") setTapsLeft(0);
        setMessage(json.error || "Couldn't add free time. Try again in a moment.");
        setPhase("error");
        return;
      }
      const r = nativeCreditGuestFreeTime(Number(json.seconds) || ft.seconds, ft.belowSeconds);
      if (!r) { setMessage("This version of the app can't add free time. Update to the latest version."); setPhase("error"); return; }
      if (!r.credited) {
        setMessage(`You already have ${minutesText(ft.belowSeconds)} or more. Free time opens again when you're under that.`);
        setPhase("error");
        return;
      }
      setTapsLeft(typeof json.tapsLeft === "number" ? json.tapsLeft : null);
      // Same listeners as an ad: the out-of-time screen restarts play, plans re-read the clock.
      announceExtraTime(`+${minutesText(Number(json.seconds) || ft.seconds)} added.`);
      setPhase("done");
    } catch {
      setMessage("You need an internet connection to get free time.");
      setPhase("error");
    }
  }

  return <>
    <button data-testid="free-time-button" onClick={() => { void claim(); }} disabled={disabled}
      className="w-full rounded-xl text-sm font-semibold flex flex-col items-center justify-center"
      style={{
        padding: "10px 8px", minHeight: 58, opacity: disabled ? 0.5 : 1,
        background: "var(--calm-good-bg)", border: "1px solid var(--calm-good)", color: GOOD,
      }}>
      <span className="flex items-center gap-1.5">{phase === "loading" ? <Loader2 size={15} className="animate-spin" /> : <Gift size={15} />} Get free time</span>
      <small style={{ fontSize: 11, fontWeight: 500, marginTop: 2 }}>
        {!online ? "Needs internet" : tooMuch ? `Opens under ${minutesShort(ft.belowSeconds)} left` : `+${minutesShort(ft.seconds)} · ${ft.perDay} a day`}
      </small>
    </button>

    <Sheet open={phase !== "idle"} onClose={phase === "loading" ? undefined : close} label={ft.title}>
      <SheetIcon tint="var(--calm-good-bg)" color={GOOD}>{phase === "loading" ? <Loader2 size={22} className="animate-spin" /> : <Gift size={22} />}</SheetIcon>
      <h2 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.25, fontFamily: "var(--calm-display, system-ui, sans-serif)" }}>{ft.title}</h2>
      <p style={{ fontSize: 13.5, lineHeight: 1.55, color: SOFT, marginTop: 8 }}>{ft.body}</p>
      <div role="status" style={{
        marginTop: 14, padding: "11px 13px", borderRadius: 12, fontSize: 13.5, lineHeight: 1.45,
        background: phase === "error" ? "var(--calm-soft)" : phase === "done" ? "var(--calm-good-bg)" : "var(--calm-soft)",
        color: phase === "error" ? DANGER : phase === "done" ? GOOD : SOFT,
      }}>
        {phase === "loading" && "Adding your free time…"}
        {phase === "done" && <>
          <b>{`+${minutesText(ft.seconds)} added.`}</b>
          {tapsLeft !== null && <> {tapsLeft === 0 ? "That was today's last free-time tap." : `${tapsLeft} free-time tap${tapsLeft === 1 ? "" : "s"} left today.`}</>}
        </>}
        {phase === "error" && message}
      </div>
      <div style={{ marginTop: 16 }}>
        <PrimaryButton onClick={signIn} disabled={phase === "loading"}>Sign in for unlimited time</PrimaryButton>
        {phase !== "loading" && <QuietButton onClick={close}>{phase === "done" ? "Continue playing" : "Close"}</QuietButton>}
      </div>
    </Sheet>
  </>;
}

// ── The notification bell in the top bar (2026-11-08) ──────────────────────
// Sits beside the account button, the same size. A dot shows while there is a notification the player
// has not opened; tapping opens it. Since 2.2 (2026-12-01) it is a list (NotificationsBell.tsx, shared with
// CamOS): pinned ones stay, the others the player can clear. Each may have ONE button (NoticeAction): the
// dashboard decides what each destination does.

export function NoticeBell({ onAction }: { onAction: (action: NoticeAction) => void }) {
  const cfg = useConfig();
  const { lang } = useLang();
  // 2.2 (2026-12-01): the list (several at once, pinned or clearable). The single notice older builds read is
  // shown too when it isn't already in the list (a notice set the old way); the one opened before 2.2 stays seen.
  const notes = useMemo<AppNote[]>(() => {
    const list = cfg.notifications;
    const n = cfg.notice;
    return n && !list.some((x) => x.id === n.id) ? [...list, { ...n, pinned: false }] : list;
  }, [cfg.notifications, cfg.notice]);
  const alsoSeen = useMemo(() => { const id = readString(KEYS.noticeSeen, ""); return id ? [id] : []; }, []);
  return <NotificationsBell notes={notes} brand="GamepadOS" prefix="gp" lang={lang} onAction={onAction} openLink={openUrl} alsoSeen={alsoSeen} />;
}

// ── Kill switch: this build is switched off ─────────────────────────────────

const STORE_NAMES: Record<string, string> = {
  playstore: "Google Play", uptodown: "Uptodown", aptoide: "Aptoide", amazonstore: "Amazon Appstore",
  indusstore: "Indus Appstore", apkpure: "APKPure",
};

export function KillScreen() {
  const cfg = useConfig();
  const kill = cfg.kill;
  useEffect(() => {
    if (!kill) return;
    // Nothing must reach the PC from a switched-off build, whatever screen was open.
    try { (window as any).AndroidBridge?.setInputStreaming?.(false); } catch { /* old bridge */ }
  }, [kill]);
  if (!kill) return null;
  const info = getAppInfo();
  const store = STORE_NAMES[info.channel];
  return <Sheet open label="Update required" z={2147483000}>
    <div data-testid="kill-screen" style={{ textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "center" }}>
        <SheetIcon><RefreshCw size={22} /></SheetIcon>
      </div>
      <h2 style={{ fontSize: 20, fontWeight: 700, fontFamily: "var(--calm-display, system-ui, sans-serif)" }}>Update GamepadOS</h2>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: SOFT, marginTop: 10 }}>{kill.message}</p>
      <div style={{ marginTop: 20 }}>
        <PrimaryButton onClick={() => openUrl(kill.storeUrl)}>{store ? `Update on ${store}` : "Download the update"}</PrimaryButton>
      </div>
      {info.version && <p style={{ fontSize: 11.5, color: SOFT, opacity: 0.75, marginTop: 12 }}>{`You have version ${info.version}.`}</p>}
    </div>
  </Sheet>;
}

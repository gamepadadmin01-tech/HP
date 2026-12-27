import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Camera, Check, ChevronRight, Crown, Download, Globe, Flashlight, FlashlightOff, Info, Lock, Monitor, Moon,
  MonitorSmartphone, Palette, Play, QrCode, RefreshCw, ScanLine, Settings as SettingsIcon, SlidersHorizontal, Smartphone, Sparkles, RectangleHorizontal, RectangleVertical,
  Square, Sun, SwitchCamera, Thermometer, Timer, Usb, UserRound, Video, Wifi, X, ShieldCheck, Circle, FolderOpen, HardDrive,
} from "lucide-react";
import { ChoiceBar, Collapse, SwapIn } from "../app/components/Motion";
import { ShellMotion } from "../app/components/ShellMotion";
import { ShellScreenTransition } from "../app/components/ShellScreenTransition";
import { CalmSwitch } from "../app/components/CalmSettings";
import { FADE, SPRING, backdropIn, cardIn, toastUpIn } from "../app/motion";
import { AccountAuth } from "../app/components/AccountAuth";
import { DeleteAccountRow } from "../app/components/TabAccount";
import { useAccount, type Account } from "./useAccount";
import { verifyGoogle, createRazorpayOrder, verifyRazorpay, type PlanCode } from "../app/api/billing";
import { getSession } from "../app/store/account";
import { govern, startGov, saverMask, SAVER_BIT, type Gov, type HeatRule } from "./heat";
import { NotificationsBell } from "../app/components/NotificationsBell";
import { closeTopOverlay } from "../app/components/useOverlayFocus";
import { SeeWhy } from "../app/components/CalmShell";
import type { NoticeAction } from "../app/store/notifications";
import { LANGS, languagesOn, portalLang, useLang } from "./i18n";
import { LanguageList } from "../kit/i18n/LanguageList";
import { Banners, TesterCards, UpdateCard, goodSession, useServer } from "../kit";

// ─── CamOS ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Phone as a webcam for Windows, built from GamepadOS's OWN pieces (shell, tabs, settings rows, plan cards, Connect
// screen, QR scanner, motion presets). Owner, 2026-11-21:
//   • two sections only: Camera (home) and Settings, and Settings holds EVERY camera setting
//   • home has "Watch an ad → 1080p HD for 45 minutes"; Premium lives in Settings
//   • Premium = HD always + no watermark + special filters (colour looks, face smoothing, low-light boost, blur)
//   • the app turns with the phone before Start; after Start the picture follows the chosen settings
// Native side: projects/camos/apps/android (window.CamOSBridge). PC side: Gamepad Server's camera module (port 7780).

type Bridge = {
  startScan(): void; stopScan(): void;
  /** Play builds only (CamBilling.kt): opens Google Play's sheet for camos_lifetime; the answer comes back through
   *  window.camosOnPurchase. `userId` stamps the purchase with this account (as GamepadOS does). */
  startPlayPurchase?(userId: string): void;
  /** Ask Google Play for anything already bought; each arrives at window.camosOnPurchase with `restored: true`. */
  restorePurchases?(): void;
  /** Two plans (2026-11-29): camos_lifetime (CamOS only) or camos_pack (every app); and Play's prices for both. */
  buyPlay?(userId: string, productId: string): void;
  queryPlayPrices?(): void;
  /** Heat Manager phone savings (bit mask: 1 preview at half speed, 2 screen dimmed, 4 preview hidden). */
  previewSaver?(mask: number): void;
  /** False on 32-bit phones: background blur's model has no 32-bit version. */
  blurAvailable?(): boolean;
  /** Android's low-memory flag: no background blur or auto-framing on this phone (low-end review 2026-12-01). */
  lowRamPhone?(): boolean;
  /** "Watch an ad → 45 min HD" (AdMob). The answer arrives at window.camosOnAd. */
  showRewardedAd?(): void; preloadRewardedAd?(): void;
  adPrivacyOptionsRequired?(): boolean; showAdPrivacyOptions?(): void;
  acknowledgeIfServerCredited?(purchaseToken: string): void;
  /** The website build (2026-12-15): pays through Razorpay, not Google Play. `directBuild()` is true only there;
   *  `startRazorpayCheckout` opens Razorpay's sheet, and the answer arrives at window.camosOnRazorpay. */
  directBuild?(): boolean;
  startRazorpayCheckout?(optionsJson: string): boolean;
  start(ip: string, key: string, settings: string): void;
  update(settings: string): void;
  stop(): void; dim(on: boolean): void;
  check(ip: string, key: string): void;
  cameras(): string;
  deviceName(): string; version(): string; isTestBuild?(): boolean;
  sendState?(json: string): void;
  cameraReport?(): string;
  find?(key: string, usbOnly: boolean): void;
  openTetherSettings?(): void;
  /** Opens an https:// link in the phone's browser (notification buttons, 2026-12-01). */
  openUrl?(url: string): void;
  /** The first screen is painted with its real fonts: the opening logo may fade (as GamepadOS, 2026-12-05). */
  onUiReady?(): void;
  /** Phone-only security camera (2026-12-03): runs with or without a PC; `guard` = {store, full, motion, sensitivity,
   *  manual}. Status arrives once a second at window.camosOnGuard. */
  startGuard?(ip: string, key: string, settings: string, guard: string): void;
  updateGuard?(guard: string): void;
  /** Opens the phone's videos, where the security camera's clips are saved (Movies/CamOS). */
  openClips?(): void;
};
const bridge = (): Bridge | undefined => (window as any).CamOSBridge;
/** True only in the website build, which pays through Razorpay instead of Google Play. */
const isDirect = (): boolean => { try { return !!bridge()?.directBuild?.(); } catch { return false; } };

type PC = { ip: string; key: string; via?: "usb" | "wifi" };
type Route = "dashboard" | "connect" | "live" | "guard";
/** The security camera, once a second from the phone (CamStreamer.guardTick). */
type GuardState = { fps: number; pc: boolean; motionNow: boolean; lastMotionSec: number; recording: boolean; motionClip: boolean;
  file: string; sinceMs: number; clips: number; error: string };
const GUARD_IDLE: GuardState = { fps: 0, pc: false, motionNow: false, lastMotionSec: -1, recording: false, motionClip: false, file: "", sinceMs: 0, clips: 0, error: "" };
type Tab = "home" | "system";
type Heat = "cool" | "warm" | "hot" | "veryhot";
type LiveState = { state: "connecting" | "live"; message: string; fps: number; kbps: number; portrait?: boolean; height?: number;
  /** The phone's temperature (battery, °C) and how warm Android says it is (Thermo.kt), once a second while live. */
  tempC?: number; heat?: Heat; charging?: boolean;
  /** Heat Manager: estimated minutes until Android starts slowing the phone (absent = unknown / not rising). */
  minutesLeft?: number };
type PcStatus = { status: "unknown" | "checking" | "ready" | "old" | "unreachable" | "badkey" | "busy" | "error"; message: string };
type Lens = { id: string; front: boolean; label: string; zoomMin: number; zoomMax: number; evMin: number; evMax: number; evStep: number;
  flash: boolean; manualFocus: boolean; stabilize: boolean; fps: number[]; fixedFocus?: boolean;
  /** 60 fps only exists in the camera's fast (high-speed) mode, which skips the picture engine: filters pause while
   *  it runs; on the free plan the PC stamps the watermark (owner, 2026-11-23: every phone that can film 60 shows 60). */
  direct60?: boolean };

/** Everything the user can set. Mirrors CamSettings in CamStreamer.kt (same names). */
type Settings = {
  quality: 480 | 720 | 1080; fps: 15 | 24 | 30 | 60; bitrate: number; shape: "auto" | "landscape" | "portrait";
  cameraId: string; front: boolean; zoom: number; focus: "auto" | "manual"; focusDistance: number; stabilize: boolean;
  ev: number; wb: string; antiband: string; nr: string; torch: boolean; mirror: boolean;
  /** Mirror the picture the PC gets and records (2026-12-02). Off = the true picture. */
  flipOut: boolean;
  lowLight: boolean; look: string; smooth: number; autoDim: boolean;
  /** Face priority: exposure, focus and colour follow faces (where the camera has it). */
  faceExposure: boolean;
  /** The phone maker's "video call" camera tuning (Android 13+). Off by default: it can soften detail. */
  callTuning: boolean;
  /** Premium: background blur (strength 0…1) and auto-framing (CamStreamer / GlPipeline / Vision.kt). */
  blur: boolean; blurStrength: number; autoFrame: boolean;
  /** Smooth Wi-Fi mode: video over UDP like a video call (pc-server-rs/src/camera/udp.rs). The USB cable ignores it. */
  udp: boolean;
  /** Heat Manager (owner, 2026-11-29; heat.ts): the rule, and which phone-only savings it may use, in this order. */
  heatRule: HeatRule; heatPreview: boolean; heatDim: boolean; heatHide: boolean;
  /** What the phone is used as (owner, 2026-12-03): the PC's webcam, or a security camera that needs no PC. */
  useAs: "webcam" | "guard";
  /** Security camera: where clips are saved (phone by default; PC = only while the PC is on; auto = PC when it is
   *  there, else the phone), recording when something moves (Premium), how sensitive, and what happens when the
   *  phone is full (the user's choice: delete the oldest CamOS clips, or pause). */
  guardStore: "phone" | "pc" | "auto"; guardMotion: boolean; guardSens: "low" | "medium" | "high"; guardFull: "delete" | "pause";
};
const DEFAULTS: Settings = {
  // Owner, 2026-11-29: new installs start at 720p · 24 fps.
  quality: 720, fps: 24, bitrate: 0, shape: "auto", cameraId: "", front: false, zoom: 1, focus: "auto", focusDistance: 0,
  // The raw camera by default (owner, 2026-12-01: in a KYC call the verifier kept asking "is your camera blurred?").
  // No stabilisation crop, no face-priority focus (it kept focus on the face while an ID card was held up), no call
  // tuning, the camera's own noise reduction; every extra stays a switch in Settings.
  stabilize: false, ev: 0, wb: "auto", antiband: "auto", nr: "normal", torch: false, mirror: true, flipOut: false,
  lowLight: false, look: "none", smooth: 0, autoDim: true, udp: true, faceExposure: false, callTuning: false, blur: false, blurStrength: 0.6, autoFrame: false,
  heatRule: "quality", heatPreview: true, heatDim: true, heatHide: true,
  useAs: "webcam", guardStore: "phone", guardMotion: true, guardSens: "medium", guardFull: "delete",
};
const STORE_CHOICES: { value: Settings["guardStore"]; label: string; detail: string }[] = [
  { value: "phone", label: "Phone", detail: "In Videos → CamOS. No PC needed." },
  { value: "auto", label: "Automatic", detail: "On the PC when it's on, else on the phone." },
  { value: "pc", label: "PC", detail: "On the PC only. Keep OSapp Server open." },
];
const SENS_CHOICES: { value: Settings["guardSens"]; label: string }[] = [
  { value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" },
];
/** 0:42 / 12:05 / 1:02:09 */
const clock = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
const ago = (sec: number) => sec < 60 ? `${sec} s ago` : sec < 3600 ? `${Math.floor(sec / 60)} min ago` : `${Math.floor(sec / 3600)} h ago`;

/** The three Heat Manager rules, as the user sees them (main page, Settings → Heat, live panel). */
const HEAT_RULES: { value: HeatRule; label: string; detail: string }[] = [
  { value: "quality", label: "Keep quality", detail: "Quality never changes. Only the phone's screen saves heat." },
  { value: "balanced", label: "Balanced", detail: "Films at the frame rate your PC app uses." },
  { value: "coolest", label: "Coolest", detail: "Lowers quality when hot, restores it when cool." },
];
const HD_MINUTES = 45;
/** CamOS's two plans on Google Play (owner, 2026-11-29), both paid once: this app only, or the Pack (every app). */
type PlanId = "camos_lifetime" | "camos_pack";
/** The website people download Gamepad Server from. One place, because the domain is moving (owner, 2026-11-29:
 *  the shared account is called the "OS account" for now, and a new company name and domain will follow). */
const SITE_HOST = "gamepad.space";
/** Background blur's person model (MediaPipe 0.10.26+, needed for Google Play's 16 KB page rule) ships for 64-bit
 *  phones only. Older phone sides don't say: assume yes. */
const lowRamPhone = (): boolean => { try { return bridge()?.lowRamPhone?.() ?? false; } catch { return false; } };
const blurAvailable = (): boolean => { try { return !lowRamPhone() && (bridge()?.blurAvailable?.() ?? true); } catch { return true; } };
/** Auto-framing runs face detection on every few frames: not on low-memory phones (the phone side refuses it too). */
const autoFrameAvailable = (): boolean => !lowRamPhone();
/** Why background blur can't be used here, in plain words. */
const blurBlockedWhy = () => lowRamPhone() ? "This phone doesn't have enough memory for background blur." : "Background blur needs a 64-bit phone.";
const AUTOFRAME_BLOCKED = "This phone doesn't have enough memory for auto-framing.";

/** Lenses to show in the browser preview (the phone reports its real ones). */
const PREVIEW_LENSES: Lens[] = [
  { id: "0", front: false, label: "Back · main", zoomMin: 0.6, zoomMax: 8, evMin: -12, evMax: 12, evStep: 1 / 6, flash: true, manualFocus: true, stabilize: true, fps: [15, 24, 30, 60] },
  { id: "1", front: true, label: "Front", zoomMin: 1, zoomMax: 1, evMin: -12, evMax: 12, evStep: 1 / 6, flash: false, manualFocus: false, stabilize: true, fps: [15, 24, 30] },
];

const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
function useSaved<T>(key: string, initial: T): [T, (v: T | ((old: T) => T)) => void] {
  const [v, setV] = useState<T>(() => store.get(key, initial));
  return [v, (n) => setV((old) => { const next = typeof n === "function" ? (n as (o: T) => T)(old) : n; store.set(key, next); return next; })];
}

/** The Gamepad Server QR is "ip,port,key". CamOS always streams to port 7780, so only ip + key matter. */
export function parseQR(text: string): PC | null {
  const [ip, , key] = text.trim().split(",");
  const okIp = !!ip && ip.split(".").length === 4 && ip.split(".").every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
  return okIp && /^[a-f0-9]{8}$/i.test(key ?? "") ? { ip, key: key.toLowerCase() } : null;
}

const QUALITY_HELP: Record<number, string> = {
  480: "Lightest. For slow Wi-Fi.",
  720: "Best for calls.",
  1080: "Sharpest. Needs good Wi-Fi.",
};
const SHAPE_HELP: Record<Settings["shape"], string> = {
  auto: "Wide if you hold the phone sideways when you press Start, tall if you hold it upright.",
  landscape: "Always a wide picture, like a normal webcam. Best for Zoom, Meet and Teams.",
  portrait: "Always a tall picture. Apps that expect wide video show it with bars at the sides.",
};
const LOOKS: { value: string; label: string }[] = [
  { value: "none", label: "None" }, { value: "warm", label: "Warm" }, { value: "cool", label: "Cool" },
  { value: "vivid", label: "Vivid" }, { value: "bw", label: "B&W" }, { value: "film", label: "Film" },
];
const lensShort = (l: Lens) => l.front ? "Front" : l.label.replace("Back · ", "").replace(/^main$/, "Main").replace(/^./, (c) => c.toUpperCase());
const fmtEv = (ev: number, step: number) => { const v = ev * step; return `${v > 0 ? "+" : ""}${v.toFixed(1)}`; };
const minutesLeft = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / 60000));

const TABS: { id: Tab; label: string; Icon: typeof Video }[] = [
  { id: "home", label: "Camera", Icon: Video },
  { id: "system", label: "Settings", Icon: SettingsIcon },
];

export default function CamOSApp() {
  const [route, setRoute] = useState<Route>("dashboard");
  const [tab, setTab] = useState<Tab>("home");
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("menu");
  const [pc, setPc] = useSaved<PC | null>("camos.pc", null);
  const [settings, setSettingsRaw] = useSaved<Settings>("camos.settings", DEFAULTS);
  // Once per install (2026-12-01): phones that already had CamOS move to the raw camera too (only testers so far).
  useEffect(() => {
    if (store.get("camos.rawDefaults", false)) return;
    store.set("camos.rawDefaults", true);
    setSettingsRaw((old) => ({ ...DEFAULTS, ...old, stabilize: false, faceExposure: false, callTuning: false, nr: "normal",
      look: "none", smooth: 0, lowLight: false, blur: false, autoFrame: false }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Once per install (1.1.2, owner 2026-12-08): one dimming switch for both modes, on by default. Before, the security
  // camera always dimmed and the webcam switch started off; turn it on once so the security camera keeps dimming.
  useEffect(() => {
    if (store.get("camos.dimBothModes", false)) return;
    store.set("camos.dimBothModes", true);
    setSettingsRaw((old) => ({ ...DEFAULTS, ...old, autoDim: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s: Settings = { ...DEFAULTS, ...settings };
  const set = (patch: Partial<Settings>) => setSettingsRaw((old) => ({ ...DEFAULTS, ...old, ...patch }));
  const [premiumTest, setPremiumTest] = useSaved<boolean>("camos.premiumTest", false);
  const [hdUntil, setHdUntil] = useSaved<number>("camos.hdUntil", 0);
  const [now, setNow] = useState(Date.now());
  const [pcStatus, setPcStatus] = useState<PcStatus>({ status: "unknown", message: "" });
  const [live, setLive] = useState<LiveState>({ state: "connecting", message: "", fps: 0, kbps: 0 });
  const [guard, setGuard] = useState<GuardState>(GUARD_IDLE);
  /** "Record now" on the security camera's screen (free): records until pressed again. */
  const [guardManual, setGuardManual] = useState(false);
  const [toast, setToast] = useState("");
  const [adPlaying, setAdPlaying] = useState(false);
  /** A real ad was asked for and hasn't opened yet (loading, or Google's consent form). */
  const [adLoading, setAdLoading] = useState(false);
  const [buying, setBuying] = useState(false);
  /** Google Play's own prices (Play requires them next to a Play product, never our own numbers). */
  const [playPrices, setPlayPrices] = useState<Partial<Record<PlanId, string>>>({});
  useEffect(() => {
    (window as any).camosOnPrices = (json: string) => { try { setPlayPrices(JSON.parse(json)); } catch { /* ignore */ } };
    try { bridge()?.queryPlayPrices?.(); } catch { /* not the Play build */ }
    // The website build charges our own price in rupees (the server decides the amount; these are only the labels).
    if (isDirect()) setPlayPrices({ camos_lifetime: "₹19", camos_pack: "₹39" });
  }, []);
  /** The plan being paid for through Razorpay while its sheet is open (the answer carries no plan of its own). */
  const razorpayPlan = useRef<PlanCode | null>(null);
  const toastTimer = useRef<number>(0);
  const restartAfterStop = useRef(false);
  /** When this phone's own stream last ended, and whether the PC check after it was already retried. */
  const streamEndedAt = useRef(0);
  /** When the picture first reached the PC in this stream (0 = not live). */
  const liveSince = useRef(0);
  const busyRetried = useRef(false);
  /** 60 fps chosen but the camera delivers much less: count live seconds, tell the user once. */
  const lowFpsSeconds = useRef(0);
  /** Wi-Fi: the saved address didn't answer, so the phone asked "where is my PC?" once (the PC's address changes
   *  when it joins another network or the router hands out a new one). */
  const refinding = useRef<{ forIp: string; message: string } | null>(null);
  const [usbSearch, setUsbSearch] = useState<"idle" | "searching" | "failed">("idle");
  /** USB tethering or USB debugging is on (told by the native watcher): connect over the cable by itself. */
  const [usbOn, setUsbOn] = useState(false);
  const findUsb = () => { const b = bridge(); if (!b?.find) return; setUsbSearch("searching"); b.find(pc?.key ?? "", true); };
  const told60 = useRef(false);
  const toldDirect = useRef(false);
  // The opening (owner, 2026-12-05, as GamepadOS App.tsx): tell the phone the first screen is painted with its real
  // fonts, so its logo fades onto the finished screen and not onto a fallback-font layout that then snaps.
  useEffect(() => {
    let cancelled = false, raf1 = 0, raf2 = 0, t = 0;
    const settle = () => { raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => {
      if (!cancelled) try { bridge()?.onUiReady?.(); } catch { /* older phone side */ } }); }); };
    const fontsReady = (document as any).fonts?.ready as Promise<unknown> | undefined;
    if (fontsReady) Promise.race([fontsReady, new Promise((r) => { t = window.setTimeout(r, 900); })]).then(() => { if (!cancelled) settle(); });
    else settle();
    return () => { cancelled = true; cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearTimeout(t); };
  }, []);
  const showToast = (m: string) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(""), 4600); };

  const testBuild = (() => { try { return bridge()?.isTestBuild?.() ?? true; } catch { return false; } })();
  // Premium = the signed-in account owns Lifetime (bought in CamOS, GamepadOS or on the website; the server decides).
  // Test builds also have a "pretend Premium" switch so every Premium screen can be tried.
  const account = useAccount();
  const premium = (testBuild && premiumTest) || account.lifetime;
  /** Heat Manager governor state (heat.ts); a ref so nativeSettings reads the newest one. */
  const govRef = useRef<Gov>(startGov(Date.now()));
  /** Heat Manager "Balanced": what the app using "CamOS Camera" on the PC takes (the PC's camera DLL reports it), and
   *  the PCs (by pairing key) known to report it, so a stream can start at the right frame rate straight away. */
  const [pcApp, setPcApp] = useState<{ active: boolean; fps: number; w: number; h: number } | null>(null);
  const [appPcs, setAppPcs] = useSaved<string[]>("camos.pcAppPcs", []);
  const startedFps = useRef(0);
  // A purchase can finish while CamOS is closed, or the server's answer can get lost: once per sign-in, when the
  // server says "no Lifetime", ask Google Play what this phone already bought (each answer goes to camosOnPurchase).
  const restoredFor = useRef<string | null>(null);
  useEffect(() => {
    const token = account.session?.token;
    if (!token || account.lifetime || account.checking || restoredFor.current === token) return;
    const t = setTimeout(() => { restoredFor.current = token; try { bridge()?.restorePurchases?.(); } catch { /* not the Play build */ } }, 1500);
    return () => clearTimeout(t);
  }, [account.session?.token, account.lifetime, account.checking]);
  const lenses: Lens[] = useMemo(() => {
    try { const b = bridge(); const l = b ? JSON.parse(b.cameras()) as Lens[] : PREVIEW_LENSES; return l.length ? l : PREVIEW_LENSES; } catch { return PREVIEW_LENSES; }
  }, []);
  const lens = lenses.find((l) => l.id === s.cameraId && l.front === s.front) ?? lenses.find((l) => l.front === s.front) ?? lenses[0];

  // HD = Premium, or the 45 minutes from an ad. The minute counter ticks while time is left.
  const adHd = hdUntil > now;
  const hdAllowed = premium || adHd;
  useEffect(() => { if (!adHd) return; const t = window.setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, [adHd]);

  /** The frame rate to stream: the user's choice, then "Balanced" (only as fast as the PC app takes, once this PC is
   *  known to say), then "Coolest" (30 for now while the phone cools). */
  function streamFps(st: Settings = s): number {
    const user = st.fps <= 30 ? st.fps : lens.fps.includes(60) ? 60 : 30;
    if (user <= 30) return user;
    let f = user;
    if (st.heatRule === "balanced" && pc && appPcs.includes(pc.key)) f = pcApp?.active && pcApp.fps >= 50 ? 60 : 30;
    if (govRef.current.fpsDown) f = 30;
    return f;
  }

  /** What the phone actually streams: locked extras fall back to what this user has. */
  // Security camera (owner, 2026-12-08): the call-only settings are hidden in that mode, so they must not act on
  // the clips either — blur or face smoothing left on from a call would otherwise end up in the security footage.
  const nativeSettings = (st: Settings = s) => { const guard = st.useAs === "guard"; return JSON.stringify({
    ...st,
    ...(guard ? { shape: "auto", flipOut: false, faceExposure: false, callTuning: false } : {}),
    // Heat Manager "Coolest": 720p / 30 fps for now while the phone cools (govRef, heat.ts).
    quality: st.quality === 1080 && (!hdAllowed || govRef.current.qualityDown) ? 720 : st.quality,
    fps: streamFps(st),
    cameraId: lens.id,
    front: lens.front,
    watermark: !premium,
    look: premium && !guard ? st.look : "none",
    smooth: premium && !guard ? st.smooth : 0,
    blur: premium && !guard && blurAvailable() ? st.blur : false,
    autoFrame: premium && !guard && autoFrameAvailable() ? st.autoFrame : false,
    lowLight: premium ? st.lowLight : false,   // "Night view" in Security camera mode
  }); };

  // The camera is drawn BEHIND the page while scanning or live, so the page background must let it through.
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    const see = route === "live" || route === "guard" || scanning;
    document.documentElement.style.background = see ? "transparent" : "";
    document.body.style.background = see ? "transparent" : "";
  }, [route, scanning]);

  // "Is my PC ready?" — after pairing, on opening the app and every time the home screen comes back.
  function checkPc(target: PC | null = pc) {
    if (!target) { setPcStatus({ status: "unknown", message: "" }); return; }
    const b = bridge();
    if (!b) { setPcStatus({ status: "unknown", message: "" }); return; }
    setPcStatus({ status: "checking", message: "" });
    b.check(target.ip, target.key);
  }
  useEffect(() => {
    if (route !== "dashboard") return;
    // Right after this phone stopped streaming, the PC may still be closing that stream for a moment: wait a
    // little before asking, so the answer isn't "busy with another phone" about ourselves.
    const justStopped = Date.now() - streamEndedAt.current < 2000;
    busyRetried.current = false;
    if (!justStopped) { checkPc(); return; }
    setPcStatus({ status: "checking", message: "" });
    const t = window.setTimeout(() => checkPc(), 900);
    return () => clearTimeout(t);
  }, [route, pc?.ip, pc?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Owner, 2026-12-09: a phone that could not reach the PC stayed on "PC not answering" until someone tapped
  // "Check again". Some PCs only become reachable once OSapp Server 2.3.0 has introduced itself on the Wi-Fi
  // (every ~30 s, announce.rs), so keep asking quietly while the home screen shows a problem — no "Checking…"
  // flicker, the answer simply replaces the warning — and ask again whenever the app comes back to the front.
  useEffect(() => {
    if (route !== "dashboard" || !pc) return;
    const problem = pcStatus.status === "unreachable" || pcStatus.status === "busy" || pcStatus.status === "error";
    const quiet = () => { try { bridge()?.check(pc.ip, pc.key); } catch { /* older phone side */ } };
    const t = problem ? window.setInterval(quiet, 10_000) : 0;
    const onFront = () => { if (!document.hidden) checkPc(); };
    document.addEventListener("visibilitychange", onFront);
    return () => { if (t) clearInterval(t); document.removeEventListener("visibilitychange", onFront); };
  }, [route, pc?.ip, pc?.key, pcStatus.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function start(target: PC | null = pc, again = false) {
    if (!target) { setRoute("connect"); return; }
    const b = bridge();
    if (!b) { showToast("Open CamOS on your Android phone to stream."); return; }
    if (!again && s.quality === 1080 && !hdAllowed) showToast("1080p HD needs Premium or an ad unlock. Streaming in 720p.");
    setLive({ state: "connecting", message: `Connecting to ${target.ip}…`, fps: 0, kbps: 0 });
    setRoute("live");
    const ns = nativeSettings();
    try { startedFps.current = JSON.parse(ns).fps; } catch { startedFps.current = 0; }
    b.start(target.ip, target.key, ns);
  }

  /** The security camera's options for the phone. PC / Automatic need a paired PC; motion recording is Premium. */
  const guardJson = (manual = guardManual) => JSON.stringify({
    store: pc ? s.guardStore : "phone", full: s.guardFull, motion: premium && s.guardMotion, sensitivity: s.guardSens, manual,
  });
  function startGuard() {
    const b = bridge();
    if (!b) { showToast("Open CamOS on your Android phone to use the security camera."); return; }
    if (!b.startGuard) { showToast("Update CamOS to use the security camera."); return; }
    setGuard(GUARD_IDLE); setGuardManual(false);
    setRoute("guard");
    b.startGuard(pc?.ip ?? "", pc?.key ?? "", nativeSettings(), guardJson(false));
  }
  const firstGuard = useRef(true);
  useEffect(() => {
    if (route !== "guard") { firstGuard.current = true; return; }
    if (firstGuard.current) { firstGuard.current = false; return; }
    bridge()?.update(nativeSettings());
    try { bridge()?.updateGuard?.(guardJson()); } catch { /* older phone side */ }
  }, [route, JSON.stringify(s), premium, guardManual]); // eslint-disable-line react-hooks/exhaustive-deps

  // While live, every change applies straight away (camera, lens, flashlight, filters).
  const firstLive = useRef(true);
  useEffect(() => {
    if (route !== "live") { firstLive.current = true; return; }
    if (firstLive.current) { firstLive.current = false; return; }
    bridge()?.update(nativeSettings());
  }, [route, JSON.stringify(s), premium]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the ad's 45 minutes run out mid-stream, carry on in 720p instead of stopping.
  useEffect(() => {
    if (route !== "live" || premium || !adHd || s.quality !== 1080) return;
    const t = window.setTimeout(() => {
      setNow(Date.now());
      restartAfterStop.current = true;
      bridge()?.stop();
      showToast(`Your ${HD_MINUTES} minutes of HD are over. Streaming in 720p now.`);
    }, Math.max(0, hdUntil - Date.now()));
    return () => clearTimeout(t);
  }, [route, premium, adHd, hdUntil, s.quality]);

  // ── Heat Manager (owner, 2026-11-29; heat.ts) ──────────────────────────────────────────────────────────────
  // Once a second while live: the phone's heat → the governor → phone-only savings (and, on Coolest, the stream).
  const heatSteps = { preview: s.heatPreview, dim: s.heatDim, hide: s.heatHide };
  const lastMask = useRef(-1);
  const peekUntil = useRef(0);
  useEffect(() => {
    if (route !== "live") {
      govRef.current = startGov(Date.now()); peekUntil.current = 0;
      lastMask.current = -1;
      return;
    }
    if (live.state !== "live") return;
    const now = Date.now();
    const prev = govRef.current;
    const wantFps = s.fps <= 30 ? s.fps : lens.fps.includes(60) ? 60 : 30;
    const wantQuality = s.quality === 1080 && !hdAllowed ? 720 : s.quality;
    const next = govern(prev, { heat: live.heat, minutesLeft: live.minutesLeft }, s.heatRule, heatSteps, { fps: wantFps, quality: wantQuality }, now);
    govRef.current = next;
    // Owner, 2026-11-29: no heat warnings at all (they would only worry people). The savings happen quietly; the
    // temperature pill on the live screen shows how warm the phone is.

    // Phone-only savings.
    let mask = saverMask(next.phone, heatSteps);
    if (now < peekUntil.current) mask &= ~SAVER_BIT.hide;
    if (mask !== lastMask.current) {
      lastMask.current = mask;
      try { bridge()?.previewSaver?.(mask); } catch { /* older phone side */ }
    }

    // Coolest: the stream itself (a quiet restart; the live pill shows the new quality / frame rate).
    if (next.fpsDown !== prev.fpsDown || next.qualityDown !== prev.qualityDown) {
      const msg = next.qualityDown !== prev.qualityDown ? `Switching to ${next.qualityDown ? "720p" : "1080p"}…` : `Switching to ${next.fpsDown ? 30 : 60} fps…`;
      restartAfterStop.current = true;
      setLive((l) => ({ ...l, state: "connecting", message: msg }));
      bridge()?.stop();
    }
  }, [route, live]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Balanced": when the frame rate to stream changes (an app opened or closed "CamOS Camera" on the PC, or the user
  // picked another rule), restart at the new rate. Waits 3 s: Teams and others open and close the camera a few times
  // while starting.
  const wantStreamFps = streamFps();
  useEffect(() => {
    if (route !== "live") { setPcApp(null); return; }
    if (live.state !== "live" || !startedFps.current || wantStreamFps === startedFps.current) return;
    const t = window.setTimeout(() => {
      const down = wantStreamFps < startedFps.current;
      if (s.heatRule === "balanced") showToast(down
        ? "Balanced: your PC app takes 30 fps, so the phone films at 30. Cooler, and the same picture in your call."
        : "Your PC app takes 60 fps: the phone films at 60 now.");
      restartAfterStop.current = true;
      setLive((l) => ({ ...l, state: "connecting", message: down ? "Matching your PC app (30 fps)…" : "Switching to 60 fps…" }));
      bridge()?.stop();
    }, 3000);
    return () => clearTimeout(t);
  }, [route, live.state, wantStreamFps]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Some changes (picture shape, quality) need a new stream: stop, then start again with them. */
  function restartWith(patch: Partial<Settings>, message: string) {
    set(patch);
    restartAfterStop.current = true;
    setLive((l) => ({ ...l, state: "connecting", message }));
    bridge()?.stop();
  }

  // ── The PC window as a remote (owner, 2026-11-22). The PHONE decides: every request below goes through the
  // same plan checks as the phone's own buttons, and the phone then reports what is really set. A modified PC
  // server can only ask; it cannot unlock Premium, HD or remove the watermark (those are applied on the phone).
  const other = lenses.find((l) => l.front !== lens.front);
  const portraitNow = live.portrait ?? s.shape === "portrait";
  const effQuality = s.quality === 1080 && !hdAllowed ? 720 : s.quality;
  const guardMode = s.useAs === "guard";
  const phoneState = () => JSON.stringify({
    quality: effQuality, fps: s.fps <= 30 ? s.fps : lens.fps.includes(60) ? 60 : 30, portrait: portraitNow, front: lens.front,
    zoom: Math.min(Math.max(s.zoom, lens.zoomMin), lens.zoomMax), zoomMin: lens.zoomMin, zoomMax: lens.zoomMax,
    ev: s.ev, evMin: lens.evMin, evMax: lens.evMax, evStep: lens.evStep,
    look: premium && !guardMode ? s.look : "none", smooth: premium && !guardMode ? s.smooth : 0, lowLight: premium && s.lowLight,
    blur: premium && !guardMode && s.blur && blurAvailable(), autoFrame: premium && !guardMode && s.autoFrame && autoFrameAvailable(),
    torch: lens.flash && s.torch, flipOut: !guardMode && s.flipOut, premium, hd: hdAllowed, flash: lens.flash, otherLens: !!other,
    // The PC window's frame-rate row (2026-11-29): only rates this lens can film.
    fpsOptions: [15, 24, 30, 60].filter((f) => f <= 30 || lens.fps.includes(60)),
    // Security camera (2026-12-03): the PC records for the phone when the user chose PC or Automatic.
    cctv: route === "guard" ? { store: pc ? s.guardStore : "phone", motion: premium && s.guardMotion, sensitivity: s.guardSens, manual: guardManual } : null,
  });
  const pushState = () => { try { bridge()?.sendState?.(phoneState()); } catch { /* older native side */ } };
  const stateKey = (route === "live" && live.state === "live") || (route === "guard" && guard.pc) ? phoneState() : "";
  useEffect(() => {
    if (!stateKey) return;
    pushState();
    // A quiet repeat, so a PC window that opened late (or restarted) still gets the picture of things.
    const t = window.setInterval(pushState, 5000);
    return () => clearInterval(t);
  }, [stateKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function onRemote(json: string) {
    let m: { set?: Record<string, unknown>; action?: string };
    try { m = JSON.parse(json); } catch { return; }
    // Heat Manager "Balanced": the PC says which app uses the camera and how fast (also: this PC can say it).
    const app = (m as { pcApp?: { active?: unknown; fps?: unknown; w?: unknown; h?: unknown } }).pcApp;
    if (app && typeof app === "object") {
      const fps = typeof app.fps === "number" ? app.fps : 0;
      setPcApp({ active: app.active === true, fps, w: typeof app.w === "number" ? app.w : 0, h: typeof app.h === "number" ? app.h : 0 });
      if (pc && !appPcs.includes(pc.key)) setAppPcs((l) => [...l.filter((k) => k !== pc.key), pc.key].slice(-8));
      return;
    }
    if (route !== "live" && route !== "guard") return;
    const b = bridge();
    switch (m.action) {
      case "flip": if (other) set({ front: other.front, cameraId: other.id, zoom: 1, torch: false }); break;
      case "reshape": restartWith({ shape: portraitNow ? "landscape" : "portrait" }, portraitNow ? "Switching to wide…" : "Switching to tall…"); break;
      case "dim": b?.dim(true); break;
      case "stop": b?.stop(); break;
    }
    for (const [k, v] of Object.entries(m.set ?? {})) {
      const num = typeof v === "number" && Number.isFinite(v) ? v : null;
      if (k === "torch" && typeof v === "boolean" && lens.flash) set({ torch: v });
      else if (k === "flipOut" && typeof v === "boolean") set({ flipOut: v });
      else if (k === "zoom" && num !== null) set({ zoom: Math.min(Math.max(num, lens.zoomMin), lens.zoomMax) });
      else if (k === "ev" && num !== null) set({ ev: Math.round(Math.min(Math.max(num, lens.evMin), lens.evMax)) });
      else if (k === "look" && typeof v === "string" && premium && LOOKS.some((l) => l.value === v)) set({ look: v });
      else if (k === "smooth" && num !== null && premium) set({ smooth: Math.min(Math.max(num, 0), 1) });
      else if (k === "lowLight" && typeof v === "boolean" && premium) set({ lowLight: v });
      else if (k === "blur" && typeof v === "boolean" && premium && blurAvailable()) set({ blur: v });
      else if (k === "autoFrame" && typeof v === "boolean" && premium && autoFrameAvailable()) set({ autoFrame: v });
      else if (k === "quality" && (num === 480 || num === 720 || num === 1080) && (num !== 1080 || hdAllowed) && num !== effQuality)
        restartWith({ quality: num as Settings["quality"] }, `Switching to ${num}p…`);
      // Frame rate from the PC window (owner, 2026-11-29); 60 only where this lens films it.
      else if (k === "fps" && (num === 15 || num === 24 || num === 30 || num === 60) && (num !== 60 || lens.fps.includes(60)) && num !== s.fps)
        restartWith({ fps: num as Settings["fps"] }, `Switching to ${num} fps…`);
      // Anything else (locked, unknown, out of range) is ignored; the state below shows the PC the truth.
    }
    pushState();
  }

  function watchAd() {
    if (premium || adLoading) return;
    const b = bridge();
    if (b?.showRewardedAd) { setAdLoading(true); b.showRewardedAd(); return; }
    // The browser preview has no ads: a pretend one, so the screens can be tried.
    if (!testBuild) { showToast("Ads arrive with the Play Store release."); return; }
    setAdPlaying(true);
  }

  function unlockHd() {
    setHdUntil(Date.now() + HD_MINUTES * 60_000); setNow(Date.now()); set({ quality: 1080 });
    showToast(`HD unlocked for ${HD_MINUTES} minutes. 1080p is on.`);
  }

  // Load an ad while the HD offer is on screen, so the tap is instant. The phone only does this once the player has
  // answered Google's consent form on an earlier tap, so opening the app never pops a form.
  const offerShown = route === "dashboard" && !premium && !adHd;
  useEffect(() => { if (offerShown) { try { bridge()?.preloadRewardedAd?.(); } catch { /* no ads here */ } } }, [offerShown]);

  useEffect(() => {
    (window as any).camosOnQR = (text: string) => {
      setScanning(false);
      const found = parseQR(text);
      if (!found) { showToast("That QR code is not from OSapp Server. Scan the code in the OSapp Server window."); return; }
      setPc(found);
      setRoute("dashboard");   // the home screen checks the PC as it opens
    };
    (window as any).camosOnCheck = (json: string) => {
      const r = JSON.parse(json);
      if (!pc || r.ip !== pc.ip) return;   // a late answer for a PC this phone no longer uses
      if (r.status === "busy" && !busyRetried.current && Date.now() - streamEndedAt.current < 8000) {
        // Almost certainly our own stream still closing on the PC: one quiet retry instead of a false alarm.
        busyRetried.current = true;
        setPcStatus({ status: "checking", message: "" });
        window.setTimeout(() => checkPc(), 1200);
        return;
      }
      if (r.status === "unreachable" && pc.key && pc.via !== "usb" && refinding.current?.forIp !== pc.ip && bridge()?.find) {
        // Before saying "not answering", look for the PC at a new address (only it can answer: needs the key).
        refinding.current = { forIp: pc.ip, message: r.message };
        setPcStatus({ status: "checking", message: "" });
        bridge()!.find!(pc.key, false);
        return;
      }
      if ((r.status === "old" || r.status === "unreachable") && pc.via === "usb" && pc.key && refinding.current?.forIp !== pc.ip && bridge()?.find) {
        // The USB connection is gone (cable out, tethering or USB debugging off): a refused knock there does NOT mean an
        // old server (found 2026-11-23: it said "too old"). Look for the PC on Wi-Fi instead.
        refinding.current = { forIp: pc.ip, message: "No USB connection to your PC. Plug the cable back in, or use the same Wi-Fi as the PC." };
        setPcStatus({ status: "checking", message: "" });
        bridge()!.find!(pc.key, false);
        return;
      }
      setPcStatus({ status: r.status, message: r.message });
    };
    (window as any).camosOnUsb = (json: string) => {
      const r = JSON.parse(json) as { on: boolean; via: string };
      setUsbOn(r.on);
      if (r.on) {
        // Cable just came up: find the PC on it and connect (no button needed). Not while streaming.
        if (route !== "live") findUsb();
      } else if (pc?.via === "usb") {
        // Cable gone: forget the cable address's "USB" mark so the phone looks for the PC on Wi-Fi again.
        setPc({ ip: pc.ip, key: pc.key });
        refinding.current = null;
      }
    };
    (window as any).camosOnFind = (json: string) => {
      const r = JSON.parse(json) as { ip: string | null; name: string; via: string };
      if (r.via === "usb" || usbSearch === "searching") {
        if (r.ip) {
          setUsbSearch("idle");
          setPc({ ip: r.ip, key: pc?.key ?? "", via: "usb" });
          setRoute("dashboard");
          showToast(`Connected to ${r.name || "your PC"} over USB.`);
        } else {
          setUsbSearch("failed");
          // Cable is on but no PC answered yet (Gamepad Server not open?): try again in a few seconds.
          if (usbOn) window.setTimeout(() => { if (route !== "live") findUsb(); }, 5000);
        }
        return;
      }
      const waiting = refinding.current;
      if (!pc || !waiting || waiting.forIp !== pc.ip) return;
      if (r.ip && r.ip !== pc.ip) {
        // The home screen re-checks at the new address by itself. A Wi-Fi find replaces a USB address (no "via").
        setPc({ ip: r.ip, key: pc.key });
        showToast(pc.via === "usb" ? `No USB connection, so CamOS uses Wi-Fi now (${r.ip}).` : `Found your PC at its new address (${r.ip}).`);
      } else {
        setPcStatus({ status: "unreachable", message: waiting.message });
      }
    };
    (window as any).camosOnState = (json: string) => {
      const st = JSON.parse(json);
      if (st.state === "stopped" || st.state === "error") { streamEndedAt.current = Date.now(); lowFpsSeconds.current = 0; }
      if (route === "guard") {
        // The security camera: its own screen shows the PC link, so the webcam's connecting / live states don't apply.
        if (st.state === "stopped") {
          if (restartAfterStop.current) { restartAfterStop.current = false; setTimeout(() => startGuard(), 400); return; }
          setRoute("dashboard"); return;
        }
        if (st.state === "error") { setRoute("dashboard"); showToast(st.message); return; }
        if (st.state === "note") { showToast(st.message); return; }
        if (st.state === "extras-off") { showToast(st.message); set({ blur: false, autoFrame: false }); return; }
        if (st.state === "restart") { restartAfterStop.current = true; bridge()?.stop(); }
        return;
      }
      if (st.state === "stopped") {
        if (restartAfterStop.current) { restartAfterStop.current = false; setTimeout(() => start(pc, true), 400); return; }
        // The person ended a stream that worked: a fair moment to ask for a rating (kit/play.tsx decides).
        if (liveSince.current) { goodSession(Date.now() - liveSince.current); liveSince.current = 0; }
        setRoute("dashboard"); return;
      }
      if (st.state === "error") { liveSince.current = 0; setScanning(false); setRoute((r) => (r === "live" ? "dashboard" : r)); showToast(st.message); return; }
      // Low-end phones (2026-12-01): the phone stepped the size or frame rate down to what its video chip can do,
      // or switched off blur / auto-framing because it couldn't keep up. Tell the user; the stream goes on.
      if (st.state === "note") { showToast(st.message); return; }
      if (st.state === "extras-off") { showToast(st.message); set({ blur: false, autoFrame: false }); return; }
      // Direct 60 fps can't switch lens on the fly: the phone asks for a fresh stream.
      if (st.state === "restart") { restartAfterStop.current = true; setLive((l) => ({ ...l, state: "connecting", message: st.message })); bridge()?.stop(); return; }
      if (st.state === "live" && st.direct && !toldDirect.current) { toldDirect.current = true; showToast("60 fps uses this phone's slow-motion camera mode: best in bright light. Indoors, 30 fps looks cleaner."); }
      if (st.state === "connecting" && !restartAfterStop.current) toldDirect.current = false;
      setLive({ state: st.state, message: st.message, fps: st.fps, kbps: st.kbps, portrait: st.portrait, height: st.height,
        tempC: st.tempC, heat: st.heat, charging: st.charging, minutesLeft: st.minutesLeft });
      if (st.state === "live" && st.fps > 0) {
        if (!liveSince.current) liveSince.current = Date.now();
        // Only when this stream really asked for 60 (a lens without 60, or 60 locked to Premium, streams 30 by design).
        const asked60 = s.fps === 60 && lens.fps.includes(60) && (st.planFps ?? 60) >= 60;
        lowFpsSeconds.current = asked60 && st.fps < 45 ? lowFpsSeconds.current + 1 : 0;
        if (lowFpsSeconds.current === 8 && !told60.current) {
          told60.current = true;
          showToast(`Your camera is giving ${st.fps} fps instead of 60 right now. Settings → About → Camera report shows what it offers.`);
        }
      }
    };
    (window as any).camosOnRemote = onRemote;
    (window as any).camosOnGuard = (json: string) => {
      if (route !== "guard") return;
      try { setGuard({ ...GUARD_IDLE, ...JSON.parse(json) }); } catch { /* ignore */ }
    };
    // Google Play's answer to Get Premium. The server checks the purchase with Google and unlocks the account;
    // the phone never unlocks anything by itself.
    (window as any).camosOnPurchase = async (json: string) => {
      // `restored`: Google Play handing back something bought earlier (CamOS asks on opening). Stays quiet unless
      // it actually turns Premium on: a purchase made with another account must not nag on every launch.
      const r = JSON.parse(json) as { state: "purchased" | "pending" | "cancelled" | "error"; purchaseToken?: string; message?: string; restored?: boolean };
      if (!r.restored) setBuying(false);
      if (r.state === "cancelled") return;
      if (r.state === "error") { if (!r.restored) showToast(r.message || "Google Play couldn't finish the purchase."); return; }
      const session = getSession();   // the store, not this render's copy: the answer can arrive after a sign-in
      if (!session || !r.purchaseToken) return;
      if (r.state === "pending") { if (!r.restored) showToast("Your payment is still being processed. Premium turns on when it completes."); return; }
      try {
        const v = await verifyGoogle(session.token, r.purchaseToken, "camos");
        if (v.pending) { if (!r.restored) showToast(v.message || "Your payment is still being processed."); return; }
        bridge()?.acknowledgeIfServerCredited?.(r.purchaseToken);   // safety net; the server acknowledges first
        await account.refresh();
        showToast(r.restored ? "Premium is on." : "Premium is on. Thank you!");
      } catch (e) {
        if (!r.restored) showToast((e as Error).message || "Couldn't confirm the purchase. CamOS will try again next time it opens.");
      }
    };
    // Razorpay's answer (website build). The server checks the payment signature and unlocks the account; the phone
    // never unlocks anything by itself. A payment that finishes while CamOS is closed is credited by Razorpay's webhook.
    (window as any).camosOnRazorpay = async (json: string) => {
      const r = JSON.parse(json) as { status: "ok" | "cancelled" | "error"; message?: string;
        razorpay_payment_id?: string; razorpay_order_id?: string; razorpay_signature?: string };
      setBuying(false);
      const planCode = razorpayPlan.current;
      razorpayPlan.current = null;
      if (r.status === "cancelled") return;
      if (r.status === "error") { showToast(r.message || "The payment was not completed."); return; }
      const session = getSession();
      if (!session || !planCode || !r.razorpay_payment_id || !r.razorpay_signature) { showToast("Payment received. It will appear shortly."); return; }
      try {
        await verifyRazorpay(session.token, planCode, {
          razorpay_payment_id: r.razorpay_payment_id, razorpay_order_id: r.razorpay_order_id, razorpay_signature: r.razorpay_signature,
        });
        await account.refresh();
        showToast("Premium is on. Thank you!");
      } catch (e) {
        showToast(((e as Error).message || "Payment could not be verified.") + " If you were charged, it will appear within a few minutes.");
      }
    };
    (window as any).camosOnAd = (json: string) => {
      const r = JSON.parse(json) as { status: "rewarded" | "closed" | "failed"; message?: string };
      setAdLoading(false);
      if (r.status === "rewarded") unlockHd();
      else if (r.status === "closed") showToast("Watch the whole ad to unlock HD.");
      else showToast(r.message || "No ad is available right now. Try again in a minute.");
    };
    // Heat Manager: the preview is hidden to save heat and the user tapped the screen: show it for a minute.
    (window as any).camosOnPeek = () => {
      peekUntil.current = Date.now() + 60_000;
      const m = saverMask(govRef.current.phone, heatSteps) & ~SAVER_BIT.hide;
      lastMask.current = m;
      try { bridge()?.previewSaver?.(m); } catch { /* older phone side */ }
    };
    (window as any).camosOnPermission = (ok: boolean) => { if (!ok) showToast("CamOS needs the camera permission to work as a webcam."); };
    // Android back button: the native side asks us first (true = handled here).
    (window as any).camosBack = () => {
      if (adPlaying) return true;
      if (closeTopOverlay()) return true;   // an open pop-up closes first; Back must not leave the app under it
      if (scanning) { bridge()?.stopScan(); setScanning(false); return true; }
      if (route === "connect") { setRoute("dashboard"); return true; }
      if (route === "live" || route === "guard") { bridge()?.stop(); return true; }
      if (tab === "system" && settingsPage !== "menu") { setSettingsPage("menu"); return true; }
      if (tab !== "home") { setTab("home"); return true; }
      return false;
    };
  });

  const goPremium = () => { setTab("system"); setSettingsPage("account"); };

  /** Get Premium: sign in first (the purchase belongs to the account), then Google Play — CamOS only or the Pack. */
  function buyLifetime(product: PlanId = "camos_lifetime") {
    if (!account.session) {
      setTab("system"); setSettingsPage("account");
      showToast("Sign in to OS first, so Premium works in CamOS and GamepadOS.");
      return;
    }
    const b = bridge();
    if (isDirect()) { void buyWithRazorpay(product); return; }
    if (!b?.buyPlay && !(b?.startPlayPurchase && product === "camos_lifetime")) { showToast("Buying arrives with the Play Store release."); return; }
    setBuying(true);
    if (b.buyPlay) b.buyPlay(account.session.user.id, product); else b.startPlayPurchase!(account.session.user.id);
  }

  /** The website build: ask our server for an order (it decides the price), then open Razorpay's sheet. */
  async function buyWithRazorpay(product: PlanId) {
    const session = getSession();
    const b = bridge();
    if (!session || !b?.startRazorpayCheckout) return;
    const planCode: PlanCode = product === "camos_pack" ? "PACK_LIFETIME" : "CAMOS_LIFETIME";
    setBuying(true);
    try {
      const order = await createRazorpayOrder(session.token, planCode, "INR");
      razorpayPlan.current = planCode;
      const opened = b.startRazorpayCheckout(JSON.stringify({
        key: order.keyId, amount: order.amountMinor, currency: order.currency, name: "CamOS",
        description: planCode === "PACK_LIFETIME" ? "The Pack" : "CamOS Lifetime", orderId: order.orderId,
        prefillEmail: session.user.email, prefillName: session.user.displayName,
      }));
      if (!opened) { setBuying(false); razorpayPlan.current = null; showToast("This build cannot take payments."); }
    } catch (e) {
      setBuying(false);
      showToast((e as Error).message || "Could not start the payment.");
    }
  }

  return <>
  <AnimatePresence mode="wait" initial={false}>
    {route === "dashboard" && <ShellScreenTransition key="dashboard" direction={1} className="absolute inset-0">
      <Dashboard tab={tab} setTab={setTab} page={settingsPage} setPage={setSettingsPage} pc={pc} pcStatus={pcStatus} s={s} set={set} lenses={lenses} lens={lens}
        premium={premium} setPremium={setPremiumTest} testBuild={testBuild} adHd={adHd} hdUntil={hdUntil} hdAllowed={hdAllowed} account={account}
        onBuy={buyLifetime} prices={playPrices}
        onStart={() => start()} onStartGuard={startGuard} onConnect={() => setRoute("connect")} onCheck={() => { refinding.current = null; if (usbOn) findUsb(); else checkPc(); }} onWatchAd={watchAd} adLoading={adLoading} goPremium={goPremium}
        showToast={showToast}
        onForget={() => { setPc(null); setPcStatus({ status: "unknown", message: "" }); showToast("This phone forgot the PC. Scan its QR code to pair again."); }} />
    </ShellScreenTransition>}
    {route === "connect" && <ShellScreenTransition key="connect" direction={-1} className="absolute inset-0">
      <ConnectScreen scanning={scanning} setScanning={setScanning} onBack={() => { setUsbSearch("idle"); setRoute("dashboard"); }}
        onManual={(found) => { setPc(found); setRoute("dashboard"); }}
        usbSearch={usbSearch}
        onUsb={() => { const b = bridge(); if (!b?.find) { showToast("Open CamOS on your Android phone to connect."); return; } setUsbSearch("searching"); b.find(pc?.key ?? "", true); }} />
    </ShellScreenTransition>}
    {route === "live" && <ShellScreenTransition key="live" direction={1} className="absolute inset-0">
      <LiveScreen live={live} s={s} set={set} lens={lens} lenses={lenses} premium={premium} hdAllowed={hdAllowed} goPremium={() => { bridge()?.stop(); goPremium(); }} showToast={showToast}
        onReshape={(shape) => restartWith({ shape }, shape === "landscape" ? "Switching to wide…" : "Switching to tall…")} />
    </ShellScreenTransition>}
    {route === "guard" && <ShellScreenTransition key="guard" direction={1} className="absolute inset-0">
      <GuardScreen g={guard} s={s} set={set} lens={lens} lenses={lenses} premium={premium} pc={pc} manual={guardManual}
        setManual={(v) => { setGuardManual(v); showToast(v ? "Recording. Press again to stop." : "Recording saved."); }} showToast={showToast} />
    </ShellScreenTransition>}
  </AnimatePresence>
  <AnimatePresence>
    {adPlaying && <TestAd key="ad" onDone={() => { setAdPlaying(false); unlockHd(); }}
      onCancel={() => setAdPlaying(false)} />}
  </AnimatePresence>
  <Toast message={toast} onClose={() => setToast("")} above={route === "live" || route === "guard" ? "bar" : route === "dashboard" ? "nav" : "edge"} />
  </>;
}

// ─── Toast (same preset as GamepadOS's toasts: toastIn) ─────────────────────────────────────────────────────────
/** CamOS's messages (owner, 2026-11-29: the old ones covered the main button and looked like errors): a calm warm
 *  card rising from the bottom, just above the tab bar (`nav`), the live camera bar (`bar`) or the screen edge;
 *  never over the main button. Tap it to dismiss; it also goes by itself after a few seconds. */
function Toast({ message, onClose, above }: { message: string; onClose: () => void; above: "nav" | "bar" | "edge" }) {
  return <div className="camos-toast-layer" data-above={above} aria-live="polite">
    <AnimatePresence>
      {message && <motion.button type="button" key={message} className="gp-shell camos-toast" role="status" onClick={onClose}
        aria-label={`${message} (tap to dismiss)`} {...toastUpIn} transition={SPRING}>
        <span className="camos-toast-icon" aria-hidden="true"><Info size={15} /></span>
        <span className="camos-toast-text">{message}</span>
      </motion.button>}
    </AnimatePresence>
  </div>;
}

/** Test builds only: a pretend 5-second ad, so the 45-minute HD unlock can be tried before real ads exist. */
function TestAd({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(5);
  useEffect(() => {
    if (left <= 0) { onDone(); return; }
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  return <motion.div className="gp-shell camos-ad" {...backdropIn} transition={FADE} role="dialog" aria-label="Test ad">
    <motion.div className="camos-ad-card" {...cardIn} transition={SPRING}>
      <span className="camos-ad-tag">TEST AD</span>
      <Play size={34} aria-hidden="true" />
      <p className="camos-ad-title">A real ad plays here in the store version</p>
      <p className="camos-ad-count">HD unlocks in {left} s</p>
      <div className="camos-ad-bar"><motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 5, ease: "linear" }} /></div>
      <button className="calm-text-button" onClick={onCancel}>Cancel</button>
    </motion.div>
  </motion.div>;
}

// ─── Dashboard: the GamepadOS shell (header + two tabs) ─────────────────────────────────────────────────────────
type DashProps = {
  tab: Tab; setTab: (t: Tab) => void; page: SettingsPage; setPage: (p: SettingsPage) => void; pc: PC | null; pcStatus: PcStatus; s: Settings; set: (p: Partial<Settings>) => void;
  lenses: Lens[]; lens: Lens; premium: boolean; setPremium: (v: boolean) => void; testBuild: boolean;
  account: Account; onBuy: (product: PlanId) => void; prices: Partial<Record<PlanId, string>>;
  adHd: boolean; hdUntil: number; hdAllowed: boolean;
  onStart: () => void; onStartGuard: () => void; onConnect: () => void; onCheck: () => void; onWatchAd: () => void; adLoading: boolean; goPremium: () => void;
  onForget: () => void; showToast: (m: string) => void;
};

function Dashboard(p: DashProps) {
  const reduced = useReducedMotion();
  const { notes } = useServer();
  const mainRef = useRef<HTMLElement>(null);
  const entered = useRef(false);
  useEffect(() => { entered.current = true; }, []);
  const change = (t: Tab) => {
    if (t === p.tab) { if (t === "system" && p.page !== "menu") p.setPage("menu"); return; }
    mainRef.current?.scrollTo({ top: 0 }); p.setTab(t);
    if (t === "home") p.setPage("menu");
  };
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [p.page]);
  /** Where a notification's or a banner's button goes. */
  const act = (a: NoticeAction) => {
    if (a.kind === "plans") p.goPremium();
    else if (a.kind === "connect") p.onConnect();
    else if (a.kind === "signin") { p.setPage("account"); change("system"); }
    else if (a.kind === "settings") { p.setPage("menu"); change("system"); }
    // CamOS has no tester screens of its own: the Tester status button opens the testers page.
    else if (a.kind === "testers") { try { bridge()?.openUrl?.("https://gamepad.space/testers"); } catch { /* older phone side */ } }
  };
  // The kit's "Sign in" opens Settings → Account (main.tsx).
  useEffect(() => {
    const on = () => { p.setPage("account"); p.setTab("system"); };
    window.addEventListener("camos:sign-in", on);
    return () => window.removeEventListener("camos:sign-in", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="gp-dashboard gp-shell camos-shell flex flex-col h-full">
    <ShellMotion />
    <header className="calm-header calm-header-centred">
      <span className="camos-brand" aria-label="CamOS"><Camera size={18} aria-hidden="true" />CamOS</span>
      <span aria-hidden="true" />
      <div className="calm-header-actions">
        {/* The notifications list (2026-12-01): the portal's notifications ticked for CamOS. */}
        <NotificationsBell notes={notes} brand="CamOS" prefix="camos" lang={portalLang()}
          openLink={(url) => { if (/^https:\/\//.test(url)) try { bridge()?.openUrl?.(url); } catch { /* older phone side */ } }}
          onAction={act} />
        <button className="calm-account-shortcut" data-premium={p.premium} onClick={p.goPremium} aria-label="Premium"><Crown size={18} aria-hidden="true" /></button>
      </div>
    </header>

    <main ref={mainRef} className="calm-main">
      <div className={p.tab === "home" ? "calm-home-content" : "calm-legacy-content"}>
        <TabFade key={p.tab} animate={!reduced && entered.current}>
          {p.tab === "home" && <TabCamera {...p} act={act} openSettings={() => { p.setPage("camera"); change("system"); }} openHeat={() => { p.setPage("phone"); change("system"); }} />}
          {p.tab === "system" && <TabSettings {...p} />}
        </TabFade>
      </div>
    </main>

    <nav className="calm-nav" aria-label="Main navigation">
      {TABS.map(({ id, label, Icon }) => <motion.button data-no-shell-press data-testid={`nav-${id}-button`} key={id} onClick={() => change(id)}
        aria-current={p.tab === id ? "page" : undefined} whileTap={reduced ? undefined : { scale: .94 }}>
        <span className="console-nav-icon">{p.tab === id && <motion.span className="console-nav-active" layoutId="camos-active-tab" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}<Icon size={20} /></span>
        <span>{label}</span>
      </motion.button>)}
    </nav>
  </div>;
}

/** Same as GamepadOS's TabFade: the new tab fades up (calm-swap-in), never on the very first paint. */
function TabFade({ animate, children }: { animate: boolean; children: React.ReactNode }) {
  const [cls] = useState(animate ? "calm-swap-in" : undefined);
  return <div className={cls}>{children}</div>;
}

// ─── Camera tab (Home) ─────────────────────────────────────────────────────────────────────────────────────────
/** Short words next to the big button (GamepadOS's layout); the full explanation sits in a note under it. */
function statusLine(pc: PC | null, st: PcStatus): { text: string; tone: "ok" | "wait" | "warn" | "none" } {
  if (!pc) return { text: "No PC paired yet", tone: "none" };
  switch (st.status) {
    case "checking": return { text: "Checking your PC…", tone: "wait" };
    case "ready": return { text: pc.via === "usb" ? "PC ready · USB" : `PC ready · ${pc.ip}`, tone: "ok" };
    case "unknown": return { text: `Paired with ${pc.ip}`, tone: "wait" };
    case "old": return { text: "Update OSapp Server", tone: "warn" };
    case "badkey": return { text: "Pairing key changed", tone: "warn" };
    case "busy": return { text: "PC busy with another phone", tone: "warn" };
    case "unreachable": return { text: "PC not answering", tone: "warn" };
    default: return { text: "Your PC said no", tone: "warn" };
  }
}

/** "See why?" on the Camera tab: what went wrong, and the usual causes, in a few words. */
function pcWhy(pc: PC | null, st: PcStatus): { summary: string; causes: string[] } {
  const usb = pc?.via === "usb";
  switch (st.status) {
    case "old": return { summary: "This PC's OSapp Server is too old for CamOS.", causes: [`Update it from ${SITE_HOST}`] };
    case "badkey": return { summary: "OSapp Server has a new pairing key.", causes: ["Tap Scan again and scan its QR code"] };
    case "busy": return { summary: "Another phone is streaming to this PC.", causes: ["Stop the camera on the other phone"] };
    case "unreachable": return { summary: st.message || "The PC didn't answer.", causes: usb
      ? ["The cable is unplugged", "USB tethering is off", "OSapp Server is closed"]
      : ["OSapp Server is closed", "The phone and PC are on different Wi-Fi", `No server yet? Get it at ${SITE_HOST}`] };
    default: return { summary: st.message || "Your PC refused the connection.", causes: ["Restart OSapp Server and try again"] };
  }
}

function TabCamera(p: DashProps & { openSettings: () => void; openHeat: () => void; act: (a: NoticeAction) => void }) {
  const line = statusLine(p.pc, p.pcStatus);
  const left = minutesLeft(p.hdUntil);

  // Owner, 2026-11-22: big button in the middle, status under it, fewer words, steps first, then the HD offer.
  const guardMode = p.s.useAs === "guard";
  return <div className="calm-home camos-home">
    <h1 className="sr-only">Camera</h1>
    {/* Owner, 2026-12-03: the phone is either the PC's webcam or a security camera that works without a PC. */}
    <ChoiceBar label="Use this phone as" className="camos-mode" value={p.s.useAs} onChoose={(v) => p.set({ useAs: v })}
      choices={[{ value: "webcam", label: "Webcam for PC", testId: "mode-webcam" }, { value: "guard", label: "Security camera", testId: "mode-guard" }]} />
    <SwapIn swapKey={guardMode ? "guard" : "webcam"}>
    {guardMode ? <GuardHome {...p} /> : <>
    <div className="camos-start" data-tone={line.tone}>
      {p.pc
        ? <button className="console-connect-button" data-testid="camos-start" onClick={p.onStart}><Video size={20} aria-hidden="true" /><span>Start camera</span></button>
        : <button className="console-connect-button" data-testid="camos-connect" onClick={p.onConnect}><Monitor size={20} aria-hidden="true" /><span>Connect to PC</span></button>}
      <div className="camos-status" data-tone={line.tone} role="status"><span className="camos-status-dot" aria-hidden="true" />
        <SwapIn swapKey={line.text}><span>{line.text}</span></SwapIn>
        {line.tone === "warn" && <SeeWhy title={line.text} reason={pcWhy(p.pc, p.pcStatus)} />}</div>
      {p.pc && <p className="camos-status-actions">
        {p.pcStatus.status !== "checking" && <button className="camos-link" onClick={p.onCheck}>Check again</button>}
        <button className="camos-link" onClick={p.onConnect}>{p.pcStatus.status === "badkey" ? "Scan again" : "Change PC"}</button>
      </p>}
    </div>
    {/* Owner, 2026-12-05: the heat picker and the long "not answering" text left the Camera tab. Heat lives in
        Settings → Phone; the reason opens from "See why?" beside the status, as in GamepadOS. */}
    <div className="calm-section-heading"><h2>On your PC</h2></div>
    <ol className="calm-steps">
      <li className="calm-step"><span className="calm-step-number" aria-hidden="true">1</span><div><h2>Open OSapp Server</h2><p>Same Wi-Fi as this phone.</p></div></li>
      <li className="calm-step"><span className="calm-step-number" aria-hidden="true">2</span><div><h2>Pick “CamOS Camera”</h2><p>In Zoom, Meet or Teams.</p></div></li>
    </ol>

    {/* HD for 45 minutes from one ad. Premium users already have HD. */}
    <div className="calm-section-heading camos-gap"><h2>HD</h2></div>
    <SwapIn swapKey={p.premium ? "premium" : p.adHd ? "active" : "offer"}>
      {p.premium
        ? <div className="console-plan-card camos-hd-card" data-plan="LIFETIME"><div className="camos-hd-row"><Crown size={18} aria-hidden="true" />
            <p className="text-sm font-bold calm-ink">Premium · HD always</p></div></div>
        : p.adHd
        ? <div className="console-plan-card camos-hd-card" data-plan="AD"><div className="camos-hd-row"><Timer size={18} aria-hidden="true" />
            <p className="text-sm font-bold calm-ink calm-grow">HD on · {left} min left</p></div>
            <div className="camos-hd-meter"><span style={{ transform: `scaleX(${Math.min(1, left / HD_MINUTES)})` }} /></div></div>
        : <div className="console-plan-card camos-hd-card" data-plan="AD">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold calm-ink">1080p · {HD_MINUTES} min</p>
              <p className="console-plan-price text-xl font-bold shrink-0">Free</p>
            </div>
            <button className="console-plan-buy mt-3 w-full py-3 rounded-xl text-sm font-semibold transition-colors" data-testid="camos-watch-ad" onClick={p.onWatchAd} disabled={p.adLoading}><Play size={14} aria-hidden="true" /> {p.adLoading ? "Loading…" : "Watch an ad"}</button>
            <button className="camos-link camos-premium-link" onClick={p.goPremium}><Crown size={14} aria-hidden="true" />Or go Premium</button>
          </div>}
    </SwapIn>
    </>}
    </SwapIn>
    {/* From the portal and Google Play (src/kit): nothing is drawn unless there is something to say. */}
    <div className="camos-kit"><UpdateCard /><TesterCards /><Banners onAction={p.act} /></div>
  </div>;
}

/** The security camera's home (owner, 2026-12-03): start it, where clips go, motion recording, and a full phone. */
function GuardHome(p: DashProps & { openSettings: () => void; openHeat: () => void }) {
  const store = STORE_CHOICES.find((c) => c.value === (p.pc ? p.s.guardStore : "phone")) ?? STORE_CHOICES[0];
  const motionOn = p.premium && p.s.guardMotion;
  return <>
    <div className="camos-start" data-tone="ok">
      <button className="console-connect-button" data-testid="guard-start" onClick={p.onStartGuard}><ShieldCheck size={20} aria-hidden="true" /><span>Start security camera</span></button>
      <div className="camos-status" data-tone={p.pc ? "ok" : "none"} role="status"><span className="camos-status-dot" aria-hidden="true" />
        <span>{p.pc ? `PC can watch live · ${p.pc.ip}` : "Works without a PC"}</span></div>
    </div>

    <div className="calm-section-heading"><h2>Save clips to</h2></div>
    <div className="console-plan-card camos-heat-card camos-guard-card">
      <ChoiceBar label="Save clips to" value={store.value}
        onChoose={(v) => { if (v !== "phone" && !p.pc) { p.showToast("Pair a PC first."); return; } p.set({ guardStore: v }); }}
        choices={STORE_CHOICES.map((c) => ({ value: c.value, label: c.label, testId: `guard-store-${c.value}` }))} />
      <SwapIn swapKey={store.value}><p className="camos-heat-detail">{store.detail}</p></SwapIn>
      {!p.pc && <button className="camos-link" onClick={p.onConnect}><Monitor size={14} aria-hidden="true" />Pair a PC</button>}
    </div>

    <div className="calm-section-heading camos-gap"><h2>Recording</h2></div>
    <div className="calm-settings-panel">
      <CalmSwitch label="Record on motion" detail={p.premium ? "From 5 s before to 15 s after." : "Premium. Record now is free."}
        on={motionOn} onChange={(v) => p.premium ? p.set({ guardMotion: v }) : p.goPremium()} />
      <Collapse open={motionOn}>
        <div className="calm-setting-detail"><h3>How much movement</h3>
          <ChoiceBar label="Motion sensitivity" value={p.s.guardSens} onChoose={(v) => p.set({ guardSens: v })}
            choices={SENS_CHOICES.map((c) => ({ value: c.value, label: c.label, testId: `guard-sens-${c.value}` }))} />
          <p className="camos-heat-detail">{p.s.guardSens === "low" ? "Big movement only." : p.s.guardSens === "high" ? "Small movement too." : "People and pets. Recommended."}</p>
        </div>
      </Collapse>
      <div className="calm-setting-detail"><h3>When the phone is full</h3>
        <ChoiceBar label="When the phone is full" value={p.s.guardFull} onChoose={(v) => p.set({ guardFull: v })}
          choices={[{ value: "delete", label: "Delete oldest", testId: "guard-full-delete" }, { value: "pause", label: "Pause", testId: "guard-full-pause" }]} />
        <p className="camos-heat-detail">{p.s.guardFull === "delete" ? "Only old CamOS clips. Never your other videos." : "Stops saving. Deletes nothing."}</p>
      </div>
    </div>

    {/* Owner, 2026-12-08: the webcam's "Low-light boost", named for what a security camera needs. Premium; off by default. */}
    <div className="calm-section-heading camos-gap"><h2>At night</h2></div>
    <div className="calm-settings-panel">
      <CalmSwitch label="Night view" detail={p.premium ? "Brightens dark rooms." : "Premium. Brightens dark rooms."}
        on={p.premium && p.s.lowLight} onChange={(v) => p.premium ? p.set({ lowLight: v }) : p.goPremium()} />
    </div>
    <p className="camos-status-actions camos-guard-links">
      <button className="camos-link" onClick={() => { try { bridge()?.openClips?.(); } catch { /* older phone side */ } }}><FolderOpen size={14} aria-hidden="true" />Saved clips</button>
      {!p.premium && <button className="camos-link" onClick={p.goPremium}><Crown size={14} aria-hidden="true" />Get Premium</button>}
    </p>
  </>;
}

// ─── Settings tab: Premium + every camera setting (GamepadOS settings sections, rows, switches, sliders) ────────
/** Same markup as GamepadOS's settings slider (calm-range), so it looks and moves the same. */
function CamRange({ label, detail, min, max, step = 1, value, shown, onChange, testId }: {
  label: string; detail?: string; min: number; max: number; step?: number; value: number; shown: string; onChange: (n: number) => void; testId?: string;
}) {
  const id = useId();
  return <div className="calm-range"><div><label htmlFor={id}>{label}</label><output htmlFor={id}>{shown}</output></div>
    <input data-testid={testId} id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown}
      style={{ "--pct": `${((value - min) / (max - min || 1)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    {detail && <p>{detail}</p>}</div>;
}

/** What this phone's cameras offer to apps (frame rates, high-speed modes, fastest rate per size). For support:
 *  it shows whether 1080p60 / 4K are possible for CamOS on this phone. */
function CameraReport() {
  const [open, setOpen] = useState(false);
  const text = useMemo(() => { try { return open ? bridge()?.cameraReport?.() ?? "Open CamOS on your phone to see this." : ""; } catch { return ""; } }, [open]);
  return <>
    <div className="calm-setting-row"><div className="calm-grow"><span className="calm-setting-label">Camera report</span>
      <p>Sizes and frame rates.</p></div>
      <button className="calm-text-button" onClick={() => setOpen((v) => !v)} aria-expanded={open}>{open ? "Hide" : "Show"}</button></div>
    <Collapse open={open}><pre className="camos-report">{text}</pre></Collapse>
  </>;
}

const premiumBadge = <span className="camos-badge"><Crown size={11} aria-hidden="true" />Premium</span>;

/** Settings pages (owner, 2026-12-03: "several options in settings: remove unnecessary ones, combine similar ones").
 *  Was 10 pages; now Camera (video + lens + light, rare options under Advanced), Effects, Phone (heat + screen),
 *  Account & Premium, About (with Your PC). */
export type SettingsPage = "menu" | "camera" | "effects" | "phone" | "language" | "account" | "about";

/** Settings = a short list of categories (GamepadOS's chevron rows); each opens its own page (owner, 2026-11-21:
 *  "divide the settings based on the category and type, so that users can handle easily"). */
function TabSettings(p: DashProps) {
  const { s, set, lens } = p;
  const { lang, choice } = useLang();
  const version = (() => { try { return bridge()?.version() ?? "browser preview"; } catch { return ""; } })();
  // EEA/UK: Google requires a way back to the ad consent form. Elsewhere the row isn't shown.
  const adPrivacy = (() => { try { return bridge()?.adPrivacyOptionsRequired?.() ?? false; } catch { return false; } })();
  const fpsChoices = [15, 24, 30, 60] as const;
  const can60 = lens.fps.includes(60);
  const lock60 = false;   // 60 fps is for every plan wherever the camera can film it (owner, 2026-11-23)
  const fpsNow = s.fps === 60 && !can60 ? 30 : s.fps;
  const lockedTap = (what: string) => { p.showToast(`${what} is part of Premium.`); p.goPremium(); };
  const chooseQuality = (v: string) => {
    const q = Number(v) as Settings["quality"];
    if (q === 1080 && !p.hdAllowed) { p.showToast("1080p: watch an ad on the Camera tab, or get Premium."); return; }
    set({ quality: q });
  };
  const panel = (body: React.ReactNode, cls = "") => <div className={`calm-settings-panel ${cls}`}>{body}</div>;
  const wbName: Record<string, string> = { auto: "Auto", daylight: "Sunny", cloudy: "Cloudy", incandescent: "Bulb", fluorescent: "Tube light" };
  const lookName = LOOKS.find((l) => l.value === s.look)?.label ?? "None";
  const q = s.quality === 1080 && !p.hdAllowed ? 720 : s.quality;
  // Owner, 2026-12-08: the two modes must feel different. Security camera hides what only matters on a video call
  // (Effects page, picture shape, mirror, Light my face, call tuning); Night view sits on its home instead.
  const guard = s.useAs === "guard";

  const [advanced, setAdvanced] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const user = p.account.session?.user;
  const planWord = p.account.pack ? "The Pack" : p.premium ? "CamOS Lifetime" : "Free plan";
  const accountCard = () => user && <section className="calm-account-card camos-account-card" data-testid="account-card">
    <div className="calm-acc-head">
      <div className="calm-acc-avatar" aria-hidden="true">{(user.displayName || user.email).trim().charAt(0).toUpperCase()}</div>
      <div className="min-w-0 flex-1">
        <h2 className="calm-acc-name">{user.displayName || "OS account"}</h2>
        <p className="calm-acc-mail"><span>{user.email}</span></p>
      </div>
    </div>
    <div className="camos-acc-plan"><Crown size={15} aria-hidden="true" /><span className="calm-grow">{planWord}</span>
      <button className="calm-text-button" onClick={() => p.account.refresh()} disabled={p.account.checking}>{p.account.checking ? "Checking…" : "Refresh"}</button></div>
  </section>;

  const pages: { id: Exclude<SettingsPage, "menu">; title: string; Icon: typeof Video; tone?: string; summary: string; badge?: boolean; body: () => React.ReactNode }[] = [
    // ── Camera: what the camera films and sends. Everyday choices first; the rest under "Advanced". ──
    { id: "camera", title: "Camera", Icon: Video, tone: "blue",
      summary: `${lensShort(lens)} · ${q}p · ${fpsNow} fps${s.flipOut && !guard ? " · Mirrored" : ""}${lens.flash && s.torch ? " · Flashlight on" : ""}`,
      body: () => panel(<>
      {p.lenses.length > 1 && <div className="calm-setting-detail camos-first"><h3>Lens</h3>
        <ChoiceBar label="Lens" value={lens.id} onChoose={(id) => { const l = p.lenses.find((x) => x.id === id); if (l) set({ cameraId: l.id, front: l.front, zoom: 1, torch: l.flash && s.torch }); }}
          choices={p.lenses.map((l) => ({ value: l.id, label: lensShort(l), testId: `s-lens-${l.id}` }))} />
      </div>}
      <div className={`calm-setting-detail${p.lenses.length > 1 ? "" : " camos-first"}`}><h3>Quality</h3>
        <ChoiceBar label="Picture quality" value={String(s.quality)} onChoose={chooseQuality}
          choices={[{ value: "480", label: "480p", testId: "s-q-480" }, { value: "720", label: "720p", testId: "s-q-720" },
            { value: "1080", label: <>1080p<span className="camos-hd">{p.hdAllowed ? "HD" : <Lock size={9} />}</span></>, testId: "s-q-1080" }]} />
        <SwapIn swapKey={String(s.quality)}><p>{QUALITY_HELP[s.quality]}</p></SwapIn>
      </div>
      <div className="calm-setting-detail"><h3>Frame rate</h3>
        <ChoiceBar label="Frame rate" value={String(s.fps)} onChoose={(v) => (v === "60" && lock60 ? lockedTap("60 fps on this phone") : set({ fps: Number(v) as Settings["fps"] }))}
          choices={fpsChoices.map((f) => ({ value: String(f), label: f === 60 && lock60 ? <>{f} fps<span className="camos-hd"><Lock size={9} /></span></> : `${f} fps`, testId: `s-fps-${f}` }))} />
        <SwapIn swapKey={`${s.fps}-${can60}-${lock60}`}><p>{s.fps >= 60 ? (!can60 ? "This lens can't do 60. Using 30."
            : lens.direct60 ? "Slow-motion mode: best in bright light. Effects pause."
            : "Smoothest. Uses more battery.")
          : s.fps <= 15 ? "Saves battery. Choppy motion." : "Standard for webcams."}</p></SwapIn>
      </div>
      {!guard && <div className="calm-setting-detail"><h3>Picture shape</h3>
        <ChoiceBar label="Picture shape" value={s.shape} onChoose={(v) => set({ shape: v })}
          choices={[{ value: "auto", label: "Auto", testId: "s-shape-auto" }, { value: "landscape", label: "Wide", testId: "s-shape-wide" }, { value: "portrait", label: "Tall", testId: "s-shape-tall" }]} />
      </div>}
      {lens.zoomMax > lens.zoomMin && <CamRange label="Zoom" min={lens.zoomMin} max={lens.zoomMax} step={0.1} value={Math.min(Math.max(s.zoom, lens.zoomMin), lens.zoomMax)} shown={`${s.zoom.toFixed(1)}×`}
        onChange={(v) => set({ zoom: v })} testId="s-zoom" />}
      {lens.evMax > lens.evMin && <CamRange label="Brightness" min={lens.evMin} max={lens.evMax} value={s.ev} shown={fmtEv(s.ev, lens.evStep)} onChange={(v) => set({ ev: v })} testId="s-ev" />}
      {!guard && <CalmSwitch label="Mirror the picture" detail="Flips what the PC gets." on={s.flipOut} onChange={(v) => set({ flipOut: v })} />}
      {lens.flash && <CalmSwitch label="Flashlight" detail="Back camera only." on={s.torch} onChange={(v) => set({ torch: v })} />}

      {/* Advanced: right for some users, but not what most people need to see every time. */}
      {/* Same button as GamepadOS's "More settings" (owner, 2026-12-05: the old row didn't look like a button). */}
      <button type="button" className="calm-help-toggle camos-advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)} data-testid="s-advanced">
        <span className="calm-help-chevron" aria-hidden="true"><ChevronRight size={16} /></span>{advanced ? "Fewer settings" : "Advanced settings"}
      </button>
      <Collapse open={advanced}>
        <div className="calm-setting-detail"><h3>Focus</h3>
          <ChoiceBar label="Focus" value={lens.manualFocus ? s.focus : "auto"} onChoose={(v) => set({ focus: v })}
            choices={[{ value: "auto", label: "Auto", testId: "s-focus-auto" }, ...(lens.manualFocus ? [{ value: "manual" as const, label: "Manual", testId: "s-focus-manual" }] : [])]} />
          {!lens.manualFocus && <p>{lens.fixedFocus === false ? "Autofocus only on this lens." : "Fixed focus on this lens."}</p>}
        </div>
        <Collapse open={lens.manualFocus && s.focus === "manual"}>
          <CamRange label="Focus distance" min={0} max={100} value={Math.round(s.focusDistance * 100)} shown={s.focusDistance < 0.05 ? "Far" : s.focusDistance > 0.9 ? "Closest" : `${Math.round(s.focusDistance * 100)}%`}
            onChange={(v) => set({ focusDistance: v / 100 })} testId="s-focus-distance" />
        </Collapse>
        <CalmSwitch label="Automatic bitrate" on={s.bitrate === 0} onChange={(v) => set({ bitrate: v ? 0 : 6000 })} />
        <Collapse open={s.bitrate !== 0}>
          <CamRange label="Bitrate" min={1000} max={20000} step={500} value={s.bitrate || 6000} shown={`${((s.bitrate || 6000) / 1000).toFixed(1)} Mbit/s`}
            detail="Higher = sharper, needs strong Wi-Fi." onChange={(v) => set({ bitrate: v })} testId="s-bitrate" />
        </Collapse>
        <CalmSwitch label="Smooth Wi-Fi mode" detail="Fewer freezes on weak Wi-Fi." on={s.udp} onChange={(v) => set({ udp: v })} />
        <div className="calm-setting-detail"><h3>White balance</h3>
          <ChoiceBar label="White balance" value={s.wb} onChoose={(v) => set({ wb: v })}
            choices={[{ value: "auto", label: "Auto" }, { value: "daylight", label: "Sunny" }, { value: "cloudy", label: "Cloudy" }, { value: "incandescent", label: "Bulb" }, { value: "fluorescent", label: "Tube light" }].map((c) => ({ ...c, testId: `s-wb-${c.value}` }))} />
        </div>
        <div className="calm-setting-detail"><h3>Anti-flicker</h3>
          <ChoiceBar label="Anti-flicker" value={s.antiband} onChoose={(v) => set({ antiband: v })}
            choices={[{ value: "auto", label: "Auto" }, { value: "50", label: "50 Hz" }, { value: "60", label: "60 Hz" }, { value: "off", label: "Off" }].map((c) => ({ ...c, testId: `s-ab-${c.value}` }))} />
          <p>India and Europe: 50 Hz.</p>
        </div>
        <div className="calm-setting-detail"><h3>Noise reduction</h3>
          <ChoiceBar label="Noise reduction" value={s.nr} onChoose={(v) => set({ nr: v })}
            choices={[{ value: "off", label: "Off" }, { value: "normal", label: "Normal" }, { value: "strong", label: "Strong" }].map((c) => ({ ...c, testId: `s-nr-${c.value}` }))} />
        </div>
        {lens.stabilize && <CalmSwitch label="Stabilisation" detail="Steadier, slightly softer." on={s.stabilize} onChange={(v) => set({ stabilize: v })} />}
        {!guard && <CalmSwitch label="Light my face" detail="Exposure follows your face." on={s.faceExposure} onChange={(v) => set({ faceExposure: v })} />}
        {!guard && <CalmSwitch label="Phone's video-call tuning" detail="May soften the picture." on={s.callTuning} onChange={(v) => set({ callTuning: v })} />}
      </Collapse>
      </>) },
    // ── Effects (Premium): looks, smoothing, low light, blur, auto-framing. ──
    { id: "effects", title: "Effects", Icon: Sparkles, tone: "violet", badge: !p.premium,
      summary: p.premium ? [lookName !== "None" ? lookName : "", s.smooth ? `Smoothing ${Math.round(s.smooth * 100)}%` : "", s.lowLight ? "Low-light boost" : "", s.blur ? "Background blur" : "", s.autoFrame ? "Auto-framing" : ""].filter(Boolean).join(" · ") || "None on" : "Looks, blur, auto-framing",
      body: () => panel(<>
      <div className="calm-setting-detail camos-first"><h3>Colour look</h3>
        <ChoiceBar label="Colour look" value={p.premium ? s.look : "none"} onChoose={(v) => p.premium ? set({ look: v }) : lockedTap("Colour looks")}
          choices={LOOKS.map((l) => ({ value: l.value, label: l.label, testId: `s-look-${l.value}` }))} />
      </div>
      <CamRange label="Face smoothing" min={0} max={100} step={5} value={p.premium ? Math.round(s.smooth * 100) : 0} shown={!p.premium || s.smooth === 0 ? "Off" : `${Math.round(s.smooth * 100)}%`}
        onChange={(v) => p.premium ? set({ smooth: v / 100 }) : lockedTap("Face smoothing")} testId="s-smooth" />
      <CalmSwitch label="Low-light boost" detail="Brightens dark rooms." on={p.premium && s.lowLight} onChange={(v) => p.premium ? set({ lowLight: v }) : lockedTap("Low-light boost")} />
      <CalmSwitch label="Background blur" detail={blurAvailable() ? "Blurs the room behind you." : blurBlockedWhy()}
        on={p.premium && s.blur && blurAvailable()} onChange={(v) => !blurAvailable() ? p.showToast(blurBlockedWhy()) : p.premium ? set({ blur: v }) : lockedTap("Background blur")} />
      <Collapse open={p.premium && s.blur}>
        <CamRange label="Blur strength" min={0} max={100} step={10} value={Math.round(s.blurStrength * 100)} shown={s.blurStrength < 0.35 ? "Light" : s.blurStrength > 0.7 ? "Strong" : "Medium"}
          onChange={(v) => set({ blurStrength: v / 100 })} testId="s-blur-strength" />
      </Collapse>
      <CalmSwitch label="Auto-framing" detail="Keeps your face centred."
        on={p.premium && s.autoFrame && autoFrameAvailable()} onChange={(v) => !autoFrameAvailable() ? p.showToast(AUTOFRAME_BLOCKED) : p.premium ? set({ autoFrame: v }) : lockedTap("Auto-framing")} />
      </>, p.premium ? "" : "camos-locked") },
    // ── Phone: heat and the phone's own screen (was two pages). Nothing here changes what the PC gets. ──
    { id: "phone", title: "Phone", Icon: Smartphone,
      summary: `${HEAT_RULES.find((r) => r.value === s.heatRule)?.label ?? "Keep quality"} · ${s.autoDim ? "Dims" : "Screen on"}`,
      body: () => <div className="space-y-2">
        <HeatRulePicker s={s} set={set} />
        {panel(<>
        <CalmSwitch label="Dim the screen after 30 s" detail="Webcam and security camera. Tap to wake it." on={s.autoDim} onChange={(v) => set({ autoDim: v })} />
        {p.lenses.some((l) => l.front) && <CalmSwitch label="Mirror the front preview" detail="Only on this phone." on={s.mirror} onChange={(v) => set({ mirror: v })} />}
        <div className="calm-setting-detail"><h3>When the phone warms up</h3>
          <p>Used as it heats, undone as it cools.</p></div>
        <CalmSwitch label="Preview at half speed" on={s.heatPreview} onChange={(v) => set({ heatPreview: v })} />
        <CalmSwitch label="Dim the screen" on={s.heatDim} onChange={(v) => set({ heatDim: v })} />
        <CalmSwitch label="Hide the preview until tapped" on={s.heatHide} onChange={(v) => set({ heatHide: v })} />
        </>)}
      </div> },
    // ── Language: the shared list; only once CamOS's own words are translated (camos/i18n). ──
    ...(languagesOn() ? [{ id: "language" as const, title: "Language", Icon: Globe,
      summary: choice === "auto" ? "Automatic" : LANGS.find((l) => l.code === lang)?.name ?? "English",
      body: () => panel(<LanguageList open onPick={() => p.setPage("menu")} />) }] : []),
    // ── Account & Premium (was two pages). ──
    { id: "account", title: "Account & Premium", Icon: Crown,
      summary: user ? planWord : "Not signed in",
      body: () => !user && signingIn
        // Signed out and asked to sign in: the form alone, with a way back (GamepadOS's own sign-in screen).
        ? <div className="calm-account camos-account">
            <AccountAuth copy={{ eyebrow: "OS ACCOUNT", signin: "One account for CamOS and GamepadOS.", create: "One account for CamOS and GamepadOS." }} />
          </div>
        : <div className="calm-account camos-account space-y-3">
            {accountCard()}
            {/* Two plans, both paid once (owner, 2026-11-29). Prices come from Google Play. */}
            {!p.account.pack && <PlanCard title="CamOS Lifetime" tag="This app" price={p.prices.camos_lifetime}
              perks={["1080p HD and no watermark", "All effects, no ads", "Yours forever"]}
              state={p.premium ? "active" : "buy"} signedIn={!!user} onBuy={() => user ? p.onBuy("camos_lifetime") : setSigningIn(true)} />}
            <PlanCard title="The Pack" tag="Every app" price={p.prices.camos_pack} highlight
              perks={["CamOS Lifetime", "GamepadOS unlimited", "Every app we make next"]}
              state={p.account.pack ? "active" : "buy"} signedIn={!!user} onBuy={() => user ? p.onBuy("camos_pack") : setSigningIn(true)} />
            {!user && <button className="calm-signin-line" data-testid="camos-signin-line" onClick={() => setSigningIn(true)}>Have an account? <b>Sign in</b></button>}
            {p.testBuild && <div className="calm-settings-panel"><CalmSwitch label="Test build: pretend Premium" on={p.premium} onChange={p.setPremium} /></div>}
            {/* Google Play: an app where you can make an account must let you delete it in the app. */}
            {user && panel(<>
              <button className="calm-setting-row camos-row-button" onClick={() => p.account.signOut()}><span className="calm-setting-label calm-grow">Sign out</span></button>
              <DeleteAccountRow email={user.email}
                note={<>Erases {user.email}, and any Premium or Pack on it, in every app. This can't be undone.</>} />
            </>)}
          </div> },
    // ── About, with the paired PC (was its own page). ──
    { id: "about", title: "About", Icon: Info, summary: `${/^\d/.test(version) ? `v${version}` : "CamOS"} · ${p.pc ? "PC paired" : "No PC"}`,
      body: () => panel(<>
      <div className="calm-setting-row camos-first"><div className="calm-grow"><span className="calm-setting-label">{p.pc ? `Paired with ${p.pc.ip}` : "No PC paired"}</span>
        <p>{p.pc ? "Shared with GamepadOS." : "Scan the QR in OSapp Server."}</p></div>
        {p.pc ? <button className="calm-text-button" onClick={p.onForget}>Forget</button> : <button className="calm-text-button" onClick={p.onConnect}>Pair</button>}
      </div>
      <div className="calm-setting-row"><div className="calm-grow"><span className="calm-setting-label">CamOS</span><p>Version {version}</p></div></div>
      {adPrivacy && <div className="calm-setting-row"><div className="calm-grow"><span className="calm-setting-label">Ad privacy choices</span>
        <p>Change your ad choices.</p></div>
        <button className="calm-text-button" onClick={() => bridge()?.showAdPrivacyOptions?.()}>Open</button></div>}
      <CameraReport />
      </>) },
  ];
  const shown = guard ? pages.filter((x) => x.id !== "effects") : pages;
  const open = shown.find((x) => x.id === p.page);

  // Same feel as the Camera tab (calm-swap-in, 0.22 s): the new page shows at once and glides in; nothing waits
  // for the old page to leave. No glide on the very first paint (the tab's own fade covers that).
  // The class is chosen only when the page CHANGES (owner, 2026-12-05: "settings renders twice"). It used to be
  // worked out on every render, so the first unrelated update after opening (the PC check answering, the account
  // check, notifications arriving) switched "" → "camos-menu-in" and the menu slid in a second time.
  const prevPage = useRef(p.page);
  const animRef = useRef("");
  if (prevPage.current !== p.page) { prevPage.current = p.page; animRef.current = open ? "camos-page-in" : "camos-menu-in"; }
  const anim = animRef.current;
  return <div className="calm-settings camos-settings">
      {!open
        ? <div key="menu" className={anim}>
            <h1 className="sr-only">Settings</h1>
            <div className="calm-settings-panel camos-menu">
              {shown.map(({ id, title, Icon, tone, summary, badge }) =>
                <button key={id} type="button" className="calm-setting-row camos-menu-row" data-tone={tone} data-testid={`settings-${id}`} onClick={() => p.setPage(id)}>
                  <span className="camos-menu-icon" aria-hidden="true"><Icon size={18} /></span>
                  <div className="calm-grow"><span className="calm-setting-label">{title}{badge && premiumBadge}</span><p>{summary}</p></div>
                  <span className="calm-help-chevron" aria-hidden="true"><ChevronRight size={18} /></span>
                </button>)}
            </div>
          </div>
        : <div key={open.id} className={anim}>
            <div className="camos-page-head">
              <button className="calm-icon-button" onClick={() => (open.id === "account" && signingIn && !user ? setSigningIn(false) : p.setPage("menu"))} aria-label="Back" data-testid="settings-back"><ArrowLeft size={20} aria-hidden="true" /></button>
              <h1><open.Icon size={18} aria-hidden="true" />{open.title}{open.badge && premiumBadge}</h1>
            </div>
            <section className="calm-settings-section" data-tone={open.tone}>{open.body()}</section>
          </div>}
  </div>;
}

// ─── Connect screen (same layout as GamepadOS's CalmConnect) ────────────────────────────────────────────────────
function ConnectScreen({ scanning, setScanning, onBack, onManual, usbSearch, onUsb }: {
  scanning: boolean; setScanning: (v: boolean) => void; onBack: () => void; onManual: (pc: PC) => void;
  usbSearch: "idle" | "searching" | "failed"; onUsb: () => void;
}) {
  const [method, setMethod] = useState<"wireless" | "wired">("wireless");
  const [manual, setManual] = useState(false);
  const [ip, setIp] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const scan = () => { setScanning(true); bridge()?.startScan(); };
  const closeScan = () => { bridge()?.stopScan(); setScanning(false); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = parseQR(`${ip.trim()},7777,${key.trim()}`);
    if (!found) { setError("Enter the PC IP address and the 8-character pairing key shown in OSapp Server."); return; }
    setError(""); onManual(found);
  };
  const step = (n: number, title: string, body: React.ReactNode) =>
    <li className="calm-step"><span className="calm-step-number" aria-hidden="true">{n}</span><div><h2>{title}</h2><p>{body}</p></div></li>;

  return <div className={`gp-connect gp-shell absolute inset-0 flex flex-col overflow-hidden ${scanning ? "gp-camera-active" : ""}`}>
    <ShellMotion />
    {/* Scanner <-> Connect fade through each other, exactly as in GamepadOS. */}
    <AnimatePresence mode="wait" initial={false}>
      {scanning
        ? <motion.div key="scanner" className="absolute inset-0" {...backdropIn} transition={FADE}><Scanner onClose={closeScan} /></motion.div>
        : <motion.div key="connect" className="flex flex-1 min-h-0 flex-col" {...backdropIn} transition={FADE}>
          <header className="calm-header calm-header-centred">
            <button className="calm-icon-button" onClick={onBack} aria-label="Back"><ArrowLeft size={22} aria-hidden="true" /></button>
            <span aria-hidden="true" /><span aria-hidden="true" />
          </header>
          <div className="console-connect-chrome">
            <h1 className="sr-only">Connect to your PC</h1>
            <ChoiceBar label="Connection method" value={method} onChoose={(v) => { setMethod(v); setError(""); }}
              choices={[{ value: "wireless", testId: "connection-wireless-button", label: <><Wifi size={18} aria-hidden="true" />Wi-Fi</> },
                        { value: "wired", testId: "connection-usb-button", label: <><Usb size={18} aria-hidden="true" />USB</> }]} />
          </div>
          <main className="calm-connect-scroll"><div className="calm-connect-content">
            <SwapIn swapKey={method}>
              {method === "wireless" ? <>
                <ol className="calm-steps">
                  {step(1, "Open OSapp Server", <>Same Wi-Fi as this phone. No server yet? On your PC, go to <b>{SITE_HOST}</b> and download it.</>)}
                  {step(2, "Scan the code on your PC", "The code appears in the OSapp Server window. It is the same code GamepadOS uses.")}
                </ol>
                <button className="calm-primary" data-testid="scan-qr-button" onClick={scan}><ScanLine size={20} aria-hidden="true" />Scan PC QR code</button>
                <button className="calm-text-button calm-manual-toggle" aria-expanded={manual} onClick={() => { setManual((v) => !v); setError(""); }}>{manual ? "Hide manual entry" : "Connect manually instead"}</button>
                <Collapse open={manual}><form className="calm-manual" onSubmit={submit}>
                  <p>Enter the IP address and pairing key shown below your PC’s QR code.</p>
                  <div className="calm-fields">
                    <label>PC IP address<input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.10" inputMode="decimal" autoComplete="off" spellCheck={false} maxLength={15} aria-invalid={!!error} /></label>
                    <label>Pairing key<input value={key} onChange={(e) => setKey(e.target.value)} placeholder="8 characters" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={8} aria-invalid={!!error} /></label>
                  </div>
                  {error && <p className="calm-error" role="alert">{error}</p>}
                  <button className="calm-primary" type="submit">Connect<ArrowRight size={18} aria-hidden="true" /></button>
                </form></Collapse>
              </> : <>
                <ol className="calm-steps">
                  {step(1, "Plug in the USB cable", "Phone to PC. Keep OSapp Server open.")}
                  {step(2, "Turn on USB tethering", <>Or USB debugging, if you use it.<button className="calm-text-button" onClick={() => bridge()?.openTetherSettings?.()}>Open tethering settings</button></>)}
                </ol>
                <button className="calm-primary" data-testid="usb-connect-button" disabled={usbSearch === "searching"} onClick={onUsb}>
                  <Usb size={20} aria-hidden="true" />{usbSearch === "searching" ? "Looking for your PC…" : "Connect over USB"}</button>
                {usbSearch === "failed" && <p className="calm-error" role="alert">No PC on the cable. Check that OSapp Server is open and USB tethering is on.</p>}
              </>}
            </SwapIn>
          </div></main>
        </motion.div>}
    </AnimatePresence>
  </div>;
}

/** GamepadOS's QR scanner, same markup and class names as Dialogs.tsx QRScanOverlay, so calm-shell.css styles both
 *  identically: dark cover with a rounded window, pulsing orange corners, sweeping laser. */
function Scanner({ onClose }: { onClose: () => void }) {
  const cover = "rgba(0,0,0,0.85)";
  return (
    <div className="gp-shell console-scanner fixed inset-0 z-50 flex flex-col items-center justify-center bg-transparent scanner-overlay-active">
      <style>{`
        @keyframes laserSweep2{0%,100%{top:0}50%{top:calc(100% - 3px)}}
        @keyframes cornerPulse2{0%,100%{opacity:0.55}50%{opacity:1}}
        .corner2{animation:cornerPulse2 2.4s ease-in-out infinite}
        .c-tl2{animation-delay:0s}.c-tr2{animation-delay:0.6s}.c-bl2{animation-delay:1.2s}.c-br2{animation-delay:1.8s}
        .laser2{position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,var(--calm-accent),var(--calm-accent),transparent);box-shadow:0 0 10px var(--calm-accent);animation:laserSweep2 3s ease-in-out infinite}
      `}</style>
      <div className="console-scanner-top absolute top-0 left-0 right-0 flex items-center justify-between z-10 px-5 pb-4 bg-black/60"
        style={{ paddingTop: "calc(var(--android-safe-top, env(safe-area-inset-top, 0px)) + 12px)" }}>
        <p className="text-sm font-bold text-primary">Scan. Pair. Stream.</p>
        <button aria-label="Close scanner" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full"
          style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}><X size={14} className="text-foreground" /></button>
      </div>
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-0 left-0 right-0" style={{ height: "calc(50% - min(36vw, 26vh))", background: cover }} />
        <div className="absolute left-0 right-0 bottom-0" style={{ top: "calc(50% + min(36vw, 26vh))", background: cover }} />
        <div className="absolute left-0" style={{ top: "calc(50% - min(36vw, 26vh))", width: "calc(50% - min(36vw, 26vh))", height: "min(72vw, 52vh)", background: cover }} />
        <div className="absolute right-0" style={{ top: "calc(50% - min(36vw, 26vh))", width: "calc(50% - min(36vw, 26vh))", height: "min(72vw, 52vh)", background: cover }} />
      </div>
      <div className="scan-window relative z-10 rounded-[24px]" style={{ width: "min(72vw,52vh)", height: "min(72vw,52vh)" }}>
        {[["top-0 left-0", "100% 100%"], ["top-0 right-0", "0% 100%"], ["bottom-0 left-0", "100% 0%"], ["bottom-0 right-0", "0% 0%"]].map(([pos, at]) => (
          <div key={pos} aria-hidden="true" className={`absolute ${pos} pointer-events-none`}
            style={{ width: 24, height: 24, background: `radial-gradient(circle at ${at}, transparent 23.5px, ${cover} 24px)` }} />
        ))}
        {[
          { pos: "top-0 left-0", cls: "c-tl2", style: { borderTop: "3px solid var(--calm-accent)", borderLeft: "3px solid var(--calm-accent)", borderRadius: "24px 0 0 0" } },
          { pos: "top-0 right-0", cls: "c-tr2", style: { borderTop: "3px solid var(--calm-accent)", borderRight: "3px solid var(--calm-accent)", borderRadius: "0 24px 0 0" } },
          { pos: "bottom-0 left-0", cls: "c-bl2", style: { borderBottom: "3px solid var(--calm-accent)", borderLeft: "3px solid var(--calm-accent)", borderRadius: "0 0 0 24px" } },
          { pos: "bottom-0 right-0", cls: "c-br2", style: { borderBottom: "3px solid var(--calm-accent)", borderRight: "3px solid var(--calm-accent)", borderRadius: "0 0 24px 0" } },
        ].map(({ pos, cls, style }) => <div key={cls} className={`corner2 ${cls} absolute ${pos} w-10 h-10`} style={style} />)}
        <div className="absolute inset-0 overflow-hidden rounded-[24px]"><div className="laser2" /></div>
        <div className="absolute inset-0 flex items-center justify-center"><QrCode size={56} style={{ color: "rgba(255,104,38,0.06)" }} /></div>
      </div>
      {!bridge() && <div className="console-browser-camera"><p>Camera pairing works in the Android app. Open OSapp Server on your PC, then scan its QR code with your phone.</p><button className="calm-text-button" onClick={onClose}>Back to connection options</button></div>}
      <div className="console-scanner-bottom absolute bottom-0 left-0 right-0 p-8 bg-black/60 text-center z-10">
        <p className="text-xs">Align the OSapp Server QR code within the frame</p>
      </div>
    </div>
  );
}

const HEAT_WORD: Record<Heat, string> = { cool: "Cool", warm: "Warm", hot: "Hot", veryhot: "Very hot" };

/** One of CamOS's two plans on the Premium page. `price` is Google Play's own text (e.g. "₹19.00"). */
function PlanCard({ title, tag, price, perks, state, signedIn, onBuy, highlight }: {
  title: string; tag: string; price?: string; perks: string[]; state: "buy" | "active" | "included"; signedIn: boolean; onBuy: () => void; highlight?: boolean;
}) {
  const inPreview = !bridge();
  return <div className="console-plan-card" data-plan={highlight ? "LIFETIME" : "AD"}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-sm font-bold calm-ink">{title} <span className="camos-plan-tag">{tag}</span></p>
        <ul className="mt-1.5 space-y-0.5">{perks.map((b) => <li key={b} className="text-xs calm-muted"><Check size={12} aria-hidden="true" />{b}</li>)}</ul></div>
      <p className="console-plan-price text-xl font-bold shrink-0">{price ?? (inPreview ? (highlight ? "₹39" : "₹19") : "")}</p>
    </div>
    <button className="console-plan-buy mt-3 w-full py-3 rounded-xl text-sm font-semibold transition-colors disabled:opacity-60" disabled={state !== "buy"} onClick={onBuy}>
      {state === "active" ? <span className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden="true" />Active</span> : state === "included" ? "In your Pack" : signedIn ? `Get ${title}` : "Sign in to buy"}</button>
    {state === "buy" && !price && !inPreview && <p className="text-xs calm-muted mt-2">Buy in the Google Play version.</p>}
  </div>;
}

/** The Heat Manager rule: three choices and what the chosen one does (main page and Settings → Heat). */
function HeatRulePicker({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  const rule = HEAT_RULES.find((r) => r.value === s.heatRule) ?? HEAT_RULES[0];
  return <div className="console-plan-card camos-heat-card">
    <ChoiceBar label="When the phone gets hot" value={rule.value} onChoose={(v) => set({ heatRule: v as HeatRule })}
      choices={HEAT_RULES.map((r) => ({ value: r.value, label: r.label, testId: `heat-${r.value}` }))} />
    <SwapIn swapKey={rule.value}><p className="camos-heat-detail">{rule.detail}</p></SwapIn>
  </div>;
}

// ─── Security camera: the picture fills the screen; status on top, a few controls at the bottom ───────────────
function GuardScreen({ g, s, set, lens, lenses, premium, pc, manual, setManual, showToast }: {
  g: GuardState; s: Settings; set: (p: Partial<Settings>) => void; lens: Lens; lenses: Lens[]; premium: boolean; pc: PC | null;
  manual: boolean; setManual: (v: boolean) => void; showToast: (m: string) => void;
}) {
  const other = lenses.find((l) => l.front !== lens.front);
  const store = pc ? s.guardStore : "phone";
  const motionOn = premium && s.guardMotion;
  // A security camera runs for hours: the screen dims 30 s after starting and after each touch (the camera keeps going).
  // Same switch as the webcam (Settings → Phone, on by default; owner 2026-12-08: one dimming rule for both modes).
  useEffect(() => {
    if (!s.autoDim) return;
    let t = window.setTimeout(() => bridge()?.dim(true), 30_000);
    const poke = () => { clearTimeout(t); t = window.setTimeout(() => bridge()?.dim(true), 30_000); };
    window.addEventListener("pointerdown", poke);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", poke); };
  }, [s.autoDim]);
  const where = g.recording ? (g.file ? "on this phone" : "on your PC") : "";
  const text = g.error ? g.error
    : g.recording ? `${g.motionClip ? "Motion" : "Recording"} · ${clock(g.sinceMs)}${where ? ` · ${where}` : ""}`
    : g.motionNow ? "Movement seen"
    : motionOn ? (store === "pc" && !g.pc ? "Waiting for your PC to record" : "Watching for movement")
    : "Camera on";
  const state = g.error ? "error" : g.recording ? "rec" : "live";
  return <div className="gp-shell camos-live">
    <ShellMotion />
    <motion.div className="camos-pill" data-state={state} {...cardIn} transition={SPRING} role="status">
      <span className="camos-dot" aria-hidden="true" />
      <SwapIn swapKey={state + (g.motionNow ? "m" : "")} className="camos-pill-text">{text}</SwapIn>
    </motion.div>
    <motion.div className="camos-guard-info" {...cardIn} transition={SPRING}>
      <span data-on={g.pc}><Monitor size={13} aria-hidden="true" />{pc ? (g.pc ? "PC watching" : "PC not connected") : "No PC"}</span>
      <span><HardDrive size={13} aria-hidden="true" />{g.clips} {g.clips === 1 ? "clip" : "clips"} on phone</span>
      {motionOn && g.lastMotionSec >= 0 && !g.motionNow && !g.motionClip && <span>Last movement {ago(g.lastMotionSec)}</span>}
    </motion.div>

    <motion.nav className="camos-bar" aria-label="Security camera controls" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: .05 }}>
      {other && <button className="calm-icon-button" onClick={() => set({ front: other.front, cameraId: other.id, zoom: 1, torch: false })} aria-label="Switch camera"><SwitchCamera size={20} /></button>}
      {lens.flash && <button className="calm-icon-button" data-on={s.torch} onClick={() => set({ torch: !s.torch })} aria-label={s.torch ? "Flashlight off" : "Flashlight on"}>{s.torch ? <FlashlightOff size={20} /> : <Flashlight size={20} />}</button>}
      <button className="calm-icon-button camos-rec" data-on={manual} data-testid="guard-record" aria-pressed={manual}
        onClick={() => { if (!manual && store === "pc" && !g.pc) { showToast("Your PC isn't connected, and clips are set to save on the PC only."); return; } setManual(!manual); }}
        aria-label={manual ? "Stop recording" : "Record now"}>{manual ? <Square size={16} /> : <Circle size={18} />}</button>
      <button className="calm-icon-button" onClick={() => { try { bridge()?.openClips?.(); } catch { /* older phone side */ } }} aria-label="See saved clips"><FolderOpen size={20} /></button>
      <button className="calm-icon-button" onClick={() => bridge()?.dim(true)} aria-label="Dim screen (keeps watching)"><Moon size={20} /></button>
      <button className="calm-primary camos-stop" onClick={() => bridge()?.stop()}><Square size={14} aria-hidden="true" />Stop</button>
    </motion.nav>
  </div>;
}

// ─── Live: the picture fills the screen; the camera controls float over it ─────────────────────────────────────
function LiveScreen({ live, s, set, lens, lenses, premium, hdAllowed, goPremium, showToast, onReshape }: {
  live: LiveState; s: Settings; set: (p: Partial<Settings>) => void; lens: Lens; lenses: Lens[]; premium: boolean; hdAllowed: boolean;
  goPremium: () => void; showToast: (m: string) => void; onReshape: (shape: "landscape" | "portrait") => void;
}) {
  const portraitNow = live.portrait ?? s.shape === "portrait";
  const [panel, setPanel] = useState(false);
  const isLive = live.state === "live";
  const q = s.quality === 1080 && !hdAllowed ? 720 : s.quality;
  const other = lenses.find((l) => l.front !== lens.front);
  // Auto-dim (Settings → While streaming): 30 s after going live, and again 30 s after each touch.
  useEffect(() => {
    if (!s.autoDim || !isLive) return;
    let t = window.setTimeout(() => bridge()?.dim(true), 30_000);
    const poke = () => { clearTimeout(t); t = window.setTimeout(() => bridge()?.dim(true), 30_000); };
    window.addEventListener("pointerdown", poke);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", poke); };
  }, [s.autoDim, isLive]);

  return <div className="gp-shell camos-live">
    <ShellMotion />
    <motion.div className="camos-pill" data-state={live.state} {...cardIn} transition={SPRING}>
      <span className="camos-dot" aria-hidden="true" />
      <SwapIn swapKey={isLive ? "live" : "wait"} className="camos-pill-text">
        {isLive ? <>Live · {live.height || q}p · {live.fps || "…"} fps{live.kbps ? ` · ${(live.kbps / 1000).toFixed(1)} Mbit/s` : ""}</> : live.message || "Connecting…"}
      </SwapIn>
    </motion.div>

    {isLive && live.tempC !== undefined && <motion.button className="camos-temp" data-heat={live.heat ?? "cool"} {...cardIn} transition={SPRING}
      aria-label={`Phone temperature ${live.tempC.toFixed(1)} degrees, ${HEAT_WORD[live.heat ?? "cool"]}`}
      onClick={() => showToast(`Phone temperature: ${live.tempC!.toFixed(1)} °C (${HEAT_WORD[live.heat ?? "cool"].toLowerCase()}).${live.minutesLeft !== undefined ? ` About ${Math.max(1, Math.round(live.minutesLeft))} min before Android slows the phone down at this pace.` : ""} Under 38 °C is cool; over 42 °C is hot.${live.charging ? " It's charging, which adds heat." : ""}`)}>
      <Thermometer size={14} aria-hidden="true" />
      <span>{live.tempC.toFixed(0)}°{live.minutesLeft !== undefined && live.minutesLeft <= 30 && live.heat !== "cool" ? ` · ${Math.max(1, Math.round(live.minutesLeft))} min` : ""}</span>
    </motion.button>}

    <AnimatePresence>
      {/* Tap anywhere outside the panel to close it (2026-12-05: "it feels broken"). See-through, so the picture
          stays visible while adjusting brightness. */}
      {panel && <motion.button key="scrim" type="button" className="camos-panel-scrim" aria-label="Close adjustments" tabIndex={-1}
        onClick={() => setPanel(false)} {...backdropIn} transition={FADE} />}
      {panel && <motion.div key="panel" className="camos-panel" {...cardIn} transition={SPRING} role="dialog" aria-label="Camera adjustments">
        <div className="camos-panel-head"><span>Adjust picture</span>
          <button type="button" className="camos-panel-close" onClick={() => setPanel(false)} aria-label="Close adjustments"><X size={18} /></button></div>
        {lens.zoomMax > lens.zoomMin && <CamRange label="Zoom" min={lens.zoomMin} max={lens.zoomMax} step={0.1} value={Math.min(Math.max(s.zoom, lens.zoomMin), lens.zoomMax)} shown={`${s.zoom.toFixed(1)}×`} onChange={(v) => set({ zoom: v })} testId="live-zoom" />}
        {lens.evMax > lens.evMin && <CamRange label="Brightness" min={lens.evMin} max={lens.evMax} value={s.ev} shown={fmtEv(s.ev, lens.evStep)} onChange={(v) => set({ ev: v })} testId="live-ev" />}
        <div className="calm-setting-detail"><h3><Palette size={13} aria-hidden="true" /> Colour look {!premium && premiumBadge}</h3>
          <ChoiceBar className="camos-chip-scroll" label="Colour look" value={premium ? s.look : "none"} onChoose={(v) => premium ? set({ look: v }) : (showToast("Colour looks are part of Premium."), undefined)}
            choices={LOOKS.map((l) => ({ value: l.value, label: l.label, testId: `live-look-${l.value}` }))} />
        </div>
        <CamRange label="Face smoothing" min={0} max={100} step={5} value={premium ? Math.round(s.smooth * 100) : 0} shown={!premium || s.smooth === 0 ? "Off" : `${Math.round(s.smooth * 100)}%`}
          onChange={(v) => premium ? set({ smooth: v / 100 }) : showToast("Face smoothing is part of Premium.")} testId="live-smooth" />
        <CalmSwitch label="Background blur" on={premium && s.blur && blurAvailable()} onChange={(v) => !blurAvailable() ? showToast(blurBlockedWhy()) : premium ? set({ blur: v }) : showToast("Background blur is part of Premium.")} />
        <CalmSwitch label="Mirror the picture" on={s.flipOut} onChange={(v) => set({ flipOut: v })} />
        {/* The heat rule left this panel (owner, 2026-12-08: one place per setting) — it lives in Settings → Phone. */}
        <CalmSwitch label="Auto-framing" on={premium && s.autoFrame && autoFrameAvailable()} onChange={(v) => !autoFrameAvailable() ? showToast(AUTOFRAME_BLOCKED) : premium ? set({ autoFrame: v }) : showToast("Auto-framing is part of Premium.")} />
        {!premium && <button className="calm-text-button camos-premium-link" onClick={goPremium}><Crown size={14} aria-hidden="true" />See Premium</button>}
      </motion.div>}
    </AnimatePresence>

    <motion.nav className="camos-bar" aria-label="Camera controls" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: .05 }}>
      {other && <button className="calm-icon-button" onClick={() => set({ front: other.front, cameraId: other.id, zoom: 1, torch: false })} aria-label="Switch camera"><SwitchCamera size={20} /></button>}
      {lens.flash && <button className="calm-icon-button" data-on={s.torch} onClick={() => set({ torch: !s.torch })} aria-label={s.torch ? "Flashlight off" : "Flashlight on"}>{s.torch ? <FlashlightOff size={20} /> : <Flashlight size={20} />}</button>}
      <button className="calm-icon-button" data-testid="live-reshape" disabled={!isLive} onClick={() => onReshape(portraitNow ? "landscape" : "portrait")}
        aria-label={portraitNow ? "Switch to a wide picture" : "Switch to a tall picture"}>{portraitNow ? <RectangleHorizontal size={20} /> : <RectangleVertical size={20} />}</button>
      <button className="calm-icon-button" data-on={panel} onClick={() => setPanel((v) => !v)} aria-label="Adjust picture" aria-expanded={panel}><SlidersHorizontal size={20} /></button>
      <button className="calm-icon-button" onClick={() => bridge()?.dim(true)} aria-label="Dim screen (keeps streaming)"><Moon size={20} /></button>
      <button className="calm-primary camos-stop" onClick={() => bridge()?.stop()}><Square size={14} aria-hidden="true" />Stop</button>
    </motion.nav>
  </div>;
}


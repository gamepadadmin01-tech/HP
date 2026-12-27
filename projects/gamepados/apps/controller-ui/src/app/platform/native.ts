import { currentLang } from "../../kit/i18n";

// ─── Native bridge façade ─────────────────────────────────────────────────────
//
// Every call into Android goes through this file. Nothing else in the UI may
// touch `window.AndroidBridge` directly.
//
// Why this exists: the bridge is 40+ methods reached as
// `(window as any).AndroidBridge?.foo?.()`, so a wrong method name is invisible
// — the optional-chain swallows it and the caller silently takes its fallback.
// That is exactly how a since-removed patch shipped `getVersionName()` (the real
// method is `getAppVersionName`) and would have displayed a fake "1.0.0" version
// forever. Typed here, that mistake is a compile error.
//
// The bridge is absent in a desktop browser (`npm run dev`), so every wrapper
// degrades to a sensible default instead of throwing. `isNative()` tells the UI
// which world it is in when the difference actually matters.

/** The Kotlin object bound as `AndroidBridge`. Optional members = added in a
 *  later APK than some installs in the field, so always feature-detect. */
export interface AndroidBridge {
  // Layout / window
  getSafeAreaTop(): number;
  getSafeAreaBottom(): number;
  getSafeAreaLeft(): number;
  getSafeAreaRight(): number;
  setScreenOrientation(orientation: "portrait" | "landscape"): void;

  // Input path
  sendGamepadPacketNative(base64Data: string): void;
  sendGamepadPacketL1(data: string): void;
  setNativeInputGeometry(json: string): void;
  setNativeInputActive(active: boolean): void;
  setNativeGyroConfig(json: string): void;
  nativeGyroCalibrate(): string | void;
  setInputStreaming(on: boolean): void;

  // Session / transport
  connectToPC(ip: string, port: number, key: string): void;
  exitSession(): void;
  stopEngine(): void;
  startCameraScan(): void;
  stopCameraScan(): void;
  usesGoogleScanner(): boolean;

  // Telemetry
  getSystemStatsJson(): string;
  getGyroscopeDataJson(): string;
  getNetworkTelemetryJson(): string;
  getNetworkDetailsJson(): string;
  /** Game rumble (2.2.0): wanted or not, how strong (1..10), and one packet from the USB-debugging connection. */
  setGameRumble?(on: boolean): void;
  setRumbleStrength?(level: number): void;
  gameRumble?(left: number, right: number): void;
  isUsbTetherActive(): boolean;
  getUsbBroadcastAddress(): string;
  logMetric(line: string): void;

  // Identity of the build
  getAppVersionName(): string;
  getAppVersionCode(): number;
  getDistributionChannel(): string;
  getDeviceInfoJson(): string;

  // Haptics
  triggerHaptic(durationMs: number): void;
  triggerRumble(left: number, right: number, durationMs: number): void;
  getHapticCapabilities(): string;
  playHaptic(event: string): void;
  /** App vibration strength, 1..10 (2.1.2). Older apps do not have it. */
  setHapticStrength?(level: number): void;
  playHapticWaveform(timingsCsv: string, ampsCsv: string): void;
  /** What on the phone may be silencing vibration (2026-12-08). Older apps do not have it. */
  getVibrationStatusJson?(): string;
  /** Open the phone's battery-saver ("battery") or sound ("sound") settings (2026-12-08). */
  openPhoneSettings?(kind: string): void;

  // Billing. Only the website and Uptodown builds ship it (Razorpay); every
  // other build lacks it, so the UI must feature-detect rather than assume.
  // Fire-and-forget; the answer arrives on `window.onPurchaseResult`.
  // (Play Billing's methods were removed on 2026-09-30: Play sells nothing.)
  startRazorpayCheckout?(optionsJson: string): void;
  // Google Play Billing: only the Play build (1.4.13+ with billing) has these. A purchase answers on
  // `window.onPurchaseResult` as { status:"ok", provider:"play", purchaseToken, productId }. The phone
  // never grants anything: the page forwards the token and the SERVER checks it with Google.
  startPlayPurchase?(productId: string, userId: string): void;
  restorePurchases?(): void;
  /** Ask Play for these products' prices; answers on `window.onPlayPrices` as { productId: "₹19.00" }. */
  queryPlayPrices?(idsCsv: string): void;
  acknowledgeIfServerCredited?(purchaseToken: string): void;
  /** Google Play's in-app rating card: only the Play build (2.0.0+) has it. Google decides whether it shows. */
  requestPlayReview?(): void;

  /** Playtime: forward a capability ticket to the PC over the input socket.
   *  Present on every flavour — quota is not a store-specific concern. */
  sendPlaytimeTicket?(base64Ticket: string): void;
  getGuestTrialState?(): string;
  setGuestTrialActive?(active: boolean): string;
  /** 1.4.11+: the server's guest numbers (store/appConfig.ts), clamped again natively. */
  setGuestRules?(welcomeSeconds: number, adRewardSeconds: number, adCapSeconds: number): string;
  /** 1.4.11+: add the free time the server just granted. Credits only while less than
   *  belowSeconds is left; answers the snapshot plus { credited }. */
  creditGuestFreeTime?(seconds: number, belowSeconds: number): string;

  /** Rewarded ads (AdsBridge.kt) — playstore, direct and uptodown builds only;
   *  absent everywhere else, so always feature-detect. showRewardedAd answers on
   *  `window.onRewardedAdResult`. userId "" = signed out (the phone banks it). */
  adsAvailable?(): boolean;
  /** "admob" | "unity" -- which ad network this build plays (1.4.13+); absent in older builds. */
  adNetwork?(): string;
  /** Play build only (1.4.17+): the portal's choice of ad network, "admob" | "unity". Returns the one in use. */
  setAdNetwork?(name: string): string;
  showRewardedAd?(userId: string): void;
  preloadRewardedAd?(): void;
  adPrivacyOptionsRequired?(): boolean;
  showAdPrivacyOptions?(): void;

  // System
  openUrl(url: string): void;
  exitApp(): void;
  onUiReady(): void;
  requestShizukuPermission(): void;
  setChargeBypass(enabled: boolean): void;
  showTextInput(currentValue: string, hint: string): void;
}

function bridge(): AndroidBridge | null {
  const b = (window as unknown as { AndroidBridge?: AndroidBridge }).AndroidBridge;
  return b ?? null;
}

export function isNative(): boolean {
  return bridge() !== null;
}

/** remainingSeconds = today's free time + the ad bank (what can be played now).
 *  The two extra fields are absent from APKs older than 1.4.6. Since 2026-09-30
 *  there is no daily free time (limitSeconds 0) and canEarnAd says whether an
 *  ad may be offered (only while under 30 minutes are left). */
export type GuestTrialSnapshot = {
  remainingSeconds: number; limitSeconds: number; resetsAt: number;
  freeRemainingSeconds?: number; bankSeconds?: number; canEarnAd?: boolean;
};
export function nativeGuestTrial(active?: boolean): GuestTrialSnapshot | null {
  const b = bridge();
  if (!b?.getGuestTrialState || !b.setGuestTrialActive) return null;
  const raw = active === undefined ? b.getGuestTrialState() : b.setGuestTrialActive(active);
  const value = JSON.parse(raw) as GuestTrialSnapshot;
  if (!Number.isFinite(value.remainingSeconds) || !Number.isFinite(value.resetsAt)) {
    throw new Error("Could not read the free trial clock.");
  }
  return value;
}

/** Give the phone's clock the server's guest numbers. A no-op on APKs older than 1.4.11. */
export function nativeSetGuestRules(welcomeSeconds: number, adRewardSeconds: number, adCapSeconds: number): void {
  const b = bridge();
  if (!b?.setGuestRules) return;
  b.setGuestRules(welcomeSeconds, adRewardSeconds, adCapSeconds);
}

/** Add server-granted free time on the phone. null = this APK cannot (older than 1.4.11). */
export function nativeCreditGuestFreeTime(seconds: number, belowSeconds: number): { credited: boolean } | null {
  const b = bridge();
  if (!b?.creditGuestFreeTime) return null;
  try {
    const v = JSON.parse(b.creditGuestFreeTime(seconds, belowSeconds));
    return { credited: v?.credited === true };
  } catch {
    return { credited: false };
  }
}

/** Call a bridge method, returning `fallback` if the bridge, the method, or the
 *  call itself fails. Never throws — a native hiccup must not blank the UI. */
function call<K extends keyof AndroidBridge, T>(
  method: K,
  invoke: (b: AndroidBridge) => T,
  fallback: T,
): T {
  const b = bridge();
  if (!b || typeof b[method] !== "function") return fallback;
  try {
    return invoke(b);
  } catch {
    return fallback;
  }
}

// ─── Build identity ───────────────────────────────────────────────────────────

export type AppInfo = {
  /** e.g. "1.3.23" — empty string when not running natively. */
  version: string;
  /** versionCode, 0 when unknown. */
  build: number;
  /** "direct" | "play" | "amazon" | … — empty string when unknown. */
  channel: string;
};

let cachedAppInfo: AppInfo | null = null;

/** Real values from BuildConfig. Anything unavailable stays empty/0 so the UI
 *  can hide the row rather than invent a version number.
 *
 *  Cached: these are compile-time constants, and each read is a JNI crossing.
 *  Nothing here can change while the process lives. */
export function getAppInfo(): AppInfo {
  if (cachedAppInfo) return cachedAppInfo;
  cachedAppInfo = {
    version: call("getAppVersionName", (b) => b.getAppVersionName(), ""),
    build: call("getAppVersionCode", (b) => b.getAppVersionCode(), 0),
    channel: call("getDistributionChannel", (b) => b.getDistributionChannel(), ""),
  };
  return cachedAppInfo;
}

// ─── Rumble ───────────────────────────────────────────────────────────────────

/** Fire both motors at full strength so the user can confirm rumble reaches the
 *  phone. Returns false when the bridge cannot do it, so the UI can say so
 *  instead of pretending. There is no intensity argument: rumble is on or off,
 *  and in play the game decides how hard it shakes. */
export function testRumble(): boolean {
  const b = bridge();
  if (!b || typeof b.triggerRumble !== "function") return false;
  try {
    // 255 = full strength: the bridge reads 0..255 like a game's rumble packet. It was (1, 1), i.e. 1 out of 255,
    // so "Test rumble" was nearly impossible to feel on every phone (customer reports, 2026-11-26).
    b.triggerRumble(255, 255, 400);
    return true;
  } catch {
    return false;
  }
}

/** Tell the phone how strong button vibration should be (1..10). The native side keeps it, because buttons can buzz
 *  from the native touch engine without asking the page. */
export function pushHapticLevel(level: number): void {
  const b = bridge();
  try { b?.setHapticStrength?.(level); } catch { /* an older app without the setting: keeps its fixed strength */ }
}

/** The same for game rumble: the phone plays it without asking the page (RumbleMath.kt). */
export function pushRumbleLevel(level: number): void {
  try { bridge()?.setRumbleStrength?.(level); } catch { /* an older app */ }
}

/** One button buzz at the current strength, so the player feels the point they just picked on the slider. */
export function previewHaptic(): void {
  const b = bridge();
  try { b?.playHaptic?.("buttonPress"); } catch { /* no vibration available */ }
}

/** A short rumble at the given strength factor (the rumble slider's preview). */
export function previewRumble(factor: number): void {
  const b = bridge();
  if (!b || typeof b.triggerRumble !== "function") return;
  const want = 255 * factor;
  const s = Math.max(1, Math.min(255, Math.round(want)));
  try { b.triggerRumble(s, s, Math.round(160 * (want > 255 ? Math.min(1.4, want / 255) : 1))); } catch { /* ignore */ }
}

// ─── Misc ─────────────────────────────────────────────────────────────────────

/** Open a URL in the system browser. No-op off-device. */
export function openUrl(url: string): void {
  call("openUrl", (b) => b.openUrl(url), undefined as void);
}

// ─── Billing ──────────────────────────────────────────────────────────────────

// ─── Rewarded ads ─────────────────────────────────────────────────────────────

/** True only in a build that carries the AdMob SDK (playstore, direct, uptodown). */
export function adsSupported(): boolean {
  return call("adsAvailable", (b) => b.adsAvailable!() === true, false);
}

/** Which ad network this build plays ("admob" | "unity"), or "" when it cannot say (no ads, or an
 *  older build). The server uses it to pick the right ads switch and messages. */
export function adNetwork(): string {
  return call("adNetwork", (b) => String(b.adNetwork!() || ""), "");
}

/** Can this build be switched between ad networks from the portal? Only the Play build (2026-11-09). */
export function canSwitchAdNetwork(): boolean {
  return getAppInfo().channel === "playstore" && call("setAdNetwork", () => true, false);
}

/** Tell the Play build which ad network the portal chose ("admob" | "unity"). Other builds ignore it. */
export function nativeSetAdNetwork(name: string): void {
  if (!canSwitchAdNetwork()) return;
  call("setAdNetwork", (b) => b.setAdNetwork!(name), "");
}

/** Show a rewarded ad (loading one first if needed). False = this build has no
 *  ads, so the caller must not wait for `window.onRewardedAdResult`. */
export function showRewardedAd(userId: string): boolean {
  const b = bridge();
  if (!b || typeof b.showRewardedAd !== "function") return false;
  try {
    b.showRewardedAd(userId);
    return true;
  } catch {
    return false;
  }
}

/** Warm an ad so the tap is instant. Native ignores it until consent exists. */
export function preloadRewardedAd(): void {
  call("preloadRewardedAd", (b) => b.preloadRewardedAd!(), undefined);
}

/** EEA/UK: whether "Ad privacy choices" must be offered. */
export function adPrivacyOptionsRequired(): boolean {
  return call("adPrivacyOptionsRequired", (b) => b.adPrivacyOptionsRequired!() === true, false);
}

export function showAdPrivacyOptions(): void {
  call("showAdPrivacyOptions", (b) => b.showAdPrivacyOptions!(), undefined);
}

/** True only in a Play build that carries Google Play Billing (an older Play build does not). */
export function canBuyWithPlay(): boolean {
  const b = bridge();
  return !!b && typeof b.startPlayPurchase === "function";
}

/** True only in a Play build that can show Google Play's in-app rating card. */
export function canAskPlayReview(): boolean {
  const b = bridge();
  return !!b && typeof b.requestPlayReview === "function";
}

/** Ask Google Play to show its rating card. False = this build cannot (nothing was asked). */
export function requestPlayReview(): boolean {
  const b = bridge();
  if (!b || typeof b.requestPlayReview !== "function") return false;
  try {
    b.requestPlayReview();
    return true;
  } catch {
    return false;
  }
}

/** The Play build WITHOUT billing (an older one, or any build where Play Billing is missing): it sells
 *  nothing and time comes only from ads. A Play build that has billing sells Lifetime through Google Play. */
export function playSellsNothing(): boolean {
  return getAppInfo().channel === "playstore" && !canBuyWithPlay();
}

/** Open Google Play's purchase sheet for `productId`. `userId` is hashed on the phone and stamped on the
 *  purchase so the server can tell whose it is. False = this build cannot (no sheet was opened). */
export function startPlayPurchase(productId: string, userId: string): boolean {
  const b = bridge();
  if (!b || typeof b.startPlayPurchase !== "function") return false;
  try {
    b.startPlayPurchase(productId, userId);
    return true;
  } catch {
    return false;
  }
}

/** Ask Play to hand back anything this account already owns (a purchase that finished while the app
 *  was closed). Answers arrive on `window.onPurchaseResult` like a new purchase. */
export function restorePlayPurchases(): void {
  call("restorePurchases", (b) => b.restorePurchases!(), undefined);
}

/** Ask Google Play for products' prices (see store/playPrices.ts). False = this build cannot ask. */
export function queryPlayPrices(ids: string[]): boolean {
  const b = bridge();
  if (!b || typeof b.queryPlayPrices !== "function") return false;
  try {
    b.queryPlayPrices(ids.join(","));
    return true;
  } catch {
    return false;
  }
}

/** Safety net: acknowledge a purchase the server already credited but could not acknowledge itself. */
export function acknowledgePlayPurchase(purchaseToken: string): void {
  call("acknowledgeIfServerCredited", (b) => b.acknowledgeIfServerCredited!(purchaseToken), undefined);
}

/** Launch Razorpay's checkout sheet with an order created server-side. */
export function startRazorpayCheckout(options: unknown): boolean {
  const b = bridge();
  if (!b || typeof b.startRazorpayCheckout !== "function") return false;
  try {
    b.startRazorpayCheckout(JSON.stringify(options));
    return true;
  } catch {
    return false;
  }
}

// ─── Playtime ─────────────────────────────────────────────────────────────────

/** Forward a capability ticket to the PC server.
 *
 *  Returns false when the bridge cannot do it — an older install, or a desktop
 *  browser. That is not an error: the PC's gate stays un-armed and never tears
 *  the session down, which is exactly how every pre-2.1.0 server behaves. */
export function sendPlaytimeTicket(base64Ticket: string): boolean {
  const b = bridge();
  if (!b || typeof b.sendPlaytimeTicket !== "function") return false;
  try {
    b.sendPlaytimeTicket(base64Ticket);
    return true;
  } catch {
    return false;
  }
}

/** "Connected players" on the PC server (owner, 2026-11-13): tell the PC who is playing. The 48-byte NAME frame of
 *  pc-server-rs/src/player.rs: "GPN", version 1, name length, the name in UTF-8, zero padding.
 *  It rides the same raw send as the playtime ticket: the bridge decodes base64 and sends the bytes unchanged on
 *  the input socket (MainActivity.sendPlaytimeTicket -> nativeGrxSendRaw), so no app-shell change is needed. A PC
 *  server older than 2.1.5 ignores the frame (unknown length). Returns false when there is no bridge. */
export function sendPlayerName(name: string, lang: string = currentLang()): boolean {
  // 2.1: the app's language rides in the last 8 bytes ("L", length, an ASCII code such as "ja-JP" or "es-419"), so the
  // PC server can show its window in the player's language. The name therefore stops at byte 40. An older server
  // reads only the name (it ignores everything after its length), so nothing breaks there.
  const LEN = 48, MAX = 40 - 5, LANG_AT = 40;
  const enc = new TextEncoder();
  let text = (name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24) || "Guest";
  let bytes = enc.encode(text);
  while (bytes.length > MAX) { text = Array.from(text).slice(0, -1).join(""); bytes = enc.encode(text); }
  const frame = new Uint8Array(LEN);
  frame.set([0x47, 0x50, 0x4e, 1, bytes.length]);   // "GPN", version 1, length
  frame.set(bytes, 5);
  const code = /^[A-Za-z0-9-]{2,6}$/.test(lang) ? lang : "en";
  frame.set([0x4c, code.length], LANG_AT);          // "L", length
  frame.set(enc.encode(code), LANG_AT + 2);
  let bin = "";
  frame.forEach((v) => { bin += String.fromCharCode(v); });
  return sendPlaytimeTicket(btoa(bin));
}

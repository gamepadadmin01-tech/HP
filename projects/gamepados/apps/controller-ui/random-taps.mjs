// Run: node random-taps.mjs [seconds=45] [--pages=6] [--seed=1] [--html=web.html,play.html] [--from=oldweb.html,oldplay.html] [--torn] [--only=n] [--pics=folder]
// Thousands of random taps, drags, Back presses, turned screens, lost connections and answers from the phone and the
// server, on the BUILT pages (the very files that go into the app; needs no preview server). It looks for what nobody
// thought of testing: a script error, the crash screen, an empty screen, "undefined"/"NaN" on the screen, a screen that
// Back cannot leave, and memory that only grows.
//   --from  opens that older page first for a third of the time, then "updates the app" with all saved data kept
//   --torn  also damages saved values between two starts of the app
//   --only=4  only page 4 of that run (to repeat a find)      --pics=folder  keeps a picture and the HTML of each find
// The phone and the server are stand-ins that copy the real answers (MainActivity.kt, website/backend). Nothing here
// can reach the internet, the live server or a PC server on this PC: the page's WebSocket is a fake one, requests are
// answered here, and Chrome gets a proxy that does not exist, also for 127.0.0.1.
// Same seed = same choices. Exit code 1 when something was found.
import fs from "node:fs";
import puppeteer from "puppeteer";

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const ONLY = arg("only", ""), PICS = arg("pics", "");
const SECONDS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 45);
const PAGES = Number(arg("pages", 6)), SEED = Number(arg("seed", 1)), TORN = process.argv.includes("--torn");
const A = "../android-client/app/src/";
const read = (list) => list.split(",").map((f) => fs.readFileSync(f, "utf8"));
const NEW = read(arg("html", `${A}main/assets/dist/index.html,${A}playstore/assets/dist/index.html`));
const OLD = arg("from", "") ? read(arg("from")) : null;
const HOME = "https://appassets.androidplatform.net/assets/dist/index.html";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[360, 640], [320, 568], [393, 851], [412, 915], [800, 1280], [600, 960]];
const LANGS = ["auto", "en", ...fs.readdirSync("src/app/i18n/locales").filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""))];
const LOUD = /^(hi|ja|ko|ru|th|uk|zh)/;   // not Latin letters: English that was left behind stands out

// ── the phone's side: exactly the functions Android offers, with answers of the real shape ──
function phone(o) {
  if (!location.href.startsWith("https://appassets.")) return;   // Chrome's own error page
  const P = window.__phone = { engine: false, alive: false, kind: "none", ack: -1, bank: o.bank, free: 1200, active: false, cable: false, log: [], turns: 0, exits: 0, t: Date.now() };
  // The page's USB-debugging connection must never reach a real PC server: a fake one, in the page and in its worker.
  const fake = "self.WebSocket=class{constructor(){this.readyState=0;setTimeout(()=>{if(" + o.debugPc + "&&this.readyState===0){this.readyState=1;this.onopen&&this.onopen();this._t=setInterval(()=>{if(this.onmessage)this.onmessage({data:new Uint8Array([82,77,66,Math.random()*255,Math.random()*255]).buffer})},700)}else{this.readyState=3;this.onclose&&this.onclose()}},30)}send(d){if(this.onmessage&&Math.random()<.02){const a=new Uint8Array(11);a.set([65,67,75]);a.set(new Uint8Array(d).subarray(0,8),3);this.onmessage({data:a.buffer})}}close(){clearInterval(this._t);this.readyState=3;setTimeout(()=>this.onclose&&this.onclose(),5)}};\n";
  (0, eval)(fake);
  const make = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => make(b instanceof Blob && /javascript/.test(b.type) ? new Blob([fake, b], { type: b.type }) : b);
  if (!sessionStorage.getItem("__seeded")) { sessionStorage.setItem("__seeded", "1"); for (const [k, v] of Object.entries(o.saved)) localStorage.setItem(k, v); }
  const call = (fn, ...a) => setTimeout(() => { try { window[fn] && window[fn](...a); } catch (e) { setTimeout(() => { throw e; }); } }, 5 + Math.random() * 60);
  const guest = () => { const now = Date.now(); if (P.active) { const s = (now - P.t) / 1000 * o.speed; const f = Math.min(P.free, s); P.free -= f; P.bank = Math.max(0, P.bank - (s - f)); } P.t = now;
    return { remainingSeconds: P.bank + P.free, freeRemainingSeconds: P.free, bankSeconds: P.bank, canEarnAd: P.bank < 3600, limitSeconds: 1200, resetsAt: now + 5e6 }; };
  setInterval(() => { if (P.active && P.bank + P.free > 0) { const g = guest(); if (g.remainingSeconds <= 0) { P.active = false; window.dispatchEvent(new Event("guest-trial-expired")); } } }, 250);
  const B = {
    getSafeAreaTop: () => o.top, getSafeAreaBottom: () => 16, getSafeAreaLeft: () => 0, getSafeAreaRight: () => 0,
    sendGamepadPacketNative() {}, sendGamepadPacketL1() {}, logMetric() {}, setNativeInputGeometry(j) { JSON.parse(j); }, setNativeInputActive() {}, setNativeGyroConfig(j) { JSON.parse(j); },
    nativeGyroCalibrate: () => (Math.random() < .3 ? "{}" : JSON.stringify({ zero: [0.1, 0.2, 9.7] })), startCameraScan() { P.log.push("scan"); }, usesGoogleScanner: () => o.googleScan, stopCameraScan() {},
    connectToPC(ip, port, key) { if (typeof ip !== "string" || typeof port !== "number" || typeof key !== "string") throw new Error("connectToPC got wrong kinds of values"); P.engine = true; P.kind = /255$/.test(ip) ? "wired" : "wireless"; P.ack = -1; P.alive = false; clearTimeout(P.c); if (Math.random() < .8) P.c = setTimeout(() => { if (P.engine) { P.alive = true; P.ack = 5; } }, 150 + Math.random() * 900); },
    exitSession() { B.stopEngine(); call("onSessionExited"); }, stopEngine() { P.engine = false; P.alive = false; P.kind = "none"; P.ack = -1; clearTimeout(P.c); }, setInputStreaming() {},
    getGuestTrialState: () => JSON.stringify(guest()), setGuestTrialActive(on) { guest(); P.active = on; return JSON.stringify(guest()); }, setGuestRules: () => JSON.stringify(guest()),
    creditGuestFreeTime(s, below) { const g = guest(); const c = g.remainingSeconds < below; if (c) P.bank += s; return JSON.stringify({ ...guest(), credited: c }); }, sendPlaytimeTicket() {}, setWheelMode() {}, rotateControllerScreen() {},
    setScreenOrientation(s) { P.turns++; window.__turn(s); }, getSystemStatsJson: () => JSON.stringify({ battery: 61, temp: 33.5, shizuku: false, shizukuRunning: false, bypass: false }),
    getGyroscopeDataJson: () => JSON.stringify({ nx: Math.random() - .5, ny: Math.random() - .5, frame: performance.now() | 0, idle: false, age: 8.1 }),
    getNetworkTelemetryJson: () => JSON.stringify({ packetCount: 5, hz: P.engine ? 120 : 0, latency: P.alive ? 6.4 : 0, lastRtt: 5.9, jitter: 1.2, ackCount: P.alive ? 50 : 0, sendFailures: 0, connectionType: P.engine ? P.kind : "none", linkAlive: P.alive, engineRunning: P.engine, sinceAck: P.ack, cablePlugged: P.cable }),
    setGameRumble() {}, setRumbleStrength() {}, gameRumble() {}, getAppVersionName: () => o.version, getAppVersionCode: () => o.code,
    getDeviceInfoJson: () => JSON.stringify({ model: "Test", manufacturer: "Test", os: "Android 14", appVersion: o.version, appCode: o.code }), takeAuthReturn: () => { const a = P.auth || ""; P.auth = ""; return a; }, openUrl(u) { P.log.push("url " + u); },
    getDistributionChannel: () => (o.play ? "playstore" : "direct"), getNetworkDetailsJson: () => "{}", isUsbTetherActive: () => P.cable && o.tether, getUsbBroadcastAddress: () => (P.cable && o.tether ? "192.168.42.255" : ""), isCablePlugged: () => P.cable,
    requestShizukuPermission() {}, setChargeBypass() {}, exitApp() { P.exits++; window.__exit(); }, onUiReady() {}, triggerHaptic() {}, setHapticStrength() {}, triggerRumble() {}, getHapticCapabilities: () => JSON.stringify({ hasVibrator: true, amplitude: true, primitives: false }),
    getVibrationStatusJson: () => JSON.stringify({ hasVibrator: true, batterySaver: o.saver, ringer: "normal", dnd: false, vibrationSwitch: true, touchFeedback: true }), openPhoneSettings() {}, playHaptic() {}, playHapticWaveform() {}, getWifiInfoJson: () => JSON.stringify({ band: "5 GHz", freq: 5180, linkSpeed: 433, rssi: -50 }),
    showTextInput(v, hint) { setTimeout(() => { if (window.__textInputCallback) { window.__textInputCallback(["Racing", "", "a\\'b", "\u{1F3AE}".repeat(9), "x".repeat(300)][Math.random() * 5 | 0]); delete window.__textInputCallback; } }, 40); }, onLegacyStorageDump() {},
    adsAvailable: () => o.ads, adNetwork: () => "admob", setAdNetwork: (n) => n, showRewardedAd(u) { const s = ["rewarded", "dismissed", "failed", "unavailable"][Math.random() * 4 | 0]; if (typeof u !== "string") throw new Error("showRewardedAd got no text"); setTimeout(() => window.onRewardedAdResult && window.onRewardedAdResult(JSON.stringify({ status: s, guest: u === "", network: "admob", ...(s === "rewarded" ? { claim: "c" + Date.now() } : { message: "x", kind: "no-fill", code: 3 }) })), 120); }, preloadRewardedAd() {}, adPrivacyOptionsRequired: () => o.saver, showAdPrivacyOptions() {},
    googleSignInNative() { setTimeout(() => window.onNativeGoogleResult && window.onNativeGoogleResult(JSON.stringify(Math.random() < .6 ? { idToken: "tok" } : { error: "cancelled", detail: "x" })), 80); },
  };
  if (o.play) Object.assign(B, {
    startPlayPurchase(id, acc) { if (typeof id !== "string" || typeof acc !== "string") throw new Error("startPlayPurchase got wrong kinds of values"); const r = Math.random(); setTimeout(() => window.onPurchaseResult && window.onPurchaseResult(JSON.stringify(r < .5 ? { status: "ok", provider: "play", purchaseToken: "t" + Math.random(), productId: id } : r < .75 ? { status: "cancelled", diag: { stage: "flow", code: "USER_CANCELED" } } : { status: "error", message: "The payment was not completed.", diag: { stage: "flow" } })), 150); },
    restorePurchases() {}, queryPlayPrices(csv) { if (o.prices) setTimeout(() => window.onPlayPrices && window.onPlayPrices(JSON.stringify(Object.fromEntries(csv.split(",").map((i) => [i, i === "gpos_pack" ? "₹39.00" : "₹29.00"])))), 60); }, acknowledgeIfServerCredited() {},
    checkPlayUpdate() { setTimeout(() => window.__onPlayUpdate && window.__onPlayUpdate(o.update, o.update ? 90 : -1), 90); }, startPlayUpdate() {}, requestPlayReview() {},
  }); else Object.assign(B, {
    startRazorpayCheckout(j) { JSON.parse(j); setTimeout(() => window.onPurchaseResult && window.onPurchaseResult(JSON.stringify(Math.random() < .5 ? { status: "ok", provider: "razorpay", paymentId: "p", orderId: "o", signature: "s" } : { status: "cancelled" })), 120); },
    startApkUpdate(url, sha) { if (typeof url !== "string" || typeof sha !== "string") throw new Error("startApkUpdate got wrong kinds of values"); let p = 0; const t = setInterval(() => { p += 25; window.__onUpdateProgress && window.__onUpdateProgress(p); if (p >= 100) { clearInterval(t); window.__onUpdateStatus && window.__onUpdateStatus(Math.random() < .5 ? "installing" : "error", "x"); } }, 60); },
  });
  window.AndroidBridge = B;
}

// ── the server's side ──
function server(o, u, method, body) {
  const now = Date.now(), iso = (d) => new Date(now + d).toISOString(), life = o.plan !== "FREE";
  const p = u.pathname, ok = (x) => [200, { success: true, ...x }];
  const user = { id: "u1", email: "player@example.invalid", displayName: "Player", hasPassword: true };
  if (p === "/api/app-config") return ok({ serverTime: iso(0), ads: { available: o.portalAds, message: "" }, guest: { welcomeSeconds: 1200, adRewardSeconds: 1800, adCapSeconds: 3600, freeTime: { enabled: !o.portalAds, seconds: 1800, belowSeconds: 1800, perDay: 6, title: "", body: "" } },
    notice: o.notice, notifications: o.notice ? [o.notice, { ...o.notice, id: "n2", pinned: true, text: "Second" }] : [], banners: o.banners, tests: [], kill: null });
  if (p === "/api/version") return [200, { pc: { version: "2.4.1", url: "https://x.invalid/pc", sha256: "a", notes: "" }, android: { version: o.update ? "2.9.0" : "2.1.3", versionCode: o.update ? 990 : 76, url: "https://x.invalid/app", sha256: "b", notes: "Fixes" } }];
  if (p === "/api/billing/plans") { const plan = (code, id, m) => ({ code, displayName: code === "LIFETIME" ? "Lifetime" : "The Pack", currency: "INR", priceMinor: m, unlimited: true, dailySeconds: null, durationHours: null, durationMonths: null, purchasable: !life, effectivePriceMinor: m, creditMinor: 0, isUpgrade: false, reason: null, priceFromStore: o.play, ...(o.play ? { playProductId: id } : {}) });
    return ok({ channel: o.play ? "playstore" : "direct", currency: "INR", purchasable: true, currentPlan: life ? "LIFETIME" : null, plans: u.searchParams.get("pack") === "1" ? [plan("LIFETIME", "gpos_lifetime", 2900), plan("PACK_LIFETIME", "gpos_pack", 3900)] : [plan("LIFETIME", "gpos_lifetime", 2900)] }); }
  if (p === "/api/billing/me") return ok({ plan: life ? "LIFETIME" : "FREE", pack: o.plan === "PACK", apps: { gamepados: life, camos: o.plan === "PACK" }, unlimited: life, startsAt: null, endsAt: null, autoRenew: false, source: life ? "PLAY" : null, today: { limitSeconds: life ? null : 1200, usedSeconds: 300, remainingSeconds: life ? null : o.left, freeRemainingSeconds: life ? null : 0 }, adTime: { bankSeconds: life ? 0 : o.left, rewardSeconds: 1800, canEarn: !life }, resetsAt: iso(3e6), resetTimezone: "Asia/Kolkata", heartbeatSeconds: 60, serverTime: iso(0) });
  if (p === "/api/play/session/start") return life || o.left > 0 ? [201, { success: true, sessionId: "s1", fence: 1, plan: life ? "LIFETIME" : "FREE", unlimited: life, remainingSeconds: life ? null : o.left, bankSeconds: o.left, resetsAt: iso(3e6), nextHeartbeatMs: 2000, serverTime: iso(0), ticket: "dGlja2V0" }] : [402, { success: false, code: "QUOTA_EXHAUSTED", error: "No time left", remainingSeconds: 0, resetsAt: iso(3e6) }];
  if (p === "/api/play/session/heartbeat") { o.left = Math.max(0, o.left - 300); return life || o.left > 0 ? ok({ plan: life ? "LIFETIME" : "FREE", unlimited: life, remainingSeconds: life ? null : o.left, bankSeconds: o.left, usedSeconds: 60, resetsAt: iso(3e6), nextHeartbeatMs: 2000, serverTime: iso(0), ticket: "dGlja2V0" }) : [402, { success: false, code: "QUOTA_EXHAUSTED", quotaExhausted: true, remainingSeconds: 0, unlimited: false, plan: "FREE", usedSeconds: 1200, resetsAt: iso(3e6), serverTime: iso(0), ticket: null }]; }
  if (p === "/api/play/session/stop") return ok({ remainingSeconds: life ? null : o.left });
  if (p === "/api/account/google/config") return ok({ enabled: true, webClientId: "x.apps.googleusercontent.com" });
  if (p === "/api/account/google/nonce") return ok({ nonce: "n" });
  if (/^\/api\/account\/(login|verify|google\/idtoken|google\/exchange)$/.test(p)) return ok({ token: "tok", user });
  if (p === "/api/account/me") return ok({ user });
  if (p === "/api/account/settings/sync") return ok({ settings: body?.settings ?? {}, updatedAt: iso(0), winner: "phone" });
  if (p.startsWith("/api/account/")) return ok({ pads: [], items: [], user, updatedAt: iso(0) });
  if (p === "/api/pads/share") { o.shared = body; return ok({ code: "ABC123" }); }
  if (p.startsWith("/api/pads/")) return o.shared ? ok({ pad: o.shared }) : [404, { success: false, error: "No layout found for that code." }];
  if (p === "/api/support/ticket") return ok({ ticketId: "T1" });
  if (p === "/api/billing/google/purchase") return Math.random() < .7 ? ok({ plan: "LIFETIME" }) : [409, { success: false, code: "PENDING", error: "Payment pending" }];
  if (p === "/api/billing/razorpay/order") return ok({ keyId: "k", orderId: "o", amount: 2900, currency: "INR", name: "GamepadOS", description: "x", prefill: {} });
  if (p === "/api/guest/free-time") return ok({ seconds: 1800, belowSeconds: 1800 });
  if (p === "/api/billing/promo/redeem") return [400, { success: false, code: "BAD_CODE", error: "That code is not valid." }];
  if (/^\/api\/(billing|ads|tests|play)/.test(p)) return ok({ tests: [] });
  return [404, { success: false, error: "Not found" }];
}

// ── what the page shows, and what can be touched ──
const LOOK = (loud) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth ? r : null; };
  const spots = [];
  for (const e of document.querySelectorAll("button,a,input,textarea,select,label,[role=button],[role=switch],[role=slider],[role=tab],[role=radio],[data-testid],[data-widget-id]")) {
    const r = vis(e); if (!r || r.width * r.height > innerWidth * innerHeight * .8) continue;
    const x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), y = Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2));
    const top = document.elementFromPoint(x, y); if (!top || !(e.contains(top) || top.contains(e))) continue;
    spots.push([Math.round(x), Math.round(y), (e.dataset.testid || e.getAttribute("aria-label") || e.innerText || e.placeholder || e.tagName).trim().replace(/\s+/g, " ").slice(0, 34), e.matches("button,a,input,textarea,select,[role]") ? 1 : 0]);
  }
  const bad = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) if (/\bundefined\b|\bNaN\b|\[object |\bInfinity\b/.test(n.data) && !/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName) && vis(n.parentElement)) bad.push(n.data.trim().slice(0, 90));
  const english = [];
  if (loud) { const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = t.nextNode());) { const x = n.data.trim(); if (/[a-z]{3,}.*\s[a-z]{2,}/i.test(x) && !/[^\x00-\x7f\u2010-\u203f\u20b9\u00b7]/.test(x) && !n.parentElement.closest("[data-no-translate],script,style,textarea,code") && vis(n.parentElement)) english.push(x.slice(0, 200)); } }
  const crash = document.querySelector('[data-testid="crash-screen"]');
  const root = document.getElementById("root");
  return { spots, bad, english, crash: !!crash, why: crash ? localStorage.getItem("gp_last_crash") : "", empty: !root || !root.innerText.trim() && !document.querySelector('[data-screen="pad"],[data-screen="editor"],[data-testid="curtain"],canvas,svg'),
    screen: document.querySelector("[data-screen]")?.dataset.screen || "", home: !!document.querySelector('[data-testid="home-heading"]'), wide: document.documentElement.scrollWidth > innerWidth + 1 && innerWidth < innerHeight ? document.documentElement.scrollWidth - innerWidth : 0, nodes: document.getElementsByTagName("*").length };
};

const left = new Map(); const found = new Map(); let actions = 0, starts = 0; const seen = new Set();
const OLDER = "(old version, before the update) ";   // a find on the page of --from is printed, but it is no fault of the page under test
const noteAll = (what, who, trail, page) => { const k = what.slice(0, 260); const f = found.get(k) || { n: 0, who, trail: trail.slice(-Number(arg("trail", 14))) }; f.n++; found.set(k, f);
  if (PICS && page && f.n === 1) { const name = `${PICS}/find-${found.size}`; page.screenshot({ path: `${name}.png` }).catch(() => {}); page.evaluate(() => document.documentElement.outerHTML.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")).then((h) => fs.writeFileSync(`${name}.html`, h), () => {}); } };

async function session(browser, i) {
  let updated = !OLD; const note = (what, ...rest) => noteAll((updated ? "" : OLDER) + what, ...rest);
  let s = (SEED * 1000003 + i * 7919) >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)], chance = (x) => rnd() < x;
  const play = i % 2 === 1, signed = chance(.6), lang = pick(LANGS), size = SIZES[i % SIZES.length];
  const nt = { id: "n1", text: "Enjoying the app? Drop a quick rating.", url: null, label: "Rate", pinned: false, translations: { hi: { text: "नमस्ते", label: "x" } } };
  const o = { play, version: "2.2.0", code: 87, bank: pick([0, 40, 1800]), speed: pick([1, 60]), top: pick([0, 24, 48]), debugPc: chance(.5), googleScan: chance(.3), tether: chance(.5), ads: chance(.8), saver: chance(.5), prices: chance(.8), update: chance(.4),
    plan: signed ? pick(["FREE", "LIFETIME", "PACK"]) : "FREE", left: pick([0, 900, 4000]), portalAds: chance(.8), notice: chance(.6) ? nt : null, banners: chance(.5) ? [{ id: "pack", kind: "pack", pinned: true }, { id: "camos", kind: "camos" }, { id: "rate", kind: "rate" }] : [], mood: "ok",
    saved: { gp_language: lang, ...(signed ? { gp_account: JSON.stringify({ token: "tok", user: { id: "u1", email: "player@example.invalid", displayName: "Player", hasPassword: true } }) } : {}) } };
  const who = `page ${i} (${play ? "Play" : "website"}, ${signed ? "signed in " + o.plan : "guest"}, ${lang}, ${size.join("x")})`;
  const trail = []; const ctx = await browser.createBrowserContext(); let page, html = OLD ? OLD[play ? 1 : 0] : NEW[play ? 1 : 0], land = false, closing = false, reopen = false;
  const P = { width: size[0], height: size[1] };
  const view = () => page.setViewport({ width: land ? P.height : P.width, height: land ? P.width : P.height, deviceScaleFactor: 1, isMobile: true, hasTouch: true }).catch(() => {});
  page = await ctx.newPage(); await view();
  page.on("pageerror", (e) => note(`script error: ${(e.stack || e.message || String(e)).split("\n").slice(0, 3).join(" | ")}`, who, trail));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  page.on("framenavigated", (f) => { if (f === page.mainFrame() && !f.url().startsWith(HOME)) { trail.push(`[the page became ${f.url().slice(0, 80)}]`); note(`the app's page was replaced by ${f.url().slice(0, 80)}`, who, trail); } });
  page.on("console", (m) => { if (m.type() === "error" && /Error|crash/i.test(m.text()) && !/ERR_|net::|Failed to load resource/.test(m.text())) trail.push(`[console: ${m.text().slice(0, 700)}]`); });
  await page.exposeFunction("__turn", async (v) => { await pause(200); if (closing) return; land = v.startsWith("land"); await view(); });
  await page.exposeFunction("__exit", () => { reopen = true; });
  await page.setRequestInterception(true);
  page.on("request", async (r) => { try {
    const u = new URL(r.url()); const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-device-id", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS" };
    if (r.url().startsWith(HOME)) return await r.respond({ status: 200, contentType: "text/html", body: html });
    if (r.url().startsWith("data:") || r.url().startsWith("blob:")) return await r.continue();
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) { note(`the app's page was replaced by ${u.origin}${u.pathname}`, who, trail); return await r.abort(); }
    if (!u.pathname.startsWith("/api/")) return await r.abort();
    if (o.mood === "offline") return await r.abort("internetdisconnected");
    if (o.mood === "hang") { await pause(4000); return await r.abort("timedout"); }
    if (r.method() === "OPTIONS") return await r.respond({ status: 204, headers: CORS, body: "" });
    if (o.mood === "slow") await pause(900);
    if (o.mood === "broken") return await r.respond({ status: 502, headers: CORS, contentType: "text/html", body: "<html>Bad gateway</html>" });
    if (o.mood === "portal") return await r.respond({ status: 200, headers: CORS, contentType: "text/html", body: "<html>Sign in to this Wi-Fi</html>" });
    if (o.mood === "empty") return await r.respond({ status: 200, headers: CORS, contentType: "application/json", body: pick(["{}", "null", "[]", '{"success":true}']) });
    let b = null; try { b = JSON.parse(r.postData() || "null"); } catch {}
    const [st, j] = server(o, u, r.method(), b); await r.respond({ status: st, headers: CORS, contentType: "application/json", body: JSON.stringify(j) });
  } catch { /* the page went away meanwhile */ } });
  await page.evaluateOnNewDocument(phone, o);
  const cdp = await page.createCDPSession();
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id ?? 0 })) }).catch(() => {});
  const start = async (why) => { starts++; reopen = false; land = false; await view(); trail.push(`[app starts: ${why}]`);
    let why2 = ""; for (let k = 0; k < 4; k++) { why2 = await page.goto(HOME, { waitUntil: "domcontentloaded", timeout: 15000 }).then(() => "", (e) => e.message.slice(0, 160)); if (!why2 && page.url().startsWith(HOME)) break; await pause(300); }
    await cdp.send("Page.resetNavigationHistory").catch(() => {});   // as in the app: this page is the first one, so Chrome's sideways swipe has nothing to go back to
    if (why2) note(`the test could not open the page: ${why2}`, who, trail);
    const up = await page.waitForFunction(() => document.querySelector('[data-testid="home-heading"],[data-testid="crash-screen"]'), { timeout: 12000 }).then(() => true, () => false);
    if (!up) note(`the app did not reach its Home screen within 12 s after a start (${why})`, who, trail); };
  await start("first");
  const t0 = Date.now(), end = t0 + SECONDS * 1000; let first = null, blank = 0;
  while (Date.now() < end) {
    if (!updated && Date.now() - t0 > SECONDS * 333) { updated = true; html = NEW[play ? 1 : 0]; await start("updated to the new version"); }
    if (reopen) { await start("closed with Back"); }
    let l; try { l = await page.evaluate(LOOK, LOUD.test(lang)); } catch { await pause(100); continue; }
    if (l.crash) { note(`CRASH SCREEN: ${l.why}`, who, trail); await page.evaluate(() => document.querySelector('[data-testid="crash-screen"] button')?.click()).catch(() => {}); await pause(700); await start("after a crash screen"); continue; }
    for (const e of l.english) if (!left.has(e)) left.set(e, `${l.screen}, ${trail.slice(-1)}`);
    for (const b of l.bad) note(`odd words on the screen: "${b}"`, who, trail, page);
    if (l.wide) note(`the page is ${l.wide} px wider than the screen (${l.screen})`, who, trail, page);
    blank = l.empty ? blank + 1 : 0; if (blank === 12) note("an empty screen that stays", who, trail, page);
    if (l.home && !first) first = l.nodes; if (l.screen) seen.add(l.screen);
    const r = rnd(); actions++;
    if (r < .58 && l.spots.length) { const real = l.spots.filter((q) => q[3]); const q = pick(chance(.85) && real.length ? real : l.spots); trail.push(`tap ${q[2]}`); await touch("touchStart", [[q[0], q[1]]]); if (chance(.15)) await pause(rnd() * 700); await touch("touchEnd", []); if (chance(.1)) { trail.push("again at once"); await touch("touchStart", [[q[0], q[1]]]); await touch("touchEnd", []); } }
    else if (r < .66) { const w = land ? P.height : P.width, h = land ? P.width : P.height; let x = rnd() * w, y = rnd() * h; const x2 = rnd() * w, y2 = rnd() * h; trail.push(`drag ${x | 0},${y | 0} to ${x2 | 0},${y2 | 0}`); await touch("touchStart", [[x, y]]); for (let k = 1; k <= 6; k++) { await touch("touchMove", [[x + (x2 - x) * k / 6, y + (y2 - y) * k / 6]]); await pause(8); } await touch(chance(.15) ? "touchCancel" : "touchEnd", []); }
    else if (r < .70 && l.spots.length > 2) { const a = pick(l.spots), b = pick(l.spots); trail.push(`two fingers: ${a[2]} + ${b[2]}`); await touch("touchStart", [[a[0], a[1], 0]]); await touch("touchStart", [[a[0], a[1], 0], [b[0], b[1], 1]]); await pause(rnd() * 120); await touch("touchEnd", [[a[0], a[1], 0]]); await touch("touchEnd", []); }
    else if (r < .79) { if (l.home && !chance(.2)) continue; trail.push("Back"); await page.evaluate(() => { window.handleAndroidBack ? window.handleAndroidBack() : window.AndroidBridge.exitApp(); }).catch(() => {}); }
    else if (r < .83) { const t = pick(["hello", "a".repeat(400), "\u{1F3AE}\u200d\u{1F3AE}", "<b>x</b>", "12345678", "ABC123", "नमस्ते", " ", "me@example.invalid"]); trail.push(`type "${t.slice(0, 12)}"`); await page.evaluate((t) => { const e = [...document.querySelectorAll("input:not([type=range]):not([type=checkbox]),textarea")].filter((x) => x.getBoundingClientRect().width > 4)[0]; if (!e) return; e.focus(); Object.getOwnPropertyDescriptor(e.tagName === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, "value").set.call(e, t); e.dispatchEvent(new Event("input", { bubbles: true })); }, t).catch(() => {}); }
    else if (r < .93) { const ev = pick(["qr", "qr", "badqr", "scancancel", "scanfallback", "cable", "cable", "lost", "back", "exited", "expired", "auth", "nvis", "lockout"]); trail.push(`phone: ${ev}`); await page.evaluate((ev) => { const P = window.__phone, W = window;
        if (ev === "qr") W.onQRScanned?.(["192.168.1.7,7777,K3Y", "gamepad://192.168.1.7:7777?key=K3Y", '{"ip":"10.0.0.2","port":7777,"key":"K"}'][Math.random() * 3 | 0]); else if (ev === "badqr") W.onQRScanned?.(["https://example.com", "", "{", "999.1.1.1", '{"ip":5}'][Math.random() * 5 | 0]);
        else if (ev === "scancancel") W.onScanCancelled?.(); else if (ev === "scanfallback") W.onScanFallback?.(); else if (ev === "cable") { P.cable = !P.cable; if (P.cable) W.onUsbTetherChanged?.(true); W.onAccessoryConnected?.(); }
        else if (ev === "lost") { P.alive = false; P.ack = 9000; } else if (ev === "back") { if (P.engine) { P.alive = true; P.ack = 5; } } else if (ev === "exited") { P.engine = P.alive = false; W.onSessionExited?.(); } else if (ev === "expired") { P.bank = P.free = 0; P.active = false; W.dispatchEvent(new Event("guest-trial-expired")); }
        else if (ev === "auth") { P.auth = "gamepados://auth?code=abc&state=x"; W.dispatchEvent(new Event("gamepados:auth-return")); } else if (ev === "nvis") W.__nvis?.({ b: 5, lx: 0.4, ly: -0.2, rx: 0, ry: 0, lt: 10, rt: 0 }); else if (ev === "lockout") { P.bank = P.free = 0; } }, ev).catch(() => {}); }
    else if (r < .96) { trail.push("app goes away and comes back"); await page.evaluate(async () => { const set = (h) => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); if (h) window.dispatchEvent(new Event("blur")); else window.dispatchEvent(new Event("focus")); }; set(true); await new Promise((r) => setTimeout(r, 60 + Math.random() * 400)); set(false); }).catch(() => {}); }
    else if (r < .985) { o.mood = pick(["ok", "ok", "ok", "offline", "hang", "slow", "broken", "portal", "empty"]); trail.push(`server: ${o.mood}`); }
    else { if (TORN) { trail.push("saved values damaged"); await page.evaluate(() => { const k = Object.keys(localStorage).filter((x) => x !== "gp_language"); for (let n = 0; n < 4 && k.length; n++) { const q = k[Math.random() * k.length | 0], v = localStorage.getItem(q) || ""; localStorage.setItem(q, ["", "null", "{}", "[]", "undefined", "7", '"x"', "[null]", '[{}]', v.slice(0, v.length / 2)][Math.random() * 10 | 0]); } }).catch(() => {}); } await start(TORN ? "with damaged saved values" : "killed and opened again"); }
    await pause(20 + rnd() * 130);
  }
  // Can Back always lead home (or out of the app)?
  o.mood = "ok"; reopen = false; let home = false; for (let k = 0; k < 14 && !home && !reopen; k++) { const l = await page.evaluate(LOOK).catch(() => null); if (l && l.home) { home = true; break; } await page.evaluate(() => window.handleAndroidBack && window.handleAndroidBack()).catch(() => {}); await pause(650); }
  if (!home && !reopen) note("Back did not lead home or out of the app at the end", who, trail, page);
  closing = true; await pause(250); const m = await page.metrics().catch(() => ({})); await ctx.close().catch(() => {});
  return { who, nodes: m.Nodes, listeners: m.JSEventListeners, heap: Math.round((m.JSHeapUsedSize || 0) / 1e6) };
}

const browsers = await Promise.all(Array.from({ length: Math.min(3, PAGES) }, () => puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, protocolTimeout: 60000,
  args: ["--proxy-server=127.0.0.1:9", "--proxy-bypass-list=<-loopback>", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"] })));
const out = await Promise.all((ONLY ? ONLY.split(",").map(Number) : Array.from({ length: PAGES }, (_, i) => i)).map((i) => session(browsers[i % browsers.length], i).catch((e) => { noteAll(`the test itself failed: ${e.message}`, `page ${i}`, []); return null; })));
await Promise.all(browsers.map((b) => b.close().catch(() => {})));
for (const r of out.filter(Boolean)) console.log(`${r.who}: ${r.nodes} nodes, ${r.listeners} listeners, ${r.heap} MB at the end`);
if (left.size) console.log(`\nstill English on a page in another language (${left.size}):\n` + [...left].map(([t, w]) => `   ${t}   <- ${w}`).join("\n"));
console.log(`${actions} actions, ${starts} starts of the app, screens seen: ${[...seen].join(", ")}`);
for (const [k, f] of [...found].sort((a, b) => b[1].n - a[1].n)) console.log(`\nFOUND ${f.n}x: ${k}\n   first on ${f.who}\n   before it: ${f.trail.join(" > ")}`);
const ours = [...found.keys()].filter((k) => !k.startsWith(OLDER)).length, older = found.size - ours;
console.log((ours ? `\n${ours} different things found` : "\nnothing found") + (older ? ` (and ${older} on the old version)` : "")); process.exit(ours ? 1 : 0);

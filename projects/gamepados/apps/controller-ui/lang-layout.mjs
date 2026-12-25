// Run: node lang-layout.mjs [width=360] [--langs=de-DE,uk] [--pics=folder]     (after `npx vite build`; needs no preview server)
// Opens the BUILT app in all 20 languages on its main screens at the size of a small phone and lists every text that is
// cut off, leaves the screen or touches the edge of its button although the English one does not (about 100 s).
// Not part of the test run: some lines are only text links without a visible edge, so a person has to look at the list
// (or at the pictures). Found on 2026-12-25: a layout name cut in Japanese, Russian and Ukrainian, "Auto backup"
// running out of its card in Spanish, the plan's name cut in Ukrainian, Support buttons squeezed in six languages.
import puppeteer from "puppeteer";
import fs from "node:fs";
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const OUT = arg("pics"); if (OUT) fs.mkdirSync(OUT, { recursive: true });
const WEB = fs.readFileSync("dist/index.html", "utf8");
const LANGS = ["en", ...(arg("langs")?.split(",") ?? fs.readdirSync("src/app/i18n/locales").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)))];
const WIDTH = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 360);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
async function open(lang, signed) {
  const page = await (await browser.createBrowserContext()).newPage();
  await page.setViewport({ width: WIDTH, height: 1500, deviceScaleFactor: 1 }); await page.emulateTimezone("Asia/Kolkata");
  await page.evaluateOnNewDocument((lang, signed) => {
    localStorage.clear(); localStorage.setItem("gp_language", lang);
    if (signed) localStorage.setItem("gp_account", JSON.stringify({ token: "t".repeat(64), user: { id: "u1", email: "player@x.invalid", displayName: "Player One" } }));
    const trial = () => JSON.stringify({ remainingSeconds: 1500, limitSeconds: 0, resetsAt: Date.now() + 1e7, bankSeconds: 1500, canEarnAd: true });
    window.AndroidBridge = { onUiReady() {}, exitApp() {}, openUrl() {}, stopEngine() {}, setScreenOrientation() {}, getDistributionChannel: () => "direct", getAppVersionName: () => "2.2.0", getAppVersionCode: () => 87,
      adsAvailable: () => true, adNetwork: () => "unity", preloadRewardedAd() {}, showRewardedAd() {}, getGuestTrialState: trial, setGuestTrialActive: trial, getUsbBroadcastAddress: () => "",
      getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: true, linkAlive: false, sinceAck: 9000, connectionType: "wireless" }) };
  }, lang, signed);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url()); const json = (b) => r.respond({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(b) });
    if (u.origin === "http://t.test") return r.respond({ status: 200, contentType: "text/html", body: WEB });
    if (u.protocol === "data:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: CORS });
    if (u.pathname === "/api/app-config") return json({ success: true, ads: { available: true, message: "" }, guest: { welcomeSeconds: 1200, adRewardSeconds: 1800, adCapSeconds: 3600, freeTime: { enabled: false } }, notice: null, kill: null, notifications: [] });
    if (u.pathname === "/api/billing/me") return json({ success: true, plan: "FREE", unlimited: false, startsAt: null, endsAt: null, autoRenew: false, source: null, today: { limitSeconds: 0, usedSeconds: 0, remainingSeconds: 1500 }, adTime: { bankSeconds: 1500, rewardSeconds: 1800, canEarn: true }, resetsAt: new Date(Date.now() + 36e5).toISOString(), resetTimezone: "Asia/Kolkata", heartbeatSeconds: 60, serverTime: new Date().toISOString() });
    if (u.pathname === "/api/account/me") return json({ success: true, user: { id: "u1", email: "player@x.invalid", displayName: "Player One" } });
    if (/sync/.test(u.pathname)) return json({ success: true, layouts: [], deleted: [], settings: null, updatedAt: null, serverTime: new Date().toISOString() });
    if (u.pathname === "/api/billing/plans") { const row = (code, name, minor) => ({ code, displayName: name, currency: "INR", priceMinor: minor, unlimited: true, dailySeconds: null, durationHours: null, durationMonths: null, purchasable: true, priceFromStore: false }); return json({ success: true, channel: "direct", currency: "INR", purchasable: true, plans: [row("LIFETIME", "Lifetime", 2900), row("PACK_LIFETIME", "The Pack", 3900)] }); }
    return r.respond({ status: 404, contentType: "application/json", headers: CORS, body: "{}" });
  });
  await page.goto("http://t.test/"); await page.waitForSelector('[data-testid="home-heading"]'); await pause(900);
  return page;
}
/** Every element with its own text: where it is in the page (so languages can be compared), lines, cut or not, touching its box. */
const look = (page) => page.evaluate(() => {
  const out = [];
  const pathOf = (e) => { const p = []; for (let x = e; x && x.id !== "root" && x !== document.body; x = x.parentElement) p.unshift((x.dataset?.testid ? "#" + x.dataset.testid : x.tagName.toLowerCase()) + ":" + [...(x.parentElement?.children ?? [])].indexOf(x)); return p.join(">"); };
  for (const e of document.querySelectorAll("#root *, body > .gp-shell *")) {
    const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()); if (!own.length) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.right < 0 || r.left > innerWidth || getComputedStyle(e).visibility === "hidden") continue;
    if (r.width < 3 || r.height < 3) continue;   // for screen readers only
    const range = document.createRange(); range.selectNodeContents(e); const rects = [...range.getClientRects()].filter((q) => q.width > 1); if (!rects.length) continue;
    const lines = new Set(rects.map((q) => Math.round(q.top / 6))).size;
    const left = Math.min(...rects.map((q) => q.left)), right = Math.max(...rects.map((q) => q.right)), bottom = Math.max(...rects.map((q) => q.bottom)), top = Math.min(...rects.map((q) => q.top));
    const cs = getComputedStyle(e);
    const cut = cs.overflow !== "visible" && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3 && cs.webkitLineClamp !== "none");
    // the drawn box around it: a button or something with a border / background
    let box = e; while (box && box !== document.body && !(box.tagName === "BUTTON" || parseFloat(getComputedStyle(box).borderTopWidth) > 0 && parseFloat(getComputedStyle(box).borderLeftWidth) > 0)) box = box.parentElement;
    const b = box && box !== document.body ? box.getBoundingClientRect() : null;
    const tight = !!b && (left - b.left < 5 || b.right - right < 5 || bottom > b.bottom + 1 || top < b.top - 1);
    out.push({ path: pathOf(e), text: e.textContent.trim().slice(0, 60), lines, cut, tight, off: right > innerWidth + 1 || left < -1, pill: !!b && box.tagName === "BUTTON" && b.height < 60 });
  }
  return out;
});
const SCREENS = {
  home: { go: async () => {} },
  "home, why": { go: async (p) => { await p.click('[data-testid="connection-see-why"]'); await pause(600); } },
  connect: { go: async (p) => { await p.click('[data-testid="connect-pc-button"]'); await pause(800); } },
  settings: { go: async (p) => { await p.click('[data-testid="nav-system-button"]'); await pause(800); } },
  "plans (guest)": { go: async (p) => { await p.click('[data-testid="nav-account-button"]'); await pause(900); } },
  account: { signed: true, go: async (p) => { await p.click('[data-testid="nav-account-button"]'); await pause(900); } },
  "connect by hand": { go: async (p) => { await p.click('[data-testid="connect-pc-button"]'); await pause(700); await p.click('[data-testid="manual-entry-toggle-button"]'); await pause(600); } },
  "connect usb": { go: async (p) => { await p.click('[data-testid="connect-pc-button"]'); await pause(700); await p.click('[data-testid="connection-usb-button"]'); await pause(500); await p.click('[data-testid="usb-mode-usbdebug-button"]'); await pause(600); await p.evaluate(() => document.querySelectorAll(".calm-help-toggle").forEach((b) => b.click())); await pause(500); } },
  "settings, all open": { go: async (p) => { await p.click('[data-testid="nav-system-button"]'); await pause(700); const n = await p.$$eval(".calm-fold-head", (b) => b.length); const all = []; for (let k = 0; k < n; k++) { await p.evaluate((k) => document.querySelectorAll(".calm-fold-head")[k]?.click(), k); await pause(450); all.push(...await look(p)); } p.__extra = all; } },
  "account, all open": { signed: true, go: async (p) => { await p.click('[data-testid="nav-account-button"]'); await pause(800); const n = await p.$$eval(".calm-fold-head", (b) => b.length); const all = []; for (let k = 0; k < n; k++) { await p.evaluate((k) => document.querySelectorAll(".calm-fold-head")[k]?.click(), k); await pause(450); all.push(...await look(p)); } p.__extra = all; } },
  "sign in": { go: async (p) => { await p.click('[data-testid="nav-account-button"]'); await pause(700); await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => /signin|sign-in/.test(b.dataset.testid || ""))?.click()); await pause(900); } },
  "make a layout": { go: async (p) => { await p.click('[data-testid="create-layout-button"]'); await pause(900); } },
};
const results = {}; const jobs = []; for (const lang of LANGS) for (const [s, d] of Object.entries(SCREENS)) jobs.push([lang, s, d]);
let i = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: 8 }, async () => { for (;;) { const j = jobs[i++]; if (!j) return; const [lang, s, d] = j;
  try { const p = await open(lang, d.signed); await d.go(p); results[`${lang}|${s}`] = p.__extra ?? await look(p); if (OUT) await p.screenshot({ path: `${OUT}/${lang}-${s.replace(/\W+/g, "-")}.png` }); await p.browserContext().close(); } catch (e) { console.log(lang, s, "ERROR", e.message.split("\n")[0]); } } }));
await browser.close();
const seen = new Map();
for (const [s] of Object.entries(SCREENS)) { const en = new Map((results[`en|${s}`] ?? []).map((x) => [x.path, x]));
  for (const lang of LANGS) for (const x of results[`${lang}|${s}`] ?? []) { const e = en.get(x.path); const why = [];
    if (x.cut && !e?.cut) why.push("CUT"); if (x.off && !e?.off) why.push("OFF SCREEN"); if (x.tight && !e?.tight) why.push("TOUCHES THE EDGE"); if (x.pill && e && x.lines > e.lines) why.push(`${x.lines} LINES IN A BUTTON`);
    if (why.length) { const k = `${s} | ${e?.text ?? x.path.slice(-60)} | ${why.join(", ")}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(`${lang}: ${x.text}`); } } }
for (const [k, v] of seen) console.log(k, "\n     ", v.slice(0, 6).join("  /  "), v.length > 6 ? `(+${v.length - 6})` : "");
console.log("languages", LANGS.length, "screens", Object.keys(SCREENS).length, "width", WIDTH, "findings", seen.size, "seconds", ((Date.now() - t0) / 1000).toFixed(0));

// Run: node kit-dom.test.mjs
// The app kit (src/kit) inside the REAL CamOS screens, in headless Chrome, with the phone and the server faked: the tester
// card's whole path (guest and signed in), update card, banner, kill lock, rating pacing, and an older phone side.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const bundle = async (contents, format = "iife") => (await build({
  stdin: { contents, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format, jsx: "automatic", platform: "browser", logLevel: "silent",
  loader: { ".css": "empty", ".woff2": "empty", ".woff": "empty", ".svg": "empty", ".png": "empty" },
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
})).outputFiles[0].text;

// ── The rules alone ──
const rules = await import("data:text/javascript," + encodeURIComponent(await bundle(
  `export { pace, FRESH, RATING } from "./src/kit/play"; export { cards } from "./src/kit/testers"; export { clean } from "./src/kit/server";`, "esm")));
{
  const { pace, FRESH, RATING, cards, clean } = rules;
  const MIN = 60e3, DAY = 864e5;
  let r = pace(FRESH, 19 * MIN, 0);
  assert.equal(r.ask, false, "19 minutes in total: not yet");
  r = pace(r.next, 2 * MIN, 0);
  assert.equal(r.ask, false, "past 20 minutes, but this session was short");
  r = pace(r.next, 5 * MIN, 10 * DAY);
  assert.equal(r.ask, true);
  let p = r.next, asks = 1, now = 10 * DAY;
  for (let i = 0; i < 200; i++) { now += DAY; r = pace(p, 5 * MIN, now); p = r.next; if (r.ask) asks++; }
  assert.equal(asks, RATING.max, "never more than the maximum");
  const t = { app: "x", name: "X", text: "", icon: "", premium: true, endsAt: null, group: false };
  assert.equal(cards([t], null, true, {}, {}).length, 0, "signed in, no answer yet: no card");
  assert.equal(cards([t], [{ app: "x", stage: "done" }], true, {}, {}).length, 0);
  assert.equal(cards([t], [{ app: "x", stage: "waiting" }], true, {}, { "x:waiting": Date.now() }).length, 0, "closed");
  assert.equal(cards([t], [{ app: "x", stage: "install" }], true, {}, { "x:waiting": Date.now() }).length, 1, "news brings it back");
  assert.equal(cards([{ ...t, endsAt: "2020-01-01T00:00:00Z" }], [], true, {}, {}).length, 0, "an ended test kept on the phone");
  assert.equal(clean({ kill: { killed: true, storeUrl: "http://x" } }).kill, null, "no safe way to update = no lock");
  assert.deepEqual(clean("rubbish"), { notes: [], banners: [], tests: [], kill: null });
}

const html = `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${(await bundle(`import "./src/camos/main";`)).replace(/<\/script>/g, "<\\/script>")}</script>`;
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];
const TEST = { app: "newapp", name: "New App", text: "Does one thing well.", icon: "", premium: true, endsAt: new Date(Date.now() + 20 * 864e5).toISOString(), group: false };

async function open({ signedIn = false, config = {}, stage = "none", play = true, old = false, email = "a@gmail.com" } = {}) {
  const seen = { config: [], join: [], urls: [], update: 0, review: 0 };
  const st = { stage };
  const page = await (await browser.createBrowserContext()).newPage();   // its own storage
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915 });
  await page.exposeFunction("__rec", (k, v) => { if (Array.isArray(seen[k])) seen[k].push(v); else seen[k]++; });
  await page.evaluateOnNewDocument(({ signedIn, play, old, email }) => {
    if (signedIn) localStorage.setItem("gp_account", JSON.stringify({ token: "tok", user: { id: "u1", email, displayName: "A" } }));
    localStorage.setItem("camos.pc", JSON.stringify({ ip: "192.168.1.5", key: "aabbccdd" }));
    window.CamOSBridge = { onUiReady() {}, version: () => "1.1.4", isTestBuild: () => false, cameras: () => "[]", blurAvailable: () => true, lowRamPhone: () => false,
      deviceName: () => "Test", adPrivacyOptionsRequired: () => false, preloadRewardedAd() {}, openUrl: (u) => window.__rec("urls", u), sendState() {}, stopScan() {}, startScan() {},
      find() {}, check() {}, start() {}, stop() {}, dim() {}, previewSaver() {}, cameraReport: () => "", directBuild: () => false, queryPlayPrices() {}, restorePurchases() {},
      ...(old ? {} : { kitInfo: () => JSON.stringify({ channel: "playstore", versionCode: 115, version: "1.1.5" }) }) };
    if (play) window.PlayKitBridge = { checkUpdate: () => setTimeout(() => window.__onPlayKitUpdate?.(true), 0), startUpdate: () => window.__rec("update", 1), requestReview: () => window.__rec("review", 1) };
  }, { signedIn, play, old, email });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "http://camos.test") return r.respond({ status: 200, contentType: "text/html", body: html });
    const h = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
    const json = (b, status = 200) => r.respond({ status, contentType: "application/json", headers: h, body: JSON.stringify(b) });
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: h });
    if (u.pathname === "/api/app-config") { seen.config.push(u.search); return json({ success: true, notifications: [], banners: [], tests: [], kill: { killed: false }, ...config }); }
    if (u.pathname === "/api/tests/me") return json({ success: true, email, tests: [{ app: "newapp", name: "New App", stage: st.stage, playEmail: "a@gmail.com", premiumUntil: null, playLink: "https://play.google.com/apps/testing/com.x.new" }] });
    if (u.pathname === "/api/tests/join") { seen.join.push({ ...JSON.parse(r.postData()), auth: !!r.headers().authorization }); if (r.headers().authorization) st.stage = "waiting"; return json({ success: true, received: true }); }
    if (u.pathname.endsWith("/me")) return json({ success: true, user: { id: "u1", email, displayName: "A" }, plan: "FREE", unlimited: false, apps: {} });
    return json({ success: true });
  });
  await page.goto("http://camos.test/");
  await page.waitForSelector(".calm-main");
  return { page, seen, st };
}
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const click = (page, sel) => page.$eval(sel, (e) => e.click());
const clickText = (page, t) => page.evaluate((t) => { [...document.querySelectorAll("[data-testid=kit-test-sheet] button")].find((b) => b.textContent === t).click(); }, t);
const CARD = "[data-testid=kit-test-newapp]", SHEET = "[data-testid=kit-test-sheet]";
const stage = (page, s) => page.waitForSelector(`${CARD}[data-stage=${s}]`, { timeout: 5000 });

try {
  { // Signed in: join → waiting → (added on the server) → install
    const { page, seen, st } = await open({ signedIn: true, config: { tests: [TEST] } });
    await stage(page, "none");
    assert.ok(seen.config.every((q) => /app=camos/.test(q)), "CamOS must never ask as GamepadOS: " + seen.config.join(" "));
    assert.match(seen.config[0], /app=camos/); assert.match(seen.config[0], /channel=playstore/); assert.match(seen.config[0], /versionCode=115/);
    assert.match(await text(page, CARD), /New App/);
    await click(page, CARD + " .kit-card-hit");
    await page.waitForSelector(SHEET);
    assert.equal(await page.$eval("#kit-email", (e) => e.value), "a@gmail.com", "their Gmail is filled in");
    assert.match(await text(page, SHEET), /Premium is free for testers until/);
    await page.$eval("#kit-email", (e) => { e.focus(); e.select(); });
    await page.keyboard.type("a@outlook.com");
    await clickText(page, "Join the test");
    await page.waitForSelector(".kit-error");
    assert.equal(seen.join.length, 0, "not a Gmail: nothing sent");
    await page.$eval("#kit-email", (e) => { e.focus(); e.select(); });
    await page.keyboard.type("A@gmail.com");
    await clickText(page, "Join the test");
    await stage(page, "waiting");
    assert.deepEqual(seen.join, [{ app: "newapp", host: "camos", playEmail: "a@gmail.com", auth: true }]);
    st.stage = "install";
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await stage(page, "install");
    await page.waitForFunction((s) => document.querySelector(s)?.dataset.stage === "install", {}, SHEET);
    await clickText(page, "Open Google Play");
    assert.deepEqual(seen.urls, ["https://play.google.com/apps/testing/com.x.new"]);
    await click(page, CARD + " .kit-card-close");
    await page.waitForFunction((s) => !document.querySelector(s), {}, CARD);
    await page.close();
  }
  { // Guest: only "received"; then "Sign in" opens Settings → Account
    const { page, seen } = await open({ config: { tests: [TEST] } });
    await stage(page, "none");
    await click(page, CARD + " .kit-card-hit");
    await page.waitForSelector("#kit-email");
    await page.type("#kit-email", "guest@gmail.com");
    await clickText(page, "Join the test");
    await stage(page, "received");
    assert.deepEqual(seen.join, [{ app: "newapp", host: "camos", email: "guest@gmail.com", auth: false }]);
    await page.waitForFunction((s) => document.querySelector(s)?.dataset.stage === "received", {}, SHEET);
    await clickText(page, "Sign in");
    await page.waitForFunction(() => !document.querySelector(".camos-start") && /sign in/i.test(document.querySelector(".calm-main").textContent), { timeout: 5000 });
    await page.close();
  }
  { // Update card, banner, and the rating after a good stream
    const { page, seen } = await open({ config: { banners: [{ id: "b1", title: "Hello banner", text: "", image: null, pinned: false, every: { mode: "open" }, action: { kind: "link", label: "Open", url: "https://www.gamepad.space/" } }] } });
    await page.waitForSelector("[data-testid=kit-update] .kit-card-hit");
    await click(page, "[data-testid=kit-update] .kit-card-hit");
    await page.waitForSelector("[data-testid=kit-banners]");
    await click(page, "[data-testid=kit-banners] .calm-banner-hit");
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(seen.update, 1); assert.deepEqual(seen.urls, ["https://www.gamepad.space/"]);
    await click(page, "[data-testid=kit-banners] .calm-banner-close");
    await page.waitForFunction(() => !document.querySelector("[data-testid=kit-banners]"));
    const stream = async (min, end) => {
      await page.evaluate((min, end) => {
        const real = Date.now;
        window.camosOnState(JSON.stringify({ state: "live", message: "", fps: 30, kbps: 1 }));
        Date.now = () => real() + min * 60e3;
        window.camosOnState(JSON.stringify({ state: end, message: "x" }));
        Date.now = real;
      }, min, end);
      await new Promise((r) => setTimeout(r, 1200));
    };
    await stream(25, "error"); assert.equal(seen.review, 0, "a stream that failed never asks");
    await stream(25, "stopped"); assert.equal(seen.review, 1);
    await stream(25, "stopped"); assert.equal(seen.review, 1, "not again right away");
    await page.close();
  }
  { // The kill lock covers the app; Escape does not close it
    const { page, seen } = await open({ config: { kill: { killed: true, message: "Please update.", storeUrl: "https://play.google.com/store/apps/details?id=com.gamepad.camos" } } });
    await page.waitForSelector("[data-testid=kit-kill]");
    await page.keyboard.press("Escape");
    assert.match(await text(page, "[data-testid=kit-kill]"), /Update CamOS.*Please update\..*1\.1\.5/s);
    await click(page, "[data-testid=kit-kill] button");
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(seen.urls.length, 1);
    await page.close();
  }
  { // Older phone side, website build: no version sent, no Play parts, nothing drawn
    const { page, seen } = await open({ old: true, play: false });
    await new Promise((r) => setTimeout(r, 500));
    assert.doesNotMatch(seen.config[0], /versionCode/);
    assert.equal(await page.$eval(".camos-kit", (e) => e.childElementCount), 0);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("kit-dom: all passed");
} finally { await browser.close(); }

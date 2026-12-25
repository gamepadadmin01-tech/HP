// Run: node back-and-bad-answers.test.mjs     (after npm run build:all)
// Faults found by re-reading the whole app before 2.2.0 (2026-12-25). None of them may come back:
//   1. Android's Back closes the pop-up on top: the notifications, "See why?", free time. It used to leave the app.
//   2. Our server having a bad minute (500, 502, a web page instead of an answer) or no internet keeps the player signed
//      in. Only "this sign-in is not valid" (401) ends it. One restart of the server used to sign out whoever opened
//      the app in that moment.
//   3. An answer without its main part, and a broken saved copy, never crash the Account page.
//   4. The wait between two ads never gets longer than a minute because the phone's clock was set back.
//   5. The feedback form takes every real address. Since 2.1.2 it refused those with an "s" next to the "@" (chris@...).
//   6. A name a player typed (a layout, themselves) is shown as typed in every language, also inside a sentence; the
//      app's own layout names are translated. "Until Dawn" was shown as "Bis Dawn".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const APP = readFileSync(new URL("./dist/index.html", import.meta.url), "utf8");
const here = new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
const out = await build({
  stdin: { contents: `import * as account from "./src/app/store/account"; import * as ads from "./src/app/store/rewardedAd"; window.__t = { account, ads };`, resolveDir: here, loader: "ts" },
  bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent", define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const STORES = `<!doctype html><meta charset="utf-8"><body><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const CONFIG = { success: true, ads: { available: true, message: "" }, guest: { freeTime: { enabled: false } }, notice: null, kill: null, notifications: [] };
const ACCOUNT = { token: "t".repeat(64), user: { id: "u1", email: "a@x.invalid", displayName: "Player" } };

/** `api(path)` gives [status, body] or null for "no internet"; `store` is the phone's saved data. */
async function open(html, { api = () => null, store = {}, tele = {} } = {}) {
  const page = await (await browser.createBrowserContext()).newPage();   // its own storage: the checks run side by side
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915 });
  await page.evaluateOnNewDocument((store, tele) => {
    if (!sessionStorage.getItem("__once")) { sessionStorage.setItem("__once", "1"); localStorage.clear(); for (const [k, v] of Object.entries(store)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); }
    window.__exits = 0;
    const trial = () => JSON.stringify({ remainingSeconds: 300, limitSeconds: 0, resetsAt: Date.now() + 1e7, bankSeconds: 300, canEarnAd: true });
    window.AndroidBridge = { onUiReady() {}, exitApp() { window.__exits++; }, openUrl() {}, stopEngine() {}, setScreenOrientation() {},
      getDistributionChannel: () => "direct", getAppVersionName: () => "2.2.0", getAppVersionCode: () => 87, getUsbBroadcastAddress: () => "",
      adsAvailable: () => true, adNetwork: () => "unity", preloadRewardedAd() {}, showRewardedAd() {},
      getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: false, linkAlive: false, ...tele }),
      getGuestTrialState: trial, setGuestTrialActive: trial, creditGuestFreeTime: () => JSON.stringify({ ...JSON.parse(trial()), credited: true }) };
  }, store, tele);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "http://t.test") return r.respond({ status: 200, contentType: "text/html", body: html });
    if (u.protocol === "data:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: CORS });
    const a = api(u.pathname);
    if (!a) return r.abort("failed");
    return r.respond({ status: a[0], contentType: typeof a[1] === "string" ? "text/html" : "application/json", headers: CORS, body: typeof a[1] === "string" ? a[1] : JSON.stringify(a[1]) });
  });
  await page.goto("http://t.test/");
  return { page, errors };
}
const back = (page) => page.evaluate(() => window.handleAndroidBack());
const exits = (page) => page.evaluate(() => window.__exits);
/** True once `box` is gone (its closing animation is over); false when it is still there after 5 s. */
const gone = (page, box) => page.waitForFunction((b) => !document.querySelector(b), { timeout: 5000, polling: 50 }, box).then(() => true, () => false);

/** Opened with `opener`, Back must take `box` away and stay in the app; the next Back leaves it. */
async function backCloses(name, options, opener, box) {
  const { page, errors } = await open(APP, options);
  await page.waitForSelector('[data-testid="home-heading"]'); await pause(900);
  await page.waitForSelector(opener, { timeout: 6000 });
  await page.click(opener);
  await page.waitForSelector(box, { timeout: 6000 }); await pause(500);
  await back(page);
  assert.ok(await gone(page, box), `${name}: Back closes it`);
  assert.equal(await exits(page), 0, `${name}: and the app stays open`);
  await back(page); await pause(200);
  assert.equal(await exits(page), 1, `${name}: the next Back leaves the app, as always`);
  // the same with Escape (a keyboard on a tablet)
  await page.click(opener); await page.waitForSelector(box, { timeout: 6000 }); await pause(400);
  await page.keyboard.press("Escape");
  assert.ok(await gone(page, box), `${name}: Escape closes it too`);
  assert.deepEqual(errors, [], name);
  await page.close();
  return `Back: ${name}`;
}
const configOnly = (more) => (p) => (p === "/api/app-config" ? [200, { ...CONFIG, ...more }] : [404, {}]);

async function signIn(name, answer, stays) {
  const { page, errors } = await open(STORES, { store: { gp_account: ACCOUNT }, api: (p) => (p === "/api/account/me" ? answer : [404, {}]) });
  await page.evaluate(() => window.__t.account.revalidate());
  const got = await page.evaluate(() => ({ session: window.__t.account.getSession()?.user.email ?? null, saved: localStorage.getItem("gp_account") }));
  assert.equal(got.session, stays ? "a@x.invalid" : null, `${name}: ${stays ? "still signed in" : "signed out"}`);
  assert.equal(!!got.saved, stays, `${name}: the same after a restart`);
  assert.deepEqual(errors, [], name);
  await page.close();
  return `sign-in: ${name}`;
}

/** Signed in, the Account page open, every call answered with `body`. */
async function badAnswer(name, body, store = {}) {
  const { page, errors } = await open(APP, { store: { gp_account: ACCOUNT, ...store }, api: (p) => (p === "/api/app-config" ? [200, CONFIG] : [200, body]) });
  await page.waitForSelector('[data-testid="home-heading"],[data-testid="crash-screen"]'); await pause(600);
  await page.evaluate(() => document.querySelector('[data-testid="nav-account-button"]')?.click()); await pause(1400);
  const got = await page.evaluate(() => ({ crash: !!document.querySelector('[data-testid="crash-screen"]'), why: localStorage.getItem("gp_last_crash"), card: !!document.querySelector('[data-testid="account-card"]'), text: document.querySelector("#root").innerText }));
  assert.equal(got.crash, false, `${name}: no crash screen (${got.why})`);
  assert.ok(got.card, `${name}: the Account page is on screen`);
  assert.doesNotMatch(got.text, /undefined|NaN|\[object/, `${name}: nothing odd is printed`);
  assert.deepEqual(errors, [], name);
  await page.close();
  return `bad answer: ${name}`;
}

async function feedbackAddresses() {
  const { page, errors } = await open(APP, { api: configOnly({}) });
  await page.waitForSelector('[data-testid="home-heading"]'); await pause(600);
  await page.evaluate(() => window.dispatchEvent(new Event("gamepados:feedback")));
  await page.waitForSelector(".calm-fb-text", { timeout: 6000 });
  await page.type(".calm-fb-text", "The left stick is great.");
  const takes = async (address) => {
    await page.$eval('.calm-fb-form input[type="email"]', (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); }, address);
    await pause(60);
    return page.$eval(".calm-fb-card .calm-lay-primary", (b) => !b.disabled);
  };
  for (const a of ["chris@gmail.com", "player@sky.com", "s@s.sh", "jo@x.in", " anna@mail.co.uk "]) assert.equal(await takes(a), true, `the feedback form takes ${a}`);
  for (const a of ["", "chris", "chris@gmail", "@gmail.com", "chris@", "a b@c.de", "a@@b.de"]) assert.equal(await takes(a), false, `the feedback form refuses "${a}"`);
  assert.deepEqual(errors, []);
  await page.close();
  return "feedback form: real addresses are taken, wrong ones refused";
}

async function typedNames() {
  const de = JSON.parse(readFileSync(new URL("./src/app/i18n/locales/de-DE.json", import.meta.url), "utf8"));
  const pad = (n, name) => ({ padId: `p${n}`, name, color: "#6366f1", buttons: [] });
  const { page, errors } = await open(APP, { api: configOnly({}), store: { gp_language: "de-DE", custom_pads: [pad(1, "New"), pad(2, "Until Dawn"), pad(3, "Racing"), pad(4, "Custom Pad")],
    gp_account: { ...ACCOUNT, user: { ...ACCOUNT.user, displayName: "Guest" } } } });
  await page.waitForSelector('[data-testid="home-heading"]'); await pause(900);
  const names = await page.$$eval(".calm-card-name", (l) => l.map((e) => e.textContent));
  for (const n of ["New", "Until Dawn", "Racing"]) assert.ok(names.includes(n), `the layout is still called "${n}" (${names.join(" | ")})`);
  for (const n of ["Custom Pad", "Standard Controller"]) assert.ok(!names.includes(n) && names.includes(de[n]), `the app's own "${n}" is translated (${names.join(" | ")})`);
  const menu = await page.$$eval("button[aria-label]", (l) => l.map((e) => e.getAttribute("aria-label")));
  assert.ok(menu.includes(de["Play {name}"].replace("{name}", "New")), "a typed name inside a sentence stays, the sentence is German");
  assert.ok(menu.includes(de["Play {name}"].replace("{name}", de["Custom Pad"])), "the app's own name inside a sentence is translated");
  const own = await page.evaluate(() => [...document.querySelectorAll("[data-no-translate]")].map((e) => e.textContent));
  assert.ok(own.includes("Guest"), `the player's own name is not translated (${own.join(" | ")})`);
  assert.deepEqual(errors, []);
  await page.close();
  return "names a player typed stay as typed, the app's own are translated";
}

async function adWait() {
  const { page } = await open(STORES);
  const left = async (next) => {
    await page.evaluate((n) => { localStorage.setItem("gp_ad_cooldown", JSON.stringify({ next: Date.now() + n, fails: 1, at: Date.now() })); }, next);
    await page.reload();
    return page.evaluate(() => window.__t.ads.adCooldownLeft());
  };
  const normal = await left(35_000);
  assert.ok(normal > 30_000 && normal <= 35_000, `a real wait is kept over a restart (${normal})`);
  assert.equal(await left(3 * 3600_000), 0, "a clock set back three hours: no wait");
  assert.equal(await left(-5_000), 0, "a wait that is over");
  await page.close();
  return "ad wait: kept, but never locked by the clock";
}

try {
  const list = [{ id: "a1", text: "Version 2.2 is out.", pinned: false }];
  const freeTime = { enabled: true, seconds: 1800, belowSeconds: 1800, perDay: 6, title: "", body: "" };
  const done = await Promise.all([
    backCloses("the notifications", { api: configOnly({ notifications: list }) }, '[data-testid="notice-bell"]', '[data-testid="notice-item"]'),
    backCloses("See why?", { api: configOnly({}), tele: { engineRunning: true, linkAlive: false, sinceAck: 9000, connectionType: "wireless" } }, '[data-testid="connection-see-why"]', '[data-testid="connection-why-dialog"]'),
    signIn("the server answers 500", [500, { success: false, error: "Internal error" }], true),
    signIn("the server is restarting (502 page)", [502, "<html>Bad gateway</html>"], true),
    signIn("no internet", null, true),
    signIn("an answer without the account", [200, { success: true }], true),
    signIn("this sign-in is not valid any more", [401, { success: false, code: "unauthenticated", error: "Please sign in." }], false),
    adWait(),
    feedbackAddresses(),
    typedNames(),
  ]);
  done.push(...await Promise.all([
    badAnswer("only 'success'", { success: true }),
    badAnswer("an empty object", {}),
    badAnswer("a list", []),
    badAnswer("plans without a list, a plan without today", { success: true, plans: {}, plan: "FREE" }),
    badAnswer("a broken saved copy", { success: true }, { gp_billing: { email: "a@x.invalid", entitlement: {}, catalogue: {} } }),
    (async () => {   // free time is on the out-of-ads Account page of a guest
      const { page, errors } = await open(APP, { api: (p) => (p === "/api/app-config" ? [200, { ...CONFIG, ads: { available: false, message: "No ads now" }, guest: { freeTime } }]
        : p === "/api/guest/free-time" ? [200, { success: true, seconds: 1800, tapsLeft: 4 }] : [404, {}]) });
      await page.waitForSelector('[data-testid="home-heading"]'); await pause(900);
      await page.click('[data-testid="nav-account-button"]'); await pause(900);
      await page.waitForSelector('[data-testid="free-time-button"]', { timeout: 6000 });
      await page.click('[data-testid="free-time-button"]'); await pause(1200);
      const box = '[role="dialog"]';
      assert.match(await page.$eval(box, (e) => e.innerText), /30 minutes added/, "free time: the pop-up says what was added");
      await back(page);
      assert.ok(await gone(page, box), "free time: Back closes the pop-up");
      assert.equal(await exits(page), 0, "free time: and the app stays open");
      assert.deepEqual(errors, []);
      await page.close();
      return "Back: free time";
    })(),
  ]));
  for (const d of done) console.log("ok - " + d);
  console.log("back-and-bad-answers.test.mjs — all checks passed");
} finally {
  await browser.close();
}

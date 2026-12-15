// Run: node camos-google-dom.test.mjs
// Sign in with Google in CamOS (2026-12-15). The REAL CamOS screens in headless Chrome, signed out, bridge and server faked:
//   website build (googleNative() true): Account & Premium → Sign in shows the Google button; tapping it asks the server for a
//     nonce and opens Android's chooser with our web client id; the ID token is traded at /google/idtoken and the person is
//     signed in. If the phone can't do it, the page says so (CamOS has no browser fallback).
//   Play build (no googleNative): no Google button.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const out = await build({
  stdin: { contents: `import "./src/camos/main";`, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent",
  loader: { ".css": "empty", ".woff2": "empty", ".woff": "empty", ".svg": "empty", ".png": "empty" },
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const html = `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open({ native }) {
  const calls = { chooser: [], idtoken: [] };
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 });
  await page.exposeFunction("__rec", (kind, v) => { calls[kind].push(v); });
  await page.evaluateOnNewDocument((native) => {
    localStorage.clear();
    window.CamOSBridge = {
      onUiReady() {}, version: () => "1.1.4", isTestBuild: () => false, cameras: () => "[]", blurAvailable: () => true, lowRamPhone: () => false,
      deviceName: () => "Test phone", adPrivacyOptionsRequired: () => false, preloadRewardedAd() {}, openUrl() {}, sendState() {},
      stopScan() {}, startScan() {}, find() {}, check() {}, stop() {}, dim() {}, previewSaver() {}, cameraReport: () => "",
      directBuild: () => native, queryPlayPrices() {}, restorePurchases() {},
      ...(native ? { googleNative: () => true, googleSignInNative: (id, nonce) => window.__rec("chooser", { id, nonce }) } : {}),
    };
  }, native);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "http://camos.test") return r.respond({ status: 200, contentType: "text/html", body: html });
    const json = (body, status = 200) => r.respond({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body) });
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    if (u.pathname.endsWith("/google/config")) return json({ success: true, enabled: true, webClientId: "web-client.apps.googleusercontent.com" });
    if (u.pathname.endsWith("/google/nonce")) return json({ success: true, nonce: "n-123" });
    if (u.pathname.endsWith("/google/idtoken")) { calls.idtoken.push(JSON.parse(r.postData() || "{}")); return json({ success: true, token: "tok", user: { id: "u1", email: "g@x.invalid", displayName: "Gee" } }); }
    if (u.pathname.endsWith("/me") && !u.pathname.includes("billing")) return json({ success: true, user: { id: "u1", email: "g@x.invalid", displayName: "Gee" } });
    if (u.pathname === "/api/billing/me") return json({ success: true, plan: "FREE", unlimited: false, apps: { gamepados: false, camos: false }, pack: false,
      today: { limitSeconds: 0, usedSeconds: 0, remainingSeconds: 1800 }, resetsAt: new Date(Date.now() + 36e5).toISOString(), resetTimezone: "Asia/Kolkata",
      heartbeatSeconds: 60, serverTime: new Date().toISOString() });
    return json({ success: true });
  });
  await page.goto("http://camos.test/");
  await page.waitForSelector(".calm-account-shortcut", { timeout: 10000 });
  await page.click(".calm-account-shortcut");
  await page.waitForSelector("[data-testid='camos-signin-line']", { timeout: 8000 });
  await page.click("[data-testid='camos-signin-line']");
  await sleep(600);
  return { page, calls };
}

try {
  { // website build
    const { page, calls } = await open({ native: true });
    await page.waitForSelector("[data-testid='auth-google-button']", { timeout: 5000 });
    await page.click("[data-testid='auth-google-button']");
    await sleep(400);
    assert.deepEqual(calls.chooser, [{ id: "web-client.apps.googleusercontent.com", nonce: "n-123" }], "opens Android's chooser with our client id + server nonce");
    await page.evaluate(() => window.onNativeGoogleResult(JSON.stringify({ idToken: "idt" })));
    await sleep(600);
    assert.deepEqual(calls.idtoken, [{ idToken: "idt", nonce: "n-123" }], "trades the ID token with the same nonce");
    const acct = await page.evaluate(() => JSON.parse(localStorage.getItem("gp_account") || "null"));
    assert.equal(acct && acct.user.email, "g@x.invalid", "signed in");
    // a phone that can't: says so, does not try a browser
    const { page: p2 } = await open({ native: true });
    await p2.waitForSelector("[data-testid='auth-google-button']", { timeout: 5000 });
    await p2.click("[data-testid='auth-google-button']");
    await sleep(300);
    await p2.evaluate(() => window.onNativeGoogleResult(JSON.stringify({ error: "unavailable" })));
    await sleep(300);
    const text = await p2.evaluate(() => document.body.innerText);
    assert.match(text, /isn't available on this phone/, "explains instead of failing silently");
  }
  { // Play build
    const { page } = await open({ native: false });
    assert.equal(await page.$("[data-testid='auth-google-button']"), null, "no Google button in the Play build");
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("camos-google-dom: all checks passed");
} finally { await browser.close(); }

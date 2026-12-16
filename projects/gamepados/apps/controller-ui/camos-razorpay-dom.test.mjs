// Run: node camos-razorpay-dom.test.mjs
// CamOS sells through Razorpay in the website build (2026-12-15). The REAL CamOS screens in headless Chrome, with the phone
// bridge and the server faked:
//   website build: the two plan cards show ₹19 / ₹39; tapping CamOS Lifetime asks the server for a CAMOS_LIFETIME order and opens
//                  Razorpay's sheet with the SERVER's amount; the sheet's answer is verified by the server (never trusted by
//                  the phone); the Pack asks for PACK_LIFETIME; cancelling says nothing and verifies nothing.
//   Play build:    directBuild() is false, so a tap opens Google Play (buyPlay) and never touches Razorpay.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const entry = `import "./src/camos/main";`;
const out = await build({
  stdin: { contents: entry, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent",
  loader: { ".css": "empty", ".woff2": "empty", ".woff": "empty", ".svg": "empty", ".png": "empty" },
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const html = `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];

async function open({ direct }) {
  const calls = { order: [], verify: [], razorpay: [], buyPlay: [] };
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 });
  await page.exposeFunction("__rec", (kind, v) => { calls[kind].push(v); });
  await page.evaluateOnNewDocument((direct) => {
    localStorage.clear();
    localStorage.setItem("gp_account", JSON.stringify({ token: "tok", user: { id: "u1", email: "a@x.invalid", displayName: "A" } }));
    window.CamOSBridge = {
      onUiReady() {}, version: () => "1.1.4", isTestBuild: () => false, cameras: () => "[]", blurAvailable: () => true, lowRamPhone: () => false,
      deviceName: () => "Test phone", adPrivacyOptionsRequired: () => false, preloadRewardedAd() {}, openUrl() {}, sendState() {},
      stopScan() {}, startScan() {}, find() {}, check() {}, stop() {}, dim() {}, previewSaver() {}, cameraReport: () => "",
      directBuild: () => direct,
      startRazorpayCheckout: (json) => { window.__rec("razorpay", JSON.parse(json)); return true; },
      buyPlay: (uid, product) => window.__rec("buyPlay", product),
      queryPlayPrices() {}, restorePurchases() {},
    };
  }, direct);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "http://camos.test") return r.respond({ status: 200, contentType: "text/html", body: html });
    const json = (body, status = 200) => r.respond({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body) });
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    if (u.pathname === "/api/auth/me" || u.pathname.endsWith("/me") && !u.pathname.includes("billing")) return json({ success: true, user: { id: "u1", email: "a@x.invalid", displayName: "A" } });
    if (u.pathname === "/api/billing/me") return json({ success: true, plan: "FREE", unlimited: false, apps: { gamepados: false, camos: false }, pack: false,
      today: { limitSeconds: 0, usedSeconds: 0, remainingSeconds: 1800 }, resetsAt: new Date(Date.now() + 36e5).toISOString(), resetTimezone: "Asia/Kolkata",
      heartbeatSeconds: 60, serverTime: new Date().toISOString() });
    if (u.pathname === "/api/billing/razorpay/order") {
      const body = JSON.parse(r.postData() || "{}"); calls.order.push(body);
      return json({ success: true, kind: "order", orderId: "order_X", keyId: "rzp_test_k", planCode: body.planCode, currency: "INR",
        amountMinor: body.planCode === "PACK_LIFETIME" ? 3900 : 1900 });
    }
    if (u.pathname === "/api/billing/razorpay/verify") { calls.verify.push(JSON.parse(r.postData() || "{}")); return json({ success: true, plan: "CAMOS_LIFETIME", endsAt: null }); }
    return json({ success: true });
  });
  await page.goto("http://camos.test/");
  await page.waitForSelector(".calm-account-shortcut", { timeout: 10000 });
  await page.click(".calm-account-shortcut");           // the crown: Account & Premium
  await page.waitForSelector(".console-plan-card[data-plan='AD'] .console-plan-buy", { timeout: 8000 });
  return { page, calls };
}
const cardText = (page) => page.$$eval(".console-plan-card", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  { // website build
    const { page, calls } = await open({ direct: true });
    const texts = await cardText(page);
    assert.ok(texts.some((t) => /CamOS Lifetime/.test(t) && /₹19/.test(t)), "CamOS Lifetime shows ₹19: " + JSON.stringify(texts));
    assert.ok(texts.some((t) => /The Pack/.test(t) && /₹39/.test(t)), "The Pack shows ₹39");
    // CamOS Lifetime
    await page.click(".console-plan-card[data-plan='AD'] .console-plan-buy");
    await sleep(400);
    assert.deepEqual(calls.order, [{ planCode: "CAMOS_LIFETIME", currency: "INR" }], "asks the server for a CamOS Lifetime order");
    assert.equal(calls.razorpay.length, 1, "opens Razorpay's sheet once");
    assert.equal(calls.razorpay[0].amount, 1900, "with the SERVER's amount");
    assert.equal(calls.razorpay[0].orderId, "order_X");
    assert.equal(calls.buyPlay.length, 0, "never Google Play in the website build");
    // the sheet answers: the server must verify it
    await page.evaluate(() => window.camosOnRazorpay(JSON.stringify({ status: "ok", razorpay_payment_id: "pay_1", razorpay_order_id: "order_X", razorpay_signature: "sig" })));
    await sleep(400);
    assert.equal(calls.verify.length, 1, "the server verifies the payment");
    assert.equal(calls.verify[0].planCode, "CAMOS_LIFETIME");
    assert.equal(calls.verify[0].razorpay_signature, "sig");
    // cancelling: nothing verified, nothing said
    await page.click(".console-plan-card[data-plan='LIFETIME'] .console-plan-buy");
    await sleep(400);
    assert.equal(calls.order[1].planCode, "PACK_LIFETIME", "the Pack asks for a Pack order");
    assert.equal(calls.razorpay[1].amount, 3900);
    await page.evaluate(() => window.camosOnRazorpay(JSON.stringify({ status: "cancelled" })));
    await sleep(300);
    assert.equal(calls.verify.length, 1, "a cancelled payment is not verified");
    await page.close();
  }
  { // Play build
    const { page, calls } = await open({ direct: false });
    await page.click(".console-plan-card[data-plan='AD'] .console-plan-buy");
    await sleep(300);
    assert.deepEqual(calls.buyPlay, ["camos_lifetime"], "the Play build opens Google Play");
    assert.equal(calls.order.length, 0, "and never asks for a Razorpay order");
    assert.equal(calls.razorpay.length, 0);
    await page.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("camos-razorpay-dom.test.mjs — all assertions passed");
} finally {
  await browser.close();
}
process.exit(0);

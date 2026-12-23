// Run (with the controller-ui preview on 5187 running): node pad-symbols.test.mjs
// The pad's symbols are prepared once while Home is idle (padSymbols.ts): hidden, one at a time, nothing left on the page,
// and they are the symbols the pad really draws.
import assert from "node:assert/strict";
import puppeteer from "puppeteer";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  const page = await browser.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith("http://127.0.0.1:5187/") || r.url().startsWith("data:") ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument(() => {
    window.AndroidBridge = { onUiReady() {}, exitApp() {}, getNetworkTelemetryJson: () => "{}", getUsbBroadcastAddress: () => "", stopEngine() {}, setScreenOrientation() {}, setNativeInputGeometry() {}, setNativeInputActive() {}, setNativeGyroConfig() {} };
    window.__seen = [];
    document.addEventListener("DOMContentLoaded", () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.parentNode === null && n.nodeType === 1 && /visibility: ?hidden/.test(n.style?.cssText || "") && n.querySelector("svg text")) window.__seen.push(n.textContent);
    }))).observe(document.body, { childList: true }));
  });
  await page.setViewport({ width: 412, height: 915 });
  await page.goto("http://127.0.0.1:5187/"); await page.waitForSelector('[data-testid="home-heading"]'); await pause(4500);
  const seen = await page.evaluate(() => window.__seen);
  assert.deepEqual([...new Set(seen)].sort(), ["≡", "▲", "▶", "▼", "◀", "🎮"].sort(), "all six symbols were prepared, and removed again");
  await page.evaluate(() => document.querySelector(".calm-pad-preview").click()); await pause(1500);
  const pad = await page.evaluate(() => document.querySelector('[data-screen="pad"]').textContent);
  for (const s of new Set(seen)) assert.ok(pad.includes(s), `the pad draws ${s}`);
  assert.deepEqual(errors, []);
  console.log("pad-symbols.test.mjs — all assertions passed");
} finally { await browser.close(); }

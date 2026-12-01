// Run: node notifications-list-dom.test.mjs   (after npm run build:all && npm run build:camos)
// The notifications list in the BUILT apps (owner, 2026-12-01), with a pretend server:
//   GamepadOS (dist/index.html): several at once, pinned first, the pinned one has no clear button, "Clear all"
//     clears the rest, the dot goes away once opened, and it stays that way after a restart.
//   CamOS (dist-camos/camos.html): asks with ?app=camos and shows its own list.
import puppeteer from "puppeteer";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const GP = readFileSync(new URL("./dist/index.html", import.meta.url), "utf8");
const CAM = readFileSync(new URL("./dist-camos/camos.html", import.meta.url), "utf8");

const LIST = [
  { id: "p1", text: "CamOS is coming on 15 December.", pinned: true, action: { kind: "link", label: "I'm in", url: "https://gamepad.space/" } },
  { id: "a1", text: "Version 2.2 is out.", pinned: false },
  { id: "b1", text: "Weekend tip: try the new layouts.", pinned: false, action: { kind: "plans", label: "See plans" } },
];
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const asked = [];

async function open(html, bridge) {
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915 });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = r.url();
    if (u.startsWith("http://t.test/")) return r.respond({ status: 200, contentType: "text/html", body: html });
    if (u.includes("/api/app-config")) {
      asked.push(u);
      return r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ success: true, ads: { available: true, message: "" }, guest: {}, kill: null,
          notice: { id: "a1", text: "Version 2.2 is out." }, notifications: u.includes("app=camos") ? [LIST[0]] : LIST }) });
    }
    return u.startsWith("data:") ? r.continue() : r.abort("failed");
  });
  await page.evaluateOnNewDocument(bridge);
  await page.goto("http://t.test/");
  return { page, errors };
}
const gpBridge = () => {
  window.AndroidBridge = { onUiReady() {}, exitApp() {}, openUrl(u) { window.__opened = u; }, getDistributionChannel: () => "direct",
    getAppVersionName: () => "2.2.0", getAppVersionCode: () => 80,
    getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: false, linkAlive: false }), getUsbBroadcastAddress: () => "", stopEngine() {} };
};
const bellLabel = (page) => page.$eval('[data-testid="notice-bell"]', (b) => b.getAttribute("aria-label"));
const items = (page) => page.$$eval('[data-testid="notice-item"]', (els) => els.map((e) => ({
  text: e.querySelector('[data-testid="notice-text"]').textContent, pinned: e.dataset.pinned === "1", clear: !!e.querySelector('[data-testid="notice-clear"]') })));
const waitLabel = async (page, want) => { for (let i = 0; i < 40 && (await bellLabel(page)) !== want; i++) await pause(150); assert.equal(await bellLabel(page), want); };

try {
  // ── GamepadOS ──
  let { page, errors } = await open(GP, gpBridge);
  await page.waitForSelector('[data-testid="notice-bell"]');
  await waitLabel(page, "Notifications, 3 new");
  await page.click('[data-testid="notice-bell"]');
  await page.waitForSelector('[data-testid="notice-item"]'); await pause(500);
  let got = await items(page);
  assert.deepEqual(got.map((i) => i.text), LIST.map((i) => i.text), "pinned first; the old single notice is not shown twice");
  assert.deepEqual(got.map((i) => i.clear), [false, true, true], "the pinned one can't be cleared");
  const clearAll = await page.$$eval("button", (bs) => bs.filter((b) => b.textContent === "Clear all").length);
  assert.equal(clearAll, 1);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Clear all").click());
  await pause(700);
  got = await items(page);
  assert.deepEqual(got.map((i) => i.text), [LIST[0].text], "only the pinned one is left");
  await page.screenshot({ path: join(tmpdir(), "notifications-list-gamepados.png") });
  // Its link button opens the browser.
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "I'm in").click());
  await pause(300);
  assert.equal(await page.evaluate(() => window.__opened), "https://gamepad.space/");
  await waitLabel(page, "Notifications");
  assert.deepEqual(errors, []);
  // Restart: still cleared, nothing new.
  await page.reload(); await page.waitForSelector('[data-testid="notice-bell"]'); await pause(1500);
  assert.equal(await bellLabel(page), "Notifications", "no dot after a restart");
  await page.click('[data-testid="notice-bell"]'); await page.waitForSelector('[data-testid="notice-item"]'); await pause(400);
  assert.equal((await items(page)).length, 1, "cleared ones stay cleared");
  console.log("ok - GamepadOS: list, pinned stays, clear all, link, remembered after restart");
  await page.close();

  // ── CamOS ──
  ({ page, errors } = await open(CAM, () => {}));
  await page.waitForSelector('[data-testid="notice-bell"]', { timeout: 15000 });
  await waitLabel(page, "Notifications, 1 new");
  assert.ok(asked.some((u) => u.includes("app=camos") && !u.includes("installId")), "CamOS asks for its own list, no install id");
  await page.click('[data-testid="notice-bell"]'); await page.waitForSelector('[data-testid="notice-item"]'); await pause(500);
  got = await items(page);
  assert.deepEqual(got, [{ text: LIST[0].text, pinned: true, clear: false }]);
  await page.screenshot({ path: join(tmpdir(), "notifications-list-camos.png") });
  assert.deepEqual(errors, []);
  console.log("ok - CamOS: its own list in the top bar");
} finally {
  await browser.close();
}
console.log("notifications-list-dom.test.mjs — all checks passed");

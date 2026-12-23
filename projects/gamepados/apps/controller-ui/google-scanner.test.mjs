// Run (with the controller-ui preview on 5187 running): node google-scanner.test.mjs
// Pairing with Google's scanner screen (2.2.1): the page waits on a plain screen, takes the code, closes on cancel,
// can scan again after a bad code, and turns into the camera window if the phone cannot use Google's scanner.
import assert from "node:assert/strict";
import puppeteer from "puppeteer";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];
try {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith("http://127.0.0.1:5187/") || r.url().startsWith("data:") ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument(() => {
    window.__calls = []; window.__alive = false;
    window.AndroidBridge = { onUiReady() {}, exitApp() {}, getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: window.__alive, linkAlive: window.__alive, connectionType: "wireless" }),
      getUsbBroadcastAddress: () => "", stopEngine() {}, usesGoogleScanner: () => true,
      startCameraScan() { window.__calls.push("start"); }, stopCameraScan() { window.__calls.push("stop"); },
      connectToPC(ip, port, key) { window.__calls.push(`connect ${ip} ${port} ${key}`); window.__alive = true; } };
  });
  await page.setViewport({ width: 915, height: 412 });
  await page.goto("http://127.0.0.1:5187/");
  await page.waitForSelector('[data-testid="home-heading"]'); await pause(600);
  const has = (id) => page.evaluate((i) => !!document.querySelector(`[data-testid="${i}"]`), id);
  const calls = () => page.evaluate(() => window.__calls);
  const open = async () => { await page.click('[data-testid="scan-qr-button"]'); await page.waitForSelector('[data-testid="google-scanner-wait"]'); await pause(400); };

  await page.click('[data-testid="connect-pc-button"]'); await pause(500);
  await open();
  assert.equal(await has("qr-scanner-screen"), false, "no camera window behind Google's scanner");
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="google-scanner-wait"]')).backgroundColor);
  assert.ok(/^rgb\(/.test(bg) && bg !== "rgb(0, 0, 0)", `the waiting screen is solid (${bg})`);

  await page.evaluate(() => window.onScanCancelled()); await pause(700);
  assert.ok(await has("scan-qr-button"), "closing Google's scanner goes back to the connect page");
  assert.equal(await has("google-scanner-wait"), false);

  await open();
  await page.evaluate(() => window.onQRScanned("https://example.com")); await pause(300);
  const rescan = await page.evaluateHandle(() => [...document.querySelectorAll('[data-testid="google-scanner-wait"] button')].find((b) => b.textContent.trim() === "Rescan"));
  assert.ok(rescan.asElement(), "a wrong code offers Rescan");
  const before = (await calls()).filter((c) => c === "start").length;
  await rescan.asElement().click(); await pause(200);
  assert.equal((await calls()).filter((c) => c === "start").length, before + 1, "Rescan opens Google's scanner again");

  await page.evaluate(() => window.onScanFallback()); await pause(200);
  assert.ok(await has("qr-scanner-screen"), "without Google's scanner the page becomes our camera window");
  await page.click('[data-testid="close-scanner-button"]'); await pause(700);

  await open();
  await page.evaluate(() => window.onQRScanned("192.168.1.34,7777,777a51b3")); await pause(1200);
  assert.ok((await calls()).includes("connect 192.168.1.34 7777 777a51b3"), "a good code pairs");
  assert.ok(await has("home-heading"), "and the app goes home once the PC answers");
  assert.deepEqual(errors, [], "no page errors");
  console.log("google-scanner.test.mjs — all assertions passed");
} finally { await browser.close(); }

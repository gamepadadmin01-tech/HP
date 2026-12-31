// Run: node gyro-zero-tablet.test.mjs   (needs the preview server on port 5187)
// A tablet that is landscape by nature was calibrated a quarter turn out before 2.2.2; that saved middle is turned back once.
import puppeteer from "puppeteer";
import assert from "node:assert/strict";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  for (const [what, type, angle, x, want] of [
    ["tablet, first side", "landscape-primary", 0, -88, 2], ["tablet, other side", "landscape-secondary", 180, 91, 1], ["tablet started upright", "portrait-primary", 90, -90, 0],
    ["tablet never turned out", "landscape-primary", 0, 5, 5], ["phone", "portrait-primary", 0, -88, -88], ["phone in landscape", "landscape-primary", 90, 91, 91]]) {
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setRequestInterception(true);
    page.on("request", (r) => (/^(http:\/\/127\.0\.0\.1:5187\/|data:)/.test(r.url()) ? r.continue() : r.abort()));
    await page.evaluateOnNewDocument((type, angle, x) => {
      Object.defineProperty(window.screen, "orientation", { value: { type, angle, addEventListener() {}, removeEventListener() {} } });
      if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem("gp_gyro_zero", JSON.stringify({ x, y: 7 })); }
    }, type, angle, x);
    for (const run of ["first start", "second start"]) {
      await page.goto("http://127.0.0.1:5187/"); await page.waitForSelector('button[aria-label^="Play "]');
      assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem("gp_gyro_zero"))), { x: want, y: 7 }, `${what}, ${run}`);
    }
    // calibrated anew at a wide angle: never touched again
    await page.evaluate(() => localStorage.setItem("gp_gyro_zero", JSON.stringify({ x: -80, y: 0 }))); await page.reload(); await page.waitForSelector('button[aria-label^="Play "]');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("gp_gyro_zero"))).x, -80, what);
    console.log("ok  " + what);
  }
  console.log("PASS saved tilt middle on tablets");
} finally { await browser.close(); }

// Run: node purchase-double-tap.test.mjs   (no server needed)
// Razorpay (website and Uptodown build): two plans tapped quickly must open ONE payment sheet (2026-12-31: two could open and
// both be paid). After a cancel, a failed order, or a sheet that never answers, buying again must work.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";
const out = await build({
  stdin: { contents: `import { purchase } from "./src/app/store/purchase"; window.buy = (code) => purchase({ code, currency: "INR", displayName: code, purchasable: true });`,
    resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "ts", sourcefile: "entry.ts" },
  bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent", define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}", __PLAY__: "false" },
});
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  let status = 200;
  page.on("request", async (r) => {
    if (r.url() === "http://shop.test/") return r.respond({ contentType: "text/html", body: "<!doctype html><body>" });
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers });
    if (!/razorpay\/order/.test(r.url())) return r.abort();
    await new Promise((d) => setTimeout(d, 800));
    r.respond({ status, headers, contentType: "application/json", body: JSON.stringify(status === 200 ? { success: true, keyId: "k", amountMinor: 1, currency: "INR", orderId: "o" } : { success: false, message: "no" }) });
  });
  await page.evaluateOnNewDocument(() => {
    window.sheets = 0;
    window.AndroidBridge = { getDistributionChannel: () => "direct", getAppVersionName: () => "2.2.2", getAppVersionCode: () => 92, startRazorpayCheckout: () => { window.sheets++; } };
    localStorage.setItem("gp_account", JSON.stringify({ token: "t", user: { id: "u", email: "player@example.com", displayName: "P" } }));
  });
  await page.goto("http://shop.test/"); await page.addScriptTag({ content: out.outputFiles[0].text });
  const wait = (ms) => new Promise((d) => setTimeout(d, ms)), sheets = () => page.evaluate(() => window.sheets);
  const cancel = () => page.evaluate(() => window.onPurchaseResult(JSON.stringify({ status: "cancelled" })));

  await page.evaluate(() => { window.a = window.buy("ONE"); window.b = window.buy("TWO"); });
  assert.match(JSON.stringify(await page.evaluate(() => window.b)), /already in progress/); await wait(1200);
  assert.equal(await sheets(), 1); console.log("ok  two quick taps: one sheet, the second says a purchase is in progress");
  await cancel(); assert.equal(await page.evaluate(async () => (await window.a).ok), false); await wait(1600);
  await page.evaluate(() => { window.a = window.buy("TWO"); }); await wait(1200); assert.equal(await sheets(), 2); console.log("ok  cancelled, then bought again");
  await wait(1600); await page.evaluate(() => { window.c = window.buy("ONE"); }); await wait(1200);
  assert.equal(await sheets(), 3); console.log("ok  a sheet that never answered does not block the next try");
  await cancel(); await wait(1600); status = 500; await page.evaluate(() => window.buy("ONE")); status = 200;
  await page.evaluate(() => { window.buy("ONE"); }); await wait(1200); assert.equal(await sheets(), 4); console.log("ok  a failed order does not block the next try");
  console.log("PASS purchase double tap");
} finally { await browser.close(); }

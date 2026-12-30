// Run (after `npx vite build`): node make-with-ai-dom.test.mjs [--pics=folder]
// "Make with AI", the button beside "Create a layout" on Home (2.2.1): it opens its own pop-up, the link really reaches the
// clipboard, a refused clipboard says so, the code box imports, "Create a layout" is as before, and nothing leaves the
// screen on small phones in long languages.
import assert from "node:assert/strict";
import fs from "node:fs";
import puppeteer from "puppeteer";

const pics = process.argv.find((a) => a.startsWith("--pics="))?.slice(7);
if (pics) fs.mkdirSync(pics, { recursive: true });
const WEB = fs.readFileSync("dist/index.html", "utf8");
const LINK = "https://supportportal.gamepad.space/mcp";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [], asked = [];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
const widget = { uid: "cb1", type: "button", shape: "circle", opacity: 1, haptic: 60, macroBits: [], label: "A", x: 200, y: 200, r: 56, normColor: "rgba(255, 104, 38, 0.12)", heldColor: "rgba(255, 104, 38, 0.85)" };
const pad = { name: "AI Racing Test", color: "#6366f1", buttons: [widget] };

async function open({ lang = "en", width = 360, height = 740, clip = "ok", button = "make-with-ai-button" } = {}) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((lang, clip) => {
    localStorage.setItem("gp_language", lang);
    window.__clip = [];
    // clip: "ok" = the normal way works, "old" = only the older way works, "none" = the phone refuses both
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x) => { if (clip !== "ok") throw new Error("no"); window.__clip.push(x); } } });
    document.execCommand = (c) => { if (c !== "copy" || clip === "none") return false; window.__clip.push(document.activeElement.value); return true; };
    window.AndroidBridge = { onUiReady() {}, exitApp() {}, stopEngine() {}, setScreenOrientation() {}, getUsbBroadcastAddress: () => "", getNetworkTelemetryJson: () => "{}" };
  }, lang, clip);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "https://t.test") return r.respond({ status: 200, contentType: "text/html", body: WEB });
    if (u.protocol === "data:") return r.continue();
    if (u.pathname.startsWith("/api/pads/")) {
      asked.push(u.pathname);
      const ok = u.pathname.endsWith("/5YQW7C");
      return r.respond({ status: ok ? 200 : 404, contentType: "application/json", headers: CORS, body: JSON.stringify(ok ? { success: true, pad } : { success: false, error: "No layout found for that code." }) });
    }
    return r.abort();   // nothing in this test reaches the internet
  });
  await page.goto("https://t.test/");
  await page.waitForSelector('[data-testid="home-heading"]'); await pause(700);
  if (pics) await page.screenshot({ path: `${pics}/home-${lang}-${width}x${height}.png` });
  if (button === null) return page;
  await page.click(`[data-testid="${button}"]`);
  await page.waitForSelector(".calm-lay-card", { timeout: 5000 }); await pause(500);
  return page;
}
const tapRow = async (page, id) => { await page.click(`[aria-controls="${id}"]`); await pause(600); };
const openIds = (page) => page.evaluate(() => [...document.querySelectorAll('.calm-lay-card .calm-collapse[data-open="1"]')].map((e) => e.id));
const btns = (page) => page.evaluate(() => [...document.querySelectorAll(".calm-lay-ai-btn")].map((b) => b.textContent));
const tapCopy = async (page, i) => { await (await page.$$(".calm-lay-ai-btn"))[i].click(); await pause(150); };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);

async function normalUse() {
  const page = await open();
  assert.equal(await text(page, ".calm-lay-title"), "Make with AI");
  assert.equal((await page.$$(".calm-lay-option")).length, 0, "only the steps, no layout list");
  await tapCopy(page, 0); assert.deepEqual(await btns(page), ["Copied"]);
  assert.deepEqual(await page.evaluate(() => window.__clip), [LINK]);
  assert.ok(!(await text(page, ".calm-lay-ai")).includes("pedals"), "no example in the pop-up");
  const importCode = async (c) => { await page.type(".calm-lay-ai input", c); await page.click(".calm-lay-ai .calm-lay-primary"); await pause(500); };
  await importCode("zzzzzz");
  assert.match(await text(page, ".calm-lay-ai [role=alert]"), /No layout found/);
  await page.$eval(".calm-lay-ai input", (e) => e.select());
  await importCode("5yqw7c");
  assert.match(await text(page, ".calm-lay-ai [role=status]"), /Added “AI Racing Test”/);
  assert.deepEqual(asked, ["/api/pads/ZZZZZZ", "/api/pads/5YQW7C"]);
  assert.ok(await page.evaluate(() => JSON.stringify({ ...localStorage }).includes("AI Racing Test")), "the layout is saved");
  await page.click('.calm-lay-card [aria-label="Close"]'); await pause(500);
  assert.equal(await page.$(".calm-lay-card"), null, "it closes");
}
async function olderCopy() {
  const page = await open({ clip: "old" });
  await tapCopy(page, 0);
  assert.deepEqual(await page.evaluate(() => window.__clip), [LINK], "the older way copies the link");
  assert.equal(await page.$("textarea"), null, "and leaves nothing behind");
}
async function noCopy() {
  const page = await open({ clip: "none" });
  await tapCopy(page, 0);
  assert.deepEqual(await btns(page), ["Copy link"], "never says Copied when it is not");
  assert.match(await text(page, ".calm-lay-ai [role=alert]"), /Press and hold/);
}
async function createIsAsBefore() {
  const page = await open({ button: "create-layout-button" });
  assert.equal(await text(page, ".calm-lay-title"), "Create a layout");
  const rows = await page.evaluate(() => [...document.querySelectorAll(".calm-lay-option")].map((b) => b.textContent));
  assert.deepEqual(rows, ["Standard Controller", "Standard Racing Controller", "Create custom pad", "Import from code"]);
  assert.equal(await page.$(".calm-lay-ai"), null);
  await tapRow(page, "calm-lay-import"); assert.deepEqual(await openIds(page), ["calm-lay-import"]);
  await tapRow(page, "calm-lay-import"); assert.deepEqual(await openIds(page), []);
}
async function homeButtons(lang, width) {
  const page = await open({ lang, width, button: null });
  const r = await page.evaluate(() => ["create-layout-button", "make-with-ai-button"].map((id) => { const e = document.querySelector(`[data-testid="${id}"]`), b = e.getBoundingClientRect(); return { top: b.top, right: b.right, height: b.height, cut: e.querySelector("span").getBoundingClientRect().right > b.right - 8 }; }));
  for (const b of r) assert.ok(b.right <= width - 8 && !b.cut && b.height >= 44 && b.height < 60, `${lang} ${width}: ${JSON.stringify(b)}`);
  const shine = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('[data-testid="make-with-ai-button"]'), "::after"); return [c.animationName, c.pointerEvents]; });
  assert.deepEqual(shine, ["calm-ai-shine", "none"], "the button shines and the light takes no taps");
  if (lang === "en") assert.equal(r[0].top, r[1].top, `English ${width}: side by side`);
}
async function look(lang, width, height) {
  const page = await open({ lang, width, height });
  if (pics) await page.screenshot({ path: `${pics}/${lang}-${width}x${height}.png` });
  const bad = await page.evaluate(() => {
    const out = [], card = document.querySelector(".calm-lay-card").getBoundingClientRect();
    const copyLink = document.querySelector(".calm-lay-ai-btn").getBoundingClientRect();
    if (copyLink.top < card.top || copyLink.bottom > card.bottom) out.push("the first step is not in view after opening");
    const link = document.querySelector('.calm-lay-ai-text');
    if (link.clientHeight > parseFloat(getComputedStyle(link).lineHeight) * 1.5) out.push("the link takes two lines");
    if (card.left < 0 || card.right > innerWidth || card.top < 0 || card.bottom > innerHeight) out.push("the pop-up leaves the screen");
    for (const e of document.querySelectorAll(".calm-lay-ai *, .calm-lay-option")) {
      const r = e.getBoundingClientRect();
      const cut = e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && e.tagName !== "INPUT";
      if (r.left < card.left - 1 || r.right > card.right + 1 || cut) out.push(`${e.tagName} ${e.textContent.slice(0, 40)}`);
    }
    const step = document.querySelector(".calm-lay-step");
    step.scrollTop = 1e6;
    if (document.querySelector(".calm-lay-ai .calm-lay-primary").getBoundingClientRect().bottom > card.bottom + 1) out.push("Import cannot be reached");
    step.scrollTop = 0;
    return out;
  });
  assert.deepEqual(bad, [], `${lang} ${width}x${height}`);
}
try {
  await Promise.all([normalUse(), olderCopy(), noCopy(), createIsAsBefore()]);
  await Promise.all([look("en", 360, 740), look("de-DE", 320, 568), look("ru-RU", 360, 640), look("en", 740, 360)]);
  await Promise.all([look("hi-IN", 360, 740), look("ja-JP", 320, 568), look("tr-TR", 360, 640), look("uk", 740, 360)]);
  const langs = fs.readdirSync("src/app/i18n/locales").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  await Promise.all([homeButtons("en", 360), homeButtons("en", 393), homeButtons("ru-RU", 320)]);
  for (let i = 0; i < langs.length; i += 5) await Promise.all(langs.slice(i, i + 5).map((l) => homeButtons(l, 360)));
  assert.deepEqual(errors, [], "no page errors");
  console.log("make-with-ai-dom.test.mjs: all assertions passed");
} finally { await browser.close(); }

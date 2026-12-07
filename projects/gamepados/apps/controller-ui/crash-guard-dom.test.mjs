// Run: node crash-guard-dom.test.mjs
// The crash safety net (owner, 2026-12-07), the REAL CrashGuard in headless Chrome around a screen that throws while
// drawing — the way the signed-in tester bug blanked the whole app that day:
//   * a crash shows "Something went wrong" with Reopen (never a blank page), and tells the phone to drop the splash
//     and go back to portrait;
//   * Reopen reloads and keeps every saved thing (sign-in, layouts);
//   * crashing again within two minutes while signed in also offers "Sign out and reopen", which removes ONLY the
//     sign-in; signed out, or after a quiet gap, it is not offered;
//   * the real Google Play page is wrapped too: an older server's tester answer no longer blanks it (two layers now).
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const root = new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
const entry = `
import React from "react";
import { createRoot } from "react-dom/client";
import { CrashGuard } from "./src/app/components/CrashGuard";
function Screen() {
  if (localStorage.getItem("boom") === "1") throw new TypeError("Cannot read properties of undefined (reading 'state')");
  return <p data-testid="fine">All good</p>;
}
createRoot(document.getElementById("root")).render(<CrashGuard><Screen /></CrashGuard>);
`;
const out = await build({
  stdin: { contents: entry, resolveDir: root, loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent",
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "true" },
});
const html = `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log("ok -", name); };
const ACCOUNT = JSON.stringify({ token: "tok", user: { id: "u1", email: "a@gmail.com", displayName: "P" } });

/** `seed` runs once, before the first load only (a reload keeps what the page itself stored). */
async function open(seed) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((seed) => {
    window.__bridge = [];
    window.AndroidBridge = { setScreenOrientation: (o) => window.__bridge.push("orientation:" + o), onUiReady: () => window.__bridge.push("ready") };
    if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.clear(); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); }
  }, seed);
  await page.setRequestInterception(true);
  page.on("request", (r) => r.url().startsWith("http://t.test/") ? r.respond({ status: 200, contentType: "text/html", body: html }) : r.abort("failed"));
  await page.goto("http://t.test/");
  return page;
}
const has = (page, id) => page.$(`[data-testid="${id}"]`).then(Boolean);

try {
  await t("no crash: the screen draws as normal, nothing recorded", async () => {
    const page = await open({});
    assert.ok(await has(page, "fine"));
    assert.equal(await has(page, "crash-screen"), false);
    assert.equal(await page.evaluate(() => localStorage.getItem("gp_last_crash")), null);
    await page.close();
  });

  await t("a crash shows 'Something went wrong' + Reopen, not a blank page; the phone drops the splash and goes portrait", async () => {
    const page = await open({ boom: "1", gp_account: ACCOUNT, gp_layouts: "[1]" });
    await page.waitForSelector('[data-testid="crash-screen"]');
    assert.match(await page.$eval('[data-testid="crash-screen"]', (e) => e.textContent), /Something went wrong/);
    assert.ok(await has(page, "crash-reopen"));
    assert.equal(await has(page, "crash-signout"), false, "first crash: no sign-out offer yet");
    assert.deepEqual(await page.evaluate(() => window.__bridge), ["orientation:portrait", "ready"]);
    const c = JSON.parse(await page.evaluate(() => localStorage.getItem("gp_last_crash")));
    assert.equal(c.count, 1); assert.match(c.message, /reading 'state'/);
    // The crash screen covers the whole window.
    const box = await page.$eval('[data-testid="crash-screen"]', (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
    assert.deepEqual(box, await page.evaluate(() => [innerWidth, innerHeight]));
    await page.close();
  });

  await t("Reopen reloads and keeps everything; a second crash in a row offers 'Sign out and reopen', which removes only the sign-in", async () => {
    const page = await open({ boom: "1", gp_account: ACCOUNT, gp_layouts: "[1]" });
    await page.waitForSelector('[data-testid="crash-reopen"]');
    await Promise.all([page.waitForNavigation(), page.click('[data-testid="crash-reopen"]')]);
    await page.waitForSelector('[data-testid="crash-screen"]');
    assert.equal(await page.evaluate(() => localStorage.getItem("gp_account")), ACCOUNT, "Reopen keeps the sign-in");
    assert.ok(await has(page, "crash-signout"), "second crash in a row, signed in: offered");
    assert.match(await page.$eval('[data-testid="crash-screen"]', (e) => e.textContent), /Signing out and back in often fixes it/);
    await page.evaluate(() => localStorage.setItem("boom", "0"));   // pretend the sign-in was what broke it
    await Promise.all([page.waitForNavigation(), page.click('[data-testid="crash-signout"]')]);
    await page.waitForSelector('[data-testid="fine"]');
    assert.equal(await page.evaluate(() => localStorage.getItem("gp_account")), null, "signed out");
    assert.equal(await page.evaluate(() => localStorage.getItem("gp_layouts")), "[1]", "layouts untouched");
    await page.close();
  });

  await t("signed out: a repeat crash offers Reopen only; after a quiet gap the count starts again", async () => {
    const page = await open({ boom: "1", gp_last_crash: JSON.stringify({ message: "x", at: Date.now() - 10_000, count: 1 }) });
    await page.waitForSelector('[data-testid="crash-screen"]');
    assert.equal(await has(page, "crash-signout"), false);
    await page.close();
    const old = await open({ boom: "1", gp_account: ACCOUNT, gp_last_crash: JSON.stringify({ message: "x", at: Date.now() - 10 * 60_000, count: 4 }) });
    await old.waitForSelector('[data-testid="crash-screen"]');
    assert.equal(await has(old, "crash-signout"), false, "ten minutes later it is a fresh first crash");
    assert.equal(JSON.parse(await old.evaluate(() => localStorage.getItem("gp_last_crash"))).count, 1);
    await old.close();
  });

  await t("in another language the crash screen speaks it", async () => {
    const page = await open({ boom: "1", gp_language: "de-DE" });
    await page.waitForSelector('[data-testid="crash-screen"]');
    assert.match(await page.$eval('[data-testid="crash-screen"]', (e) => e.textContent), /Etwas ist schiefgelaufen.*Neu öffnen/s);
    await page.close();
  });
} finally {
  await browser.close();
}
console.log(`\n${ok} passed`);

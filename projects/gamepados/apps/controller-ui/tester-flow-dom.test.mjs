// Run: node tester-flow-dom.test.mjs
// The tester screens of the Google Play build (owner's plan, 2026-12-07), the REAL components in headless Chrome with a
// pretend server:
//   * signed out, first launch: the invitation; "Continue as guest" asks a Gmail, then the same Gmail again, and the
//     guest hears only "Request received" (the request carries no token);
//   * signed in with a Gmail account: "Use this email?"; signed in with another address: must give a Gmail, sent as playEmail;
//   * Added and not activated: the Activate card on every open (Later / Back puts it off), Activate starts the 3 days;
//   * the Tester button: "Join as a tester" restarts the question, "Tester status" opens the panel with the Play button.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const entry = `
import React from "react";
import { createRoot } from "react-dom/client";
import { TesterFlow } from "./src/app/components/TesterFlow";
import { TesterStatusButton } from "./src/app/components/TesterStatus";
function App() { return <div className="gp-shell"><TesterFlow active={true} /><div style={{ padding: "300px 20px 0" }}><div className="calm-round-row" style={{ "--n": 1 }}><TesterStatusButton column={2} from="50%" /></div></div></div>; }
createRoot(document.getElementById("root")).render(<App />);
`;
const out = await build({
  stdin: { contents: entry, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent",
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "true" },
});
const html = `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log("ok -", name); };

/** A page with a pretend server. `me` = what GET /api/testers/me answers (signed in only). `calls` records every tester call. */
async function open({ account = null, prompted = false, me = null, joinAnswer = { success: true, joined: true, stage: "waiting" } }) {
  const page = await browser.newPage();
  const calls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 412, height: 915 });
  await page.evaluateOnNewDocument((account, prompted) => {
    try { localStorage.clear(); if (account) localStorage.setItem("gp_account", JSON.stringify(account)); if (prompted) localStorage.setItem("gp_tester_prompted_v1", "1"); } catch {}
  }, account, prompted);
  await page.setRequestInterception(true);
  let current = me;
  page.on("request", (r) => {
    const u = r.url();
    if (u.startsWith("http://t.test/")) return r.respond({ status: 200, contentType: "text/html", body: html });
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: CORS });
    const json = (body, status = 200) => r.respond({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (u.includes("/api/testers/me")) { calls.push({ path: "me", auth: r.headers().authorization }); return current ? json({ success: true, ...current }) : json({ success: false, error: "no" }, 401); }
    if (u.includes("/api/testers/join")) {
      const body = JSON.parse(r.postData() || "{}"); calls.push({ path: "join", auth: r.headers().authorization, body });
      if (account && joinAnswer.success) current = { ...(current || {}), joined: true, status: "new", stage: "waiting", playEmail: body.playEmail || account.user.email };
      return json(joinAnswer, joinAnswer.success ? 200 : 400);
    }
    if (u.includes("/api/testers/activate")) {
      calls.push({ path: "activate", auth: r.headers().authorization });
      const endsAt = new Date(Date.now() + 72 * 3600e3).toISOString();
      current = { ...current, stage: "activated", activatedAt: new Date().toISOString(), offer: { state: "active", endsAt } };
      return json({ success: true, offer: current.offer });
    }
    if (u.includes("/api/billing/") || u.includes("/api/")) return json({ success: false, error: "not in this test" }, 500);
    return r.abort("failed");
  });
  await page.goto("http://t.test/");
  await page.waitForSelector('[data-testid="tester-button"]');
  return { page, calls };
}
const signedIn = (email) => ({ token: "tok", user: { id: "u1", email, displayName: "Player" } });
const baseMe = (over = {}) => ({ email: "a@gmail.com", joined: false, status: null, stage: "none", playEmail: null, activatedAt: null,
  offer: { state: "none", endsAt: null }, premiumUntil: null, playLink: null, joinedAt: null, name: "Player", ...over });
const step = (page) => page.evaluate(() => document.querySelector('[data-testid="tester-flow"]')?.getAttribute("data-step") || "");
const waitStep = async (page, want, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await step(page)) === want) { await pause(240); return; } await pause(80); } throw new Error(`step "${want}" never showed (is "${await step(page)}")`); };
const title = (page) => page.$eval('[data-testid="tester-title"]', (e) => e.textContent);
const type = async (page, text) => { await page.waitForSelector('[data-testid="tester-input"]'); await page.focus('[data-testid="tester-input"]'); await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); await page.keyboard.type(text); };
const clickText = async (page, text) => {
  const ok = await page.evaluate((text) => { const b = [...document.querySelectorAll('[data-testid="tester-flow"] button')].find((x) => x.textContent.trim() === text); if (!b) return false; b.click(); return true; }, text);
  assert.ok(ok, `button "${text}"`);
};
const error = (page) => page.$eval('[data-testid="tester-error"]', (e) => e.textContent).catch(() => "");

try {
  await t("signed out, first launch: the invitation, then a guest asks with a Gmail typed twice and hears only 'Request received'", async () => {
    const { page, calls } = await open({});
    await waitStep(page, "invite");
    assert.match(await title(page), /Join our testers/);
    const text = await page.$eval('[data-testid="tester-flow"]', (e) => e.textContent);
    assert.ok(text.includes("3 days of unlimited playtime and free CamOS Premium until 31 December"), "the invitation text");
    assert.ok(!/100/.test(text), "never mentions the Play limit");
    assert.ok(text.includes("Sign in") && text.includes("Continue as guest"));
    await clickText(page, "Continue as guest");
    await waitStep(page, "guest-email");
    await type(page, "someone@yahoo.com"); await clickText(page, "Next");
    assert.match(await error(page), /Google account/, "a non-Gmail is refused");
    await type(page, "Someone@Gmail.com"); await clickText(page, "Next");
    await waitStep(page, "guest-confirm");
    assert.equal(await page.$eval('[data-testid="tester-typed"]', (e) => e.textContent), "Someone@Gmail.com");
    await type(page, "other@gmail.com"); await clickText(page, "Send request");
    assert.match(await error(page), /not the same/);
    await type(page, "someone@gmail.com"); await clickText(page, "Send request");
    await waitStep(page, "received");
    assert.match(await title(page), /Request received/);
    const join = calls.find((c) => c.path === "join");
    assert.equal(join.auth, undefined, "a guest sends no token");
    assert.equal(join.body.email, "someone@gmail.com"); assert.equal(join.body.source, "app");
    await clickText(page, "Done"); await pause(400);
    assert.equal(await step(page), "");
    assert.equal(await page.$eval('[data-testid="tester-button"] .calm-round-label', (e) => e.textContent), "Tester status", "a guest who asked sees Tester status");
    await page.click('[data-testid="tester-button"]'); await page.waitForSelector('[data-testid="tester-panel"]');
    assert.match(await page.$eval('[data-testid="tester-panel"]', (e) => e.textContent), /Request received/);
    assert.ok(!/waiting|on the list|added/i.test(await page.$eval('[data-testid="tester-panel"]', (e) => e.textContent)), "a guest sees no real status");
    assert.ok(await page.evaluate(() => !!localStorage.getItem("gp_tester_guest")));
    await page.close();
  });

  await t("signed in with a Gmail account: 'Use this email?' -> Yes joins with the account's own email", async () => {
    const { page, calls } = await open({ account: signedIn("a@gmail.com"), me: baseMe() });
    await waitStep(page, "prompt");
    assert.ok((await page.$eval('[data-testid="tester-flow"]', (e) => e.textContent)).includes("Use a@gmail.com for testing in the Play Store?"));
    assert.ok((await page.$eval('[data-testid="tester-flow"]', (e) => e.textContent)).includes("Slots are limited"));
    await clickText(page, "Yes");
    await waitStep(page, "waiting");
    const join = calls.find((c) => c.path === "join");
    assert.equal(join.auth, "Bearer tok"); assert.equal(join.body.playEmail, undefined, "the account email is used");
    await page.close();
  });

  await t("signed in with a non-Gmail account: must give a Google account, sent as playEmail", async () => {
    const { page, calls } = await open({ account: signedIn("me@work.org"), me: baseMe({ email: "me@work.org" }) });
    await waitStep(page, "prompt");
    assert.ok((await page.$eval('[data-testid="tester-flow"]', (e) => e.textContent)).includes("Please give a Google account for testing in Play Store."));
    await type(page, "me@work.org"); await clickText(page, "Send");
    assert.match(await error(page), /Google account/);
    assert.equal(calls.filter((c) => c.path === "join").length, 0, "nothing sent for a non-Gmail");
    await type(page, "player@gmail.com"); await clickText(page, "Send");
    await waitStep(page, "waiting");
    assert.equal(calls.find((c) => c.path === "join").body.playEmail, "player@gmail.com");
    await page.close();
  });

  await t("signed in, 'Use another email' lets the player type a different Gmail", async () => {
    const { page, calls } = await open({ account: signedIn("a@gmail.com"), me: baseMe() });
    await waitStep(page, "prompt");
    await clickText(page, "Use another email");
    await waitStep(page, "prompt-email");
    await type(page, "second@gmail.com"); await clickText(page, "Send");
    await waitStep(page, "waiting");
    assert.equal(calls.find((c) => c.path === "join").body.playEmail, "second@gmail.com");
    await page.close();
  });

  await t("asked before and already in: nothing at start-up", async () => {
    const { page } = await open({ account: signedIn("a@gmail.com"), prompted: true, me: baseMe({ joined: true, status: "new", stage: "waiting" }) });
    await pause(2600);
    assert.equal(await step(page), "");
    await page.close();
  });

  await t("Added and not activated: the Activate card on every open; Later (and Escape) puts it off; Activate starts the 3 days", async () => {
    const added = baseMe({ joined: true, status: "added", stage: "added", playLink: "https://play.google.com/apps/internaltest/x", premiumUntil: "2026-12-31T18:30:00.000Z", offer: { state: "available", endsAt: null } });
    const first = await open({ account: signedIn("a@gmail.com"), prompted: true, me: added });
    await waitStep(first.page, "activate");
    assert.match(await title(first.page), /You got 3 days unlimited/);
    await clickText(first.page, "Later"); await pause(400);
    assert.equal(await step(first.page), "");
    assert.equal(first.calls.filter((c) => c.path === "activate").length, 0, "Later starts nothing");
    await first.page.close();
    // the next open: it comes again; Escape (the Back button) is Later too
    const second = await open({ account: signedIn("a@gmail.com"), prompted: true, me: added });
    await waitStep(second.page, "activate");
    await second.page.keyboard.press("Escape"); await pause(400);
    assert.equal(await step(second.page), "");
    await second.page.close();
    // the third: Activate
    const third = await open({ account: signedIn("a@gmail.com"), prompted: true, me: added });
    await waitStep(third.page, "activate");
    await clickText(third.page, "Activate");
    await waitStep(third.page, "activated");
    assert.match(await title(third.page), /Unlimited is on/);
    assert.equal(third.calls.find((c) => c.path === "activate").auth, "Bearer tok");
    await clickText(third.page, "Continue"); await pause(300);
    assert.equal(await step(third.page), "");
    await third.page.close();
  });

  await t("Added and NOT first launch, but a new account: Activate wins over the first-launch question", async () => {
    const { page } = await open({ account: signedIn("a@gmail.com"), prompted: false, me: baseMe({ joined: true, status: "added", stage: "added", offer: { state: "available", endsAt: null } }) });
    await waitStep(page, "activate");
    await page.close();
  });

  await t("Tester button: 'Join as a tester' restarts the question; 'Tester status' shows the status and the Play button once Added", async () => {
    const declined = await open({ account: signedIn("a@gmail.com"), prompted: true, me: baseMe() });
    await pause(2300);
    assert.equal(await step(declined.page), "", "declined before: nothing on its own");
    assert.equal(await declined.page.$eval('[data-testid="tester-button"] .calm-round-label', (e) => e.textContent), "Join as a tester");
    await declined.page.click('[data-testid="tester-button"]');
    await waitStep(declined.page, "prompt");
    await declined.page.close();

    const waiting = await open({ account: signedIn("a@gmail.com"), prompted: true, me: baseMe({ joined: true, status: "new", stage: "waiting", playEmail: "play@gmail.com" }) });
    await waiting.page.waitForFunction(() => document.querySelector('[data-testid="tester-button"] .calm-round-label')?.textContent === "Tester status");
    await waiting.page.click('[data-testid="tester-button"]'); await waiting.page.waitForSelector('[data-testid="tester-panel"]');
    const w = await waiting.page.$eval('[data-testid="tester-panel"]', (e) => e.textContent);
    assert.ok(w.includes("You are on the list") && w.includes("play@gmail.com"), w);
    assert.equal(await waiting.page.$('[data-testid="tester-play-button"]'), null, "no Play button before being added");
    await waiting.page.close();

    const added = await open({ account: signedIn("a@gmail.com"), prompted: true, me: baseMe({ joined: true, status: "added", stage: "activated", playLink: "https://play.google.com/apps/internaltest/x",
      premiumUntil: "2026-12-31T18:30:00.000Z", offer: { state: "active", endsAt: new Date(Date.now() + 3600e3).toISOString() } }) });
    await added.page.waitForFunction(() => document.querySelector('[data-testid="tester-button"] .calm-round-label')?.textContent === "Tester status");
    await added.page.click('[data-testid="tester-button"]'); await added.page.waitForSelector('[data-testid="tester-play-button"]');
    const a = await added.page.$eval('[data-testid="tester-panel"]', (e) => e.textContent);
    assert.ok(a.includes("You are a tester") && a.includes("31 December") && a.includes("Unlimited GamepadOS until"), a);
    await added.page.mouse.click(20, 40); await pause(600);                      // a tap elsewhere folds it back
    assert.equal(await added.page.$('[data-testid="tester-panel"]'), null, "folded back");
    await added.page.close();
  });

  await t("the panel grows out of the button on the app's critically damped spring: no overshoot, then folds back", async () => {
    const { page } = await open({ account: signedIn("a@gmail.com"), prompted: true, me: baseMe({ joined: true, status: "new", stage: "waiting" }) });
    await page.waitForFunction(() => document.querySelector('[data-testid="tester-button"] .calm-round-label')?.textContent === "Tester status");
    const samples = await page.evaluate(async () => {
      const out = [];
      document.querySelector('[data-testid="tester-button"]').click();
      const t0 = performance.now();
      await new Promise((resolve) => { const tick = () => { const el = document.querySelector('[data-testid="tester-panel"]');
        if (el) { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform); out.push([performance.now() - t0, m.d, parseFloat(getComputedStyle(el).opacity), getComputedStyle(el).transformOrigin]); }
        performance.now() - t0 < 700 ? requestAnimationFrame(tick) : resolve(); }; requestAnimationFrame(tick); });
      return out;
    });
    assert.ok(samples.length > 10, "frames sampled");
    assert.ok(samples[0][1] < 0.95 && samples[0][2] < 0.7, `starts smaller and faint (${samples[0][1]}, ${samples[0][2]})`);
    assert.ok(Math.max(...samples.map((s) => s[1])) <= 1.001, "never grows past full size (motion.ts: no bounce)");
    assert.ok(Math.abs(samples[samples.length - 1][1] - 1) < 0.01, "settles at full size");
    await page.mouse.click(5, 5);
    const gone = await page.waitForFunction(() => !document.querySelector('[data-testid="tester-panel"]'), { timeout: 600 }).then(() => true, () => false);
    assert.ok(gone, "folds back within the quick exit");
    await page.close();
  });
} finally {
  await browser.close();
}
assert.deepEqual(errors, [], "no page errors");
console.log(`\n${ok} passed`);

// Run: node plan-panel-pack-dom.test.mjs
// The signed-in plan panel and the Pack (2026-12-14). The REAL PlanPanel in headless Chrome with the server faked:
//   free player            -> Lifetime and the Pack are offered, the Pack highlighted
//   Lifetime ("App only")  -> ONLY the Pack is offered (an unlimited account used to be shown nothing at all)
//   Pack owner             -> nothing is offered, and the plan is called "The Pack" (the server still reports
//                             such an account as LIFETIME for older builds; `pack: true` is what tells them apart)
//   Play build, Lifetime   -> the Pack card carries Google Play's price for gpos_pack
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const entry = `
import React from "react";
import { createRoot } from "react-dom/client";
import { PlanPanel } from "./src/app/components/PlanPanel";
createRoot(document.getElementById("root")).render(<div style={{ width: 420 }}><PlanPanel /></div>);
`;
async function bundle(play) {
  const out = await build({
    stdin: { contents: entry, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "tsx", sourcefile: "entry.tsx" },
    bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"', __PLAY__: play ? "true" : "false" },
  });
  return `<!doctype html><meta charset="utf-8"><body><div id="root"></div><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")}</script>`;
}
const htmlPlay = await bundle(true), htmlWeb = await bundle(false);
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];

const ent = (over) => ({
  success: true, plan: "FREE", unlimited: false, startsAt: null, endsAt: null, autoRenew: false, source: null,
  today: { limitSeconds: 0, usedSeconds: 0, remainingSeconds: 1800 }, resetsAt: new Date(Date.now() + 36e5).toISOString(),
  resetTimezone: "Asia/Kolkata", heartbeatSeconds: 60, serverTime: new Date().toISOString(), ...over,
});

async function open({ channel = "direct", me, playPackPrice = null }) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateTimezone("Asia/Kolkata");
  await page.evaluateOnNewDocument((channel, playPackPrice) => {
    localStorage.clear();
    localStorage.setItem("gp_account", JSON.stringify({ token: "tok", user: { id: "u1", email: "a@x.invalid", displayName: "A" } }));
    const bridge = {
      getDistributionChannel: () => channel, getAppVersionName: () => "2.2.0", getAppVersionCode: () => 77,
      adsAvailable: () => true, adNetwork: () => "unity", openUrl: () => {},
    };
    if (channel === "playstore") {
      bridge.startPlayPurchase = () => {};
      if (playPackPrice) bridge.queryPlayPrices = () => setTimeout(() => window.onPlayPrices(JSON.stringify({ gpos_pack: playPackPrice, gpos_lifetime: "₹19.00" })), 30);
    }
    window.AndroidBridge = bridge;
  }, channel, playPackPrice);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === "http://plans.test") return r.respond({ status: 200, contentType: "text/html", body: channel === "playstore" ? htmlPlay : htmlWeb });
    const json = (body) => r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body) });
    // the signed-in calls carry an Authorization header, so the browser asks permission first
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    if (u.pathname === "/api/billing/me") return json(me);
    if (u.pathname === "/api/billing/plans") {
      const play = channel === "playstore";
      const row = (code, name, minor, id) => ({ code, displayName: name, currency: "INR", priceMinor: minor, unlimited: true, dailySeconds: null,
        durationHours: null, durationMonths: null, purchasable: true, priceFromStore: play, playProductId: play ? id : undefined });
      return json({ success: true, channel, currency: "INR", purchasable: true,
        plans: [row("LIFETIME", "Lifetime", 1900, "gpos_lifetime"), ...(u.searchParams.get("pack") === "1" ? [row("PACK_LIFETIME", "The Pack", 2900, "gpos_pack")] : [])] });
    }
    if (u.pathname === "/api/app-config") return json({ success: true, ads: { available: true, message: "" } });
    return r.respond({ status: 404, contentType: "application/json", body: "{}" });
  });
  await page.goto("http://plans.test/");
  await page.waitForSelector(".calm-incard-section", { timeout: 8000 });
  await new Promise((r) => setTimeout(r, 700));
  return page;
}
const text = (page) => page.evaluate(() => document.querySelector("#root").innerText);
const cards = (page) => page.$$eval("[data-plan]", (els) => els.map((e) => e.getAttribute("data-plan")));

try {
  { // a free player is offered both, the Pack highlighted
    const p = await open({ me: ent({}) });
    assert.deepEqual(await cards(p), ["LIFETIME", "PACK_LIFETIME"], "Lifetime and the Pack");
    assert.ok(await p.$('[data-plan="PACK_LIFETIME"][data-featured="true"]'), "the Pack is highlighted");
    const t = await text(p);
    assert.match(t, /₹\s?29\b/, "the Pack costs ₹29 on the website build");
    assert.match(t, /Every app/, "and says it covers every app");
    await p.close();
  }
  { // Lifetime (App only) owner: only the Pack is on offer
    const p = await open({ me: ent({ plan: "LIFETIME", unlimited: true, source: "RAZORPAY", pack: false, apps: { gamepados: true, camos: false }, today: { limitSeconds: null, usedSeconds: 0, remainingSeconds: null } }) });
    assert.deepEqual(await cards(p), ["PACK_LIFETIME"], "a Lifetime owner is offered only the Pack");
    assert.match(await text(p), /Every app, once/, "under its own heading");
    await p.close();
  }
  { // Pack owner: nothing to buy, and the plan has its own name
    const p = await open({ me: ent({ plan: "LIFETIME", unlimited: true, source: "PLAY", pack: true, apps: { gamepados: true, camos: true }, today: { limitSeconds: null, usedSeconds: 0, remainingSeconds: null } }) });
    assert.deepEqual(await cards(p), [], "a Pack owner is offered nothing");
    assert.match(await text(p), /The Pack/, "the plan is named The Pack");
    await p.close();
  }
  { // Play build, Lifetime owner: the Pack card shows Google Play's price for gpos_pack
    const p = await open({ channel: "playstore", playPackPrice: "₹29.00", me: ent({ plan: "LIFETIME", unlimited: true, source: "PLAY", pack: false, today: { limitSeconds: null, usedSeconds: 0, remainingSeconds: null } }) });
    assert.deepEqual(await cards(p), ["PACK_LIFETIME"]);
    assert.match(await text(p), /Buy for ₹29\.00/, "with Google Play's own price");
    await p.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("plan-panel-pack-dom.test.mjs — all assertions passed");
} finally {
  await browser.close();
}
process.exit(0);

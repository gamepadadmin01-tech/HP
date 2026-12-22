// A drop-down opens DOWNWARD only (owner, 2026-12-22): the row that was tapped, and everything above it, stay exactly
// where they are while the content opens under it. Checked frame by frame on the real pages, for the Account card, Sign
// out, Delete account, a Settings card and a notification, on a tall and a short phone. Needs the dev server on 5187 (launch.json).
import puppeteer from "puppeteer";
import assert from "node:assert/strict";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = []; let bad = 0;
const check = (ok, name) => { console.log(ok ? "  ok  " : "  FAIL", name); if (!ok) bad++; };
const SHOTS = process.env.SHOTS;

async function open(height) {
  const p = await browser.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.setViewport({ width: 412, height });
  await p.setRequestInterception(true);
  const notifications = [1, 2, 3, 4].map((i) => ({ id: `n${i}`, pinned: false, text: `Notification number ${i} with a long first line of text\n` + "More about it, long enough to fill several lines. ".repeat(8) }));
  p.on("request", (r) => r.url().includes("/api/app-config") ? r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ success: true, notifications }) }) : r.url().startsWith("http://127.0.0.1:5187/") || r.url().startsWith("data:") ? r.continue() : r.abort());
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem("gp_account", JSON.stringify({ token: "tok", user: { id: "u1", email: "player@example.com", displayName: "Player" } }));
    window.AndroidBridge = { onUiReady() {}, getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: false, linkAlive: false }), getUsbBroadcastAddress: () => "", stopEngine() {} };
    // The button whose first words are `name`, visible and not inside something folded.
    window.row = (name) => name === "Notification" ? [...document.querySelectorAll('[data-testid="notice-toggle"]:not([disabled])')].at(-1) : [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(name) && !b.closest("[inert]") && b.getClientRects().length);
  });
  await p.goto("http://127.0.0.1:5187/"); await p.waitForSelector(".calm-controller-card"); await wait(700);
  return p;
}
const tab = async (p, name) => { await p.evaluate((n) => [...document.querySelectorAll("nav button")].find((b) => n.includes(b.textContent.trim())).click(), name); await wait(900); };

/** Tap `name` and follow, every frame for 1.6 s, where its row is and how tall its card is. */
async function follow(p, name) {
  return p.evaluate(async (name) => {
    const b = window.row(name); const card = b.closest(".calm-fold, .calm-note");
    const y0 = b.getBoundingClientRect().top, h0 = card.offsetHeight; const s = [];
    b.click(); const t0 = performance.now();
    while (performance.now() - t0 < 1600) {
      await new Promise(requestAnimationFrame);
      s.push({ t: performance.now() - t0, y: b.isConnected ? b.getBoundingClientRect().top - y0 : null, h: card.offsetHeight - h0 });
    }
    return s;
  }, name);
}
function judge(where, name, s) {
  const gone = s.filter((x) => x.y === null).length, move = Math.max(...s.map((x) => Math.abs(x.y ?? 0)));
  const low = Math.min(...s.map((x) => x.h)), back = Math.max(0, ...s.map((x, i) => (i ? s[i - 1].h - x.h : 0))), end = s.at(-1).h;
  check(gone === 0, `${where} / ${name}: the tapped row stays on screen (missing in ${gone} of ${s.length} frames)`);
  check(move <= 1, `${where} / ${name}: it does not move (most ${move.toFixed(0)} px)`);
  check(low >= 0 && back <= 1 && end > 20, `${where} / ${name}: only grows downward (lowest ${low} px, biggest step back ${back} px, opens ${end} px)`);
}
try {
  for (const height of [915, 640]) {
    const w = `${height} px tall`; const p = await open(height);
    await tab(p, ["Account", "Plans"]);
    await p.waitForSelector('[data-testid="settings-session"]');
    // The card low on the screen: where the page used to scroll itself up after opening.
    await p.evaluate(() => { const b = document.querySelector('[data-testid="settings-session"]'); b.scrollIntoView({ block: "end" }); }); await wait(300);
    judge(w, "Account card", await follow(p, "Account"));
    for (const name of ["Sign out", "Delete account"]) {
      await p.evaluate((n) => window.row(n).scrollIntoView({ block: "center" }), name); await wait(300);
      judge(w, name, await follow(p, name));
      await p.evaluate((n) => window.row(n)?.scrollIntoView({ block: "center" }), name); await wait(200);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${height}-${name.replace(" ", "-")}.png` });
      const cancel = name === "Sign out" ? "Cancel" : "Keep my account";
      await p.evaluate((c) => window.row(c).click(), cancel); await wait(900);
      check(await p.evaluate((c, n) => !window.row(c) && !!window.row(n), cancel, name), `${w} / ${name}: "${cancel}" folds it back`);
    }
    await tab(p, ["Settings"]);
    await p.evaluate(() => document.querySelector('[data-testid="settings-motion"]').scrollIntoView({ block: "end" })); await wait(300);
    judge(w, "Settings: Motion", await follow(p, "Motion"));
    await p.evaluate(() => document.querySelector('[aria-label^="Notifications"]').click()); await wait(900);
    judge(w, "Notification", await follow(p, "Notification"));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${height}-notification.png` });
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
console.log(bad ? `${bad} CHECK(S) FAILED` : "ALL CHECKS PASSED"); process.exitCode = bad ? 1 : 0;

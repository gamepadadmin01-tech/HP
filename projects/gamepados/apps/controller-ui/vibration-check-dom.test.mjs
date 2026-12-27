// Run: node vibration-check-dom.test.mjs
// "Vibration not working on my device" (support ticket, 2026-12-08). The phone decides whether an app may vibrate and
// says nothing when it refuses, so the app now:
//   * shows, in Settings → Feel, WHY the phone is blocking vibration (strongest cause first) with a button to the
//     phone's page that fixes it — and nothing at all when vibration is fine, or when both vibration switches are off;
//   * notices when the player fixes it (coming back to the app) and the note goes away;
//   * adds the phone details (model, Android, app, what blocks vibration) under every "Submit feedback" message,
//     inside the server's 5000-character limit.
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";
import { pathToFileURL } from "node:url";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log("ok -", name); };

// ── The rule and the ticket text (no browser) ───────────────────────────────
const logic = await build({
  stdin: { contents: `export * from "./src/app/store/vibrationCheck"; export { withPhoneDetails } from "./src/app/feedback";`, resolveDir: root, loader: "ts", sourcefile: "entry.ts" },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const dir = mkdtempSync(join(tmpdir(), "vibe-check-"));
writeFileSync(join(dir, "logic.mjs"), logic.outputFiles[0].text);
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
let phone = {};
globalThis.window = { AndroidBridge: {
  getVibrationStatusJson: () => JSON.stringify(phone),
  getDeviceInfoJson: () => JSON.stringify({ model: "23129RN51X", manufacturer: "Xiaomi", os: "Android 14", appVersion: "2.1.2", appCode: 75 }),
} };
const L = await import(pathToFileURL(join(dir, "logic.mjs")).href);

await t("the strongest cause is told first; a fine phone (or an older app) gets no note", () => {
  const P = (s) => L.vibrationProblem(s)?.key ?? null;
  assert.equal(P(null), null, "older app: cannot tell, so say nothing");
  assert.equal(P({ hasVibrator: true, batterySaver: false, ringer: "normal", dnd: false, vibrationSwitch: true, mediaVibration: 2 }), null);
  assert.equal(P({ hasVibrator: false, batterySaver: true, ringer: "silent" }), "noMotor");
  assert.equal(P({ hasVibrator: true, batterySaver: true, ringer: "silent", dnd: true, vibrationSwitch: false }), "batterySaver");
  assert.equal(P({ hasVibrator: true, vibrationSwitch: false, ringer: "silent" }), "vibrationOff");
  assert.equal(P({ hasVibrator: true, mediaVibration: 0 }), "vibrationOff", "media vibration at zero");
  assert.equal(P({ hasVibrator: true, ringer: "silent", dnd: true }), "silent");
  assert.equal(P({ hasVibrator: true, ringer: "vibrate", dnd: true }), "dnd");
  assert.equal(P({ hasVibrator: true, touchFeedback: false }), null, "touch feedback alone does not mute our buzzes");
  assert.equal(L.vibrationProblem({ hasVibrator: true, batterySaver: true }).open, "battery");
  assert.equal(L.vibrationProblem({ hasVibrator: true, ringer: "silent" }).open, "sound");
  assert.equal(L.vibrationProblem({ hasVibrator: false }).open, undefined, "no motor: no button, nothing to fix");
});

await t("every feedback message carries the phone details, and stays under 5000 characters", () => {
  phone = { hasVibrator: true, batterySaver: true, ringer: "silent", dnd: false, vibrationSwitch: true, touchFeedback: true };
  mem.set("gp_language", "hi-IN");
  const m = L.withPhoneDetails("Vibration not working on my device");
  assert.match(m, /^Vibration not working on my device\n\n— Phone details —\n/);
  assert.match(m, /Device: Xiaomi 23129RN51X\nOS: Android 14\nApp: 2\.1\.2 \(code 75\)\nLanguage: hi-IN\n/);
  assert.match(m, /Vibration: motor yes · battery saver ON · ringer silent · DND off · phone vibration on · touch feedback on\n/);
  assert.match(m, /Install: [0-9a-f]{16}$/);
  const long = L.withPhoneDetails("x".repeat(6000));
  assert.ok(long.length <= 5000, `kept to ${long.length}`);
  assert.match(long, /— Phone details —/, "the details survive even a very long message");
  phone = null;
  window.AndroidBridge.getVibrationStatusJson = undefined;
  assert.match(L.withPhoneDetails("hello there"), /Vibration: unknown \(older app\)/);
});

// ── The note in Settings → Feel (headless Chrome, the real component and stylesheet) ──
const entry = `
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./src/styles/calm-shell.css";
import "./src/styles/redesign.css";
import "./src/app/i18n";   // GamepadOS's own words, as src/main.tsx loads them
import { VibrationCheck } from "./src/app/components/CalmSettings";
function Page() {
  const [on, setOn] = useState(true);
  window.__setActive = setOn;
  return <div className="gp-shell" style={{ width: 380 }}><VibrationCheck active={on} /><p data-testid="below">Below</p></div>;
}
createRoot(document.getElementById("root")).render(<Page />);
`;
const out = await build({
  stdin: { contents: entry, resolveDir: root, loader: "tsx", sourcefile: "entry.tsx" },
  bundle: true, write: false, format: "iife", jsx: "automatic", platform: "browser", logLevel: "silent", outdir: dir,
  loader: { ".css": "css", ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "empty", ".png": "empty" },
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const js = out.outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = out.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><body><div id="root"></div><script>${js.replace(/<\/script>/g, "<\\/script>")}</script>`;

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
async function open(status, lang) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((status, lang) => {
    localStorage.clear(); if (lang) localStorage.setItem("gp_language", lang);
    window.__status = status; window.__opened = [];
    window.AndroidBridge = { getVibrationStatusJson: () => JSON.stringify(window.__status), openPhoneSettings: (k) => window.__opened.push(k) };
  }, status, lang);
  await page.setRequestInterception(true);
  page.on("request", (r) => r.url().startsWith("http://v.test/") ? r.respond({ status: 200, contentType: "text/html", body: html }) : r.abort("failed"));
  await page.goto("http://v.test/");
  await page.waitForSelector('[data-testid="below"]');
  await new Promise((r) => setTimeout(r, 400));
  return page;
}
const note = (p) => p.evaluate(() => { const e = document.querySelector('[data-testid="vibration-check"]'); return e ? { key: e.dataset.problem, text: e.textContent } : null; });

try {
  await t("vibration fine: no note at all", async () => {
    const p = await open({ hasVibrator: true, batterySaver: false, ringer: "normal", dnd: false });
    assert.equal(await note(p), null);
    await p.close();
  });

  await t("battery saver on: the reason in plain words and a button that opens the phone's battery settings", async () => {
    const p = await open({ hasVibrator: true, batterySaver: true, ringer: "normal" });
    const n = await note(p);
    assert.equal(n.key, "batterySaver");
    assert.match(n.text, /Battery saver is on\. Android stops app vibration while it is on\.Open battery settings/);
    await p.click('[data-testid="vibration-check-open"]');
    assert.deepEqual(await p.evaluate(() => window.__opened), ["battery"]);
    // The player turns battery saver off in the phone's settings and comes back: the note goes away.
    await p.evaluate(() => { window.__status = { hasVibrator: true, batterySaver: false, ringer: "normal" }; window.dispatchEvent(new Event("focus")); });
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await note(p), null, "fixed: no note");
    await p.close();
  });

  await t("silent mode: says 'some phones' (honest), opens the sound settings; both vibration switches off: no note", async () => {
    const p = await open({ hasVibrator: true, batterySaver: false, ringer: "silent" });
    assert.match((await note(p)).text, /Your phone is on silent\. Some phones stop app vibration then\./);
    await p.click('[data-testid="vibration-check-open"]');
    assert.deepEqual(await p.evaluate(() => window.__opened), ["sound"]);
    await p.evaluate(() => window.__setActive(false));
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await note(p), null, "App vibration and Game rumble both off: nothing to warn about");
    await p.close();
  });

  await t("no motor: says so, with no button; the note speaks the player's language", async () => {
    const p = await open({ hasVibrator: false });
    const n = await note(p);
    assert.equal(n.key, "noMotor");
    assert.equal(await p.$('[data-testid="vibration-check-open"]'), null);
    await p.close();
    const de = await open({ hasVibrator: true, batterySaver: true }, "de-DE");
    assert.match((await note(de)).text, /Energiesparmodus ist an.*Akku-Einstellungen öffnen/s);
    await de.screenshot({ path: join(dir, "vibration-check.png") });
    console.log("   screenshot:", join(dir, "vibration-check.png"));
    await de.close();
  });
} finally {
  await browser.close();
}
console.log(`\n${ok} passed`);

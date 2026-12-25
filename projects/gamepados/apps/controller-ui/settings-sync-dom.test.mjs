// Run: node settings-sync-dom.test.mjs
// 2.1 Settings backup (owner, 2026-11-18: "the settings page is not syncing"), against a pretend server that follows
// the real rule (backend/settingsSync.js: the newest change wins, a phone that changed nothing sends no time):
//   1. a new phone that changed nothing receives the account's settings and does NOT overwrite them;
//   2. a setting changed on the phone is uploaded with its time and wins;
//   3. settings chosen before updating to 2.1 count as a change and are uploaded;
//   4. a phone holding ANOTHER account's settings does not upload them over this account's;
//   5. with Auto backup off nothing is uploaded, but the account's settings still come down;
//   6. Game rumble is saved (it used to reset to ON at every launch);
//   7. the anti-dead zone (2.2) goes with the rest, and updating from 2.1.3 alone is not a change (2026-12-25);
//   8. with Auto backup off the player's own newer change stays, and goes up once Auto backup is on (2026-12-25).
import assert from "node:assert/strict";
import { build } from "esbuild";
import puppeteer from "puppeteer";

const entry = `
import * as s from "./src/app/store/settingsSync";
import * as prefs from "./src/app/store/prefs";
import { currentLang } from "./src/app/i18n";
import { stickFeel, setAntiDeadzone } from "./src/app/stickFeel";
window.__t = { ...s, prefs, currentLang, stickFeel, setAntiDeadzone };
`;
const out = await build({
  stdin: { contents: entry, resolveDir: new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), loader: "ts", sourcefile: "entry.ts" },
  bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent",
  define: { "process.env.NODE_ENV": '"production"', __PLAY__: "false" },
});
const html = `<!doctype html><meta charset="utf-8"><body><script>${out.outputFiles[0].text.replace(/<\/script>/g, "<\/script>")}</script>`;

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const errors = [];

/** One phone. `server` is the account row ({ settings, updatedAt } or null); `local` are stored keys before start. */
async function phone({ server, local = {}, email = "a@example.com" }) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const state = { row: server, requests: [] };
  await page.exposeFunction("__serverSync", (bodyJson) => {
    const body = JSON.parse(bodyJson);
    state.requests.push(body);
    const when = body.updatedAt ? new Date(body.updatedAt) : null;
    if (when && (!state.row || when > new Date(state.row.updatedAt))) state.row = { settings: body.settings, updatedAt: when.toISOString() };
    return JSON.stringify({ success: true, settings: state.row ? state.row.settings : null, updatedAt: state.row ? state.row.updatedAt : null });
  });
  await page.evaluateOnNewDocument((local, email) => {
    localStorage.clear();
    localStorage.setItem("gp_account", JSON.stringify({ token: "t".repeat(64), user: { id: "u", email, displayName: "P" } }));
    for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
    const realFetch = window.fetch;
    window.fetch = async (url, init) => {
      if (String(url).includes("/api/account/settings/sync")) {
        const text = await window.__serverSync(init.body);
        return new Response(text, { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return realFetch(url, init);
    };
  }, local, email);
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith("http://set.test/") ? r.respond({ status: 200, contentType: "text/html", body: html }) : r.abort()));
  await page.goto("http://set.test/");
  return { page, state };
}
const T_OLD = "2026-11-18T09:00:00.000Z";

try {
  // 1. New phone, nothing changed: receives the account's settings, uploads no time.
  {
    const { page, state } = await phone({ server: { settings: { gyro_maxAngle: 55, gp_language: "ja-JP", gp_rumble_on: false, gp_right_gain: 1.5, gyro_mode: "3d" }, updatedAt: T_OLD } });
    assert.equal(await page.evaluate(() => window.__t.syncSettings()), true);
    assert.equal(state.requests[0].updatedAt, null, "a phone that changed nothing sends no time");
    const got = await page.evaluate(() => ({ g: window.__t.prefs.loadGyroPrefs(), r: window.__t.prefs.loadRumbleOn(), lang: window.__t.currentLang(), gain: window.__t.stickFeel.rightGain }));
    assert.equal(got.g.maxAngle, 55); assert.equal(got.g.mode, "3d"); assert.equal(got.r, false);
    assert.equal(got.lang, "ja-JP"); assert.equal(got.gain, 1.5);
    assert.equal(state.row.updatedAt, T_OLD, "the account's settings were not overwritten");
    // 2. Now change a setting on this phone: it is uploaded with a time and wins.
    await page.evaluate(() => { const g = window.__t.prefs.loadGyroPrefs(); window.__t.prefs.saveGyroPrefs({ ...g, maxAngle: 70 }); window.__t.noteSettingsChanged(); });
    await page.evaluate(() => window.__t.syncSettings());
    assert.ok(state.requests[1].updatedAt, "a changed setting carries its time");
    assert.equal(state.row.settings.gyro_maxAngle, 70, "the newer change won on the account");
    await page.close();
  }
  // 3. Settings chosen before updating to 2.1 are a real change: uploaded.
  {
    const { page, state } = await phone({ server: null, local: { gyro_maxAngle: "40", gp_right_gain: "0.75" } });
    await page.evaluate(() => window.__t.syncSettings());
    assert.ok(state.requests[0].updatedAt, "earlier choices are sent with a time");
    assert.equal(state.row.settings.gyro_maxAngle, 40);
    assert.equal(state.row.settings.gp_right_gain, 0.75);
    await page.close();
  }
  // 3b. Untouched defaults on a fresh install are never uploaded as a "change".
  {
    const { page, state } = await phone({ server: null });
    await page.evaluate(() => { const g = window.__t.prefs.loadGyroPrefs(); window.__t.prefs.saveGyroPrefs(g); window.__t.noteSettingsChanged(); });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.requests[0].updatedAt, null, "writing the defaults at start-up is not a change");
    assert.equal(state.row, null);
    await page.close();
  }
  // 4. This phone holds account B's settings; A signs in: nothing of B's is uploaded, A's come down.
  {
    const { page, state } = await phone({ email: "a@example.com", server: { settings: { gyro_maxAngle: 20 }, updatedAt: T_OLD },
      local: { gyro_maxAngle: "80", gp_settings_owner: "b@example.com", gp_settings_updated_at: "2026-11-18T11:00:00.000Z", gp_settings_seen: "x" } });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.requests[0].updatedAt, null, "another account's settings are not uploaded");
    assert.equal(state.row.settings.gyro_maxAngle, 20);
    assert.equal(await page.evaluate(() => window.__t.prefs.loadGyroPrefs().maxAngle), 20, "A's own settings came down");
    await page.close();
  }
  // 5. Auto backup off: nothing uploaded, the account's settings still come down.
  {
    const { page, state } = await phone({ server: { settings: { gyro_deadzone: 7 }, updatedAt: T_OLD }, local: { gp_auto_sync: "0", gyro_maxAngle: "45" } });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.requests[0].updatedAt, null, "no upload with Auto backup off");
    assert.equal(await page.evaluate(() => window.__t.prefs.loadGyroPrefs().deadzone), 7);
    await page.close();
  }
  // 6. Game rumble is saved.
  {
    const { page } = await phone({ server: null });
    await page.evaluate(() => window.__t.prefs.saveRumbleOn(false));
    assert.equal(await page.evaluate(() => localStorage.getItem("gp_rumble_on")), "0");
    assert.equal(await page.evaluate(() => window.__t.prefs.loadRumbleOn()), false);
    await page.close();
  }
  // 7. The anti-dead zone: comes down with the account's settings, goes up when set, and goes up when set back to 0.
  {
    const { page, state } = await phone({ server: { settings: { gyro_maxAngle: 55, gp_anti_dz: 0.22 }, updatedAt: T_OLD } });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(await page.evaluate(() => window.__t.stickFeel.antiDz), 0.22, "a new phone gets the anti-dead zone");
    await page.evaluate(() => { window.__t.setAntiDeadzone(0); window.__t.noteSettingsChanged(); });
    await page.evaluate(() => window.__t.syncSettings());
    assert.ok(state.requests[1].updatedAt, "turning it off is a change");
    assert.equal(state.row.settings.gp_anti_dz, 0);
    await page.evaluate(() => { window.__t.setAntiDeadzone(0.3); window.__t.noteSettingsChanged(); });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.row.settings.gp_anti_dz, 0.3, "and so is setting it");
    await page.close();
  }
  // 7b. A phone that synced under 2.1.3 updates to 2.2: nothing was changed, so the account's newer settings win and
  //     this phone sends no time. 7c. A backup made by 2.1.3 has no anti-dead zone in it: the phone keeps its own.
  {
    const first = await phone({ server: null, local: { gyro_maxAngle: "40" } });
    await first.page.evaluate(() => window.__t.syncSettings());
    const seen = await first.page.evaluate(() => localStorage.getItem("gp_settings_seen"));
    assert.ok(seen && !/anti/i.test(seen), "without an anti-dead zone the saved mark is the one 2.1.3 wrote");
    await first.page.close();
    const { page, state } = await phone({ server: { settings: { gyro_maxAngle: 65 }, updatedAt: "2026-12-01T09:00:00.000Z" },
      local: { gyro_maxAngle: "40", gp_settings_seen: seen, gp_settings_owner: "a@example.com", gp_settings_updated_at: T_OLD } });
    await page.evaluate(() => { window.__t.noteSettingsChanged(); return window.__t.syncSettings(); });
    assert.equal(state.row.settings.gyro_maxAngle, 65, "the update alone did not overwrite the account's newer settings");
    assert.equal(await page.evaluate(() => window.__t.prefs.loadGyroPrefs().maxAngle), 65);
    await page.close();
    const own = await phone({ server: { settings: { gyro_maxAngle: 65 }, updatedAt: "2026-12-01T09:00:00.000Z" }, local: { gp_anti_dz: "0.18", gp_auto_sync: "0" } });
    await own.page.evaluate(() => window.__t.syncSettings());
    assert.equal(await own.page.evaluate(() => window.__t.stickFeel.antiDz), 0.18, "a backup from 2.1.3 leaves this phone's anti-dead zone alone");
    await own.page.close();
  }
  // 7d. Two phones on one account. This one synced under 2.1.3 at the same moment, so the times are equal; the other
  //     one set an anti-dead zone. This phone gets it, and its next change does not wipe it for both.
  {
    const { page, state } = await phone({ server: { settings: { gyro_maxAngle: 40, gp_anti_dz: 0.15 }, updatedAt: T_OLD },
      local: { gyro_maxAngle: "40", gp_settings_owner: "a@example.com", gp_settings_updated_at: T_OLD } });
    await page.evaluate(() => localStorage.setItem("gp_settings_seen", "2.1.3"));
    assert.ok(!("gp_anti_dz" in await page.evaluate(() => window.__t.currentSettings())), "never set here: not sent");
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(await page.evaluate(() => window.__t.stickFeel.antiDz), 0.15, "the updated phone gets the anti-dead zone");
    await page.evaluate(() => { const g = window.__t.prefs.loadGyroPrefs(); window.__t.prefs.saveGyroPrefs({ ...g, maxAngle: 60 }); window.__t.noteSettingsChanged(); });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.row.settings.gyro_maxAngle, 60);
    assert.equal(state.row.settings.gp_anti_dz, 0.15, "and does not wipe it with its next change");
    await page.close();
  }
  // 8. Auto backup off, phone already synced with this account: the player's own change survives the next starts.
  {
    const change = (v) => page.evaluate((v) => { const g = window.__t.prefs.loadGyroPrefs(); window.__t.prefs.saveGyroPrefs({ ...g, maxAngle: v }); window.__t.noteSettingsChanged(); }, v);
    const angle = () => page.evaluate(() => window.__t.prefs.loadGyroPrefs().maxAngle);
    const { page, state } = await phone({ server: { settings: { gyro_maxAngle: 30 }, updatedAt: T_OLD }, local: { gp_auto_sync: "0" } });
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(await angle(), 30, "signing in brings the account's settings");
    await change(75);
    for (let i = 0; i < 2; i++) await page.evaluate(() => window.__t.syncSettings());
    assert.equal(await angle(), 75, "the player's own change was not undone");
    assert.equal(state.row.settings.gyro_maxAngle, 30, "and was not uploaded");
    // another phone changes the account's settings later: those are newer and come down
    state.row = { settings: { gyro_maxAngle: 50 }, updatedAt: new Date(Date.now() + 60_000).toISOString() };
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(await angle(), 50);
    // a change made while it was off goes up once it is on
    state.row = { settings: { gyro_maxAngle: 50 }, updatedAt: T_OLD };
    await page.evaluate(() => localStorage.setItem("gp_settings_updated_at", "2026-11-18T09:00:00.000Z"));
    await change(65);
    await page.evaluate(() => window.__t.syncSettings());
    await page.evaluate(() => localStorage.setItem("gp_auto_sync", "1"));
    await page.evaluate(() => window.__t.syncSettings());
    assert.equal(state.row.settings.gyro_maxAngle, 65, "it goes up after Auto backup was switched on");
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("settings sync: OK (anti-dead zone included, new phone receives, changes upload, old choices upload, defaults never overwrite, other account protected, auto backup off respected, rumble saved)");
} finally {
  await browser.close();
}

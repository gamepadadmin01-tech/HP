// Run: node rewardedAd-compensation.test.mjs
// The app side of "no ad for you right now -> 20 free minutes" (owner, 2026-11-01): the REAL
// src/app/store/rewardedAd.ts, with the server, the phone and the account stubbed out. Checks who gets
// the time (a guest on the phone, a signed-in player from the server's bank), what is said when the
// daily limit is used up, and that a player's own connection problem earns nothing.
import assert from "node:assert/strict";
import { build } from "esbuild";

const stubs = {
  "./account": `export const getSession = () => globalThis.__session;`,
  "./billing": `
    export const getBillingState = () => ({ entitlement: null });
    export const refresh = async () => { globalThis.__calls.refresh++; };
    export const knownBank = () => globalThis.__bank ?? 0;
    export const addOfflineAdSeconds = (n, before) => { globalThis.__phoneHeld += n; globalThis.__bankBefore = before; };
    export const offlineAdSeconds = () => globalThis.__phoneHeld;
    export const dropOfflineAd = () => { globalThis.__phoneHeld = 0; globalThis.__calls.dropped++; };`,
  "../api/billing": `
    export const claimUnityAd = async (t, id) => {
      globalThis.__calls.claims.push(id);
      await new Promise((r) => setTimeout(r, 50));
      if (globalThis.__claimFails-- > 0) throw new Error("no answer");
      return { credited: globalThis.__claimCredits };
    };
    export const reportAdOutcome = async (body, token) => {
      globalThis.__calls.reports.push({ ...body, token });
      if (globalThis.__serverDown) throw new Error("offline");
      return globalThis.__answer(body);
    };`,
  "./guestTrial": `export const guestTrial = () => { globalThis.__calls.guestTrial++; return { bankSeconds: 0, remainingSeconds: 0 }; };`,
  "../platform/native": `
    export const adsSupported = () => true;
    export const showRewardedAd = () => true;
    export const getAppInfo = () => ({ channel: "direct", build: 68, version: "1.4.14" });
    export const nativeCreditGuestFreeTime = (s, below) => { globalThis.__calls.credits.push([s, below]); return { credited: globalThis.__phoneTakes }; };`,
  "./appConfig": `
    export const getAppConfig = () => ({ guest: { adCapSeconds: 1800, adRewardSeconds: 1800 } });
    export const minutesText = (s) => Math.round(s / 60) + " minutes";
    export const ruleWords = () => ({ reward: "30 minutes", rewardShort: "30 min", cap: "30 minutes", welcome: "30 minutes" });`,
  "../feedback": `export const getInstallId = () => "0123456789abcdef";`,
  "./storage": `
    export const KEYS = { adCooldown: "gp_ad_cooldown" };
    export const readJson = (k, d) => (k in globalThis.__store ? globalThis.__store[k] : d);
    export const writeJson = (k, v) => { globalThis.__store[k] = v; return true; };`,
};

const out = await build({
  entryPoints: ["src/app/store/rewardedAd.ts"], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{
    name: "stubs",
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: "stub" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], loader: "js" }));
    },
  }],
});

globalThis.window = globalThis;
globalThis.__store = {};
globalThis.__calls = { refresh: 0, guestTrial: 0, credits: [], reports: [], dropped: 0, claims: [] };
globalThis.__phoneHeld = 0;
const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));

const reset = () => { globalThis.__calls = { refresh: 0, guestTrial: 0, credits: [], reports: [], dropped: 0, claims: [] }; globalThis.__serverDown = false; globalThis.__phoneTakes = true; globalThis.__phoneHeld = 0; globalThis.__claimCredits = true; globalThis.__claimFails = 0; };
const result = (extra) => JSON.stringify({ status: "failed", network: "unity", message: "No ad is available right now.", ...extra });
async function tap(json) {
  let creditedCalls = 0;
  const off = mod.onAdCredited(() => { creditedCalls++; });
  globalThis.onRewardedAdResult(json);
  for (let i = 0; i < 200; i++) {
    const s = mod.getAdState();
    if (s.phase === "done" || s.phase === "error") { off(); return { ...s, creditedCalls }; }
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("the button never settled");
}

// ── A guest: no fill -> the server says yes -> the phone adds 20 minutes ────────────────
reset(); globalThis.__session = null;
globalThis.__answer = () => ({ success: true, compensated: true, seconds: 1200 });
let s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(s.phase, "done", "the player is compensated, not shown an error");
assert.match(s.message, /20 minutes of free time/, "and told how much");
assert.deepEqual(globalThis.__calls.credits, [[1200, 1800]], "the phone adds 20 minutes, under the usual 30-minute rule");
assert.equal(s.creditedCalls, 1, "the out-of-time screen is told, so play restarts");
assert.deepEqual(
  [globalThis.__calls.reports[0].result, globalThis.__calls.reports[0].network, globalThis.__calls.reports[0].code, globalThis.__calls.reports[0].token],
  ["nofill", "unity", "NO_FILL", undefined], "the outcome is reported, with no token for a guest");
assert.equal(globalThis.__calls.reports[0].installId, "0123456789abcdef");

// ── An ad-network error is compensated the same way ────────────────────────────────────
reset(); globalThis.__session = null;
s = await tap(result({ kind: "error", code: "INTERNAL_ERROR" }));
assert.equal(s.phase, "done");
assert.equal(globalThis.__calls.reports[0].result, "error");

// ── A signed-in player: the server banks it, the app only re-reads the bank ─────────────
reset(); globalThis.__session = { token: "tok", user: { id: "u1" } };
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(s.phase, "done");
assert.equal(globalThis.__calls.credits.length, 0, "no phone-side credit for an account");
assert.equal(globalThis.__calls.refresh, 1, "the bank is re-read");
assert.equal(globalThis.__calls.reports[0].token, "tok", "the account's token rides along");

// ── Today's three are used up: say so, give nothing ────────────────────────────────────
reset(); globalThis.__session = null;
globalThis.__answer = () => ({ success: true, compensated: false, reason: "limit" });
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(s.phase, "error");
assert.match(s.message, /already used/, "the player is told why nothing was added");
assert.equal(globalThis.__calls.credits.length, 0);

// ── The phone refuses (already holds 30+ minutes): not announced as a gift ───────────────
reset(); globalThis.__session = null; globalThis.__phoneTakes = false;
globalThis.__answer = () => ({ success: true, compensated: true, seconds: 1200 });
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(s.phase, "error", "no 'free time' message when the phone did not add any");

// ── The player's OWN connection: counted, never compensated ─────────────────────────────
reset(); globalThis.__session = null;
globalThis.__answer = () => ({ success: true, compensated: false });
s = await tap(result({ kind: "network", code: "TIMEOUT" }));
assert.equal(s.phase, "error");
assert.equal(s.message, "No ad is available right now.", "their own message is shown");
assert.equal(globalThis.__calls.credits.length, 0);
assert.equal(globalThis.__calls.reports[0].result, "network", "still reported, for the portal's counts");

// ── The server cannot be reached: the ordinary error, nothing breaks ────────────────────
reset(); globalThis.__session = null; globalThis.__serverDown = true;
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(s.phase, "error");
assert.equal(s.message, "No ad is available right now.");
assert.equal(globalThis.__calls.credits.length, 0);

// ── A normal watched ad is counted as one ──────────────────────────────────────────────
reset(); globalThis.__session = null; globalThis.__answer = () => ({ success: true, compensated: false });
s = await tap(JSON.stringify({ status: "rewarded", guest: true, network: "admob" }));
assert.equal(s.phase, "done");
assert.equal(globalThis.__calls.reports[0].result, "rewarded");
assert.equal(globalThis.__calls.reports[0].network, "admob");

// ── An older app (no network field) reports nothing and behaves as before ──────────────
reset(); globalThis.__session = null;
s = await tap(JSON.stringify({ status: "failed", message: "No ad is available right now." }));
assert.equal(s.phase, "error");
assert.equal(globalThis.__calls.reports.length, 0);

// ── Lightning fast (2026-12-16): a signed-in player's 30 minutes show the instant the ad ends ──
reset(); globalThis.__session = { token: "t", user: { email: "a@b.c" } }; globalThis.__answer = () => ({ success: true, compensated: false });
let t0 = Date.now();
s = await tap(JSON.stringify({ status: "rewarded", network: "unity", claim: "c1" }));
assert.equal(s.phase, "done", "done at once");
assert.match(s.message, /\+30 minutes added/);
assert.ok(Date.now() - t0 < 40, "no wait for the server's claim (it takes 50 ms here)");
assert.equal(globalThis.__phoneHeld, 1800, "the phone holds the 30 minutes until the server banks them");
assert.equal(s.creditedCalls, 1, "play restarts at once");
await new Promise((r) => setTimeout(r, 120));
assert.equal(globalThis.__calls.dropped, 0, "the server credited it: nothing taken back (the next fresh read swaps the copies)");

// ── ...and if the server says the player was already at the cap, the phone's copy is taken back ──
reset(); globalThis.__session = { token: "t", user: { email: "a@b.c" } }; globalThis.__claimCredits = false;
s = await tap(JSON.stringify({ status: "rewarded", network: "unity", claim: "c2" }));
assert.equal(s.phase, "done");
await new Promise((r) => setTimeout(r, 120));
assert.equal(globalThis.__calls.dropped, 1, "not credited by the server -> phone copy dropped");
assert.equal(globalThis.__phoneHeld, 0);

// ── Our server did not answer the claim: the same claim is sent again (2026-12-24; before, those 30 minutes were lost
//    when the phone's copy ran out after 3 hours) ──
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, ms > 0 && ms % 15_000 === 0 ? 1 : ms, ...a);      // its waits: 15 s, 30 s, 45 s...
reset(); globalThis.__session = { token: "t", user: { email: "a@b.c" } }; globalThis.__claimFails = 2;
s = await tap(JSON.stringify({ status: "rewarded", network: "unity", claim: "c3" }));
assert.equal(s.phase, "done", "the player sees the 30 minutes at once");
await new Promise((r) => realTimeout(r, 400));
assert.deepEqual(globalThis.__calls.claims, ["c3", "c3", "c3"], "asked until it answered, then no more");
assert.equal(globalThis.__calls.dropped, 0); assert.ok(globalThis.__calls.refresh >= 1, "and the plan is read again");
reset(); globalThis.__session = { token: "t", user: { email: "a@b.c" } }; globalThis.__claimFails = 99;
s = await tap(JSON.stringify({ status: "rewarded", network: "unity", claim: "c4" }));
await new Promise((r) => realTimeout(r, 900));
assert.equal(globalThis.__calls.claims.length, 8, "no answer at all: 8 tries, then the phone's own copy is what is left");
assert.equal(globalThis.__calls.dropped, 0); globalThis.setTimeout = realTimeout;

// ── The wait between ad requests (2026-12-20) ──────────────────────────────────────────
reset(); globalThis.__session = null; globalThis.__store = {};
const realNow = Date.now; let clock = realNow(); Date.now = () => clock;
assert.equal(mod.adCooldownLeft(), 0, "ready at first");
assert.equal(mod.watchAd(), true, "the first tap requests an ad");
assert.ok(Math.abs(mod.adCooldownLeft() - 20_000) < 5, "and starts a 20 s wait at the request");
globalThis.__answer = () => ({ success: true, compensated: false });
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
assert.equal(mod.watchAd(), false, "a tap during the wait does nothing");
clock += 20_001;
assert.equal(mod.adCooldownLeft(), 0, "ready again after 20 s");
assert.equal(mod.watchAd(), true);
assert.ok(Math.abs(mod.adCooldownLeft() - 40_000) < 5, "after a failure the next wait is 40 s");
s = await tap(result({ kind: "nofill", code: "NO_FILL" }));
clock += 40_001; mod.watchAd();
assert.ok(Math.abs(mod.adCooldownLeft() - 60_000) < 5, "then 60 s at most");
s = await tap(JSON.stringify({ status: "rewarded", guest: true, network: "admob" }));
clock += 30_000;                                   // the ad itself took 30 s: the wait is already over
assert.equal(mod.adCooldownLeft(), 0, "after a watched ad the button is ready at once");
mod.watchAd();
assert.ok(Math.abs(mod.adCooldownLeft() - 20_000) < 5, "and a watched ad resets the wait to 20 s");
// ── What the server's bank held before the ad is handed over with it (billing.ts compares with it later) ──
reset(); globalThis.__session = { token: "t", user: { email: "a@b.c" } }; globalThis.__bank = 240; await tap(JSON.stringify({ status: "closed" })); clock += 120_000;
assert.equal(mod.watchAd(), true); globalThis.__bank = 2040;                 // the server heard of the ad before it ended here
s = await tap(JSON.stringify({ status: "rewarded", network: "admob" }));
assert.equal(globalThis.__bankBefore, 240, "the number from the tap, not the one that has the ad already"); globalThis.__bank = 0;

globalThis.__store.gp_ad_cooldown = { next: clock + 10 * 60_000, fails: 2 };
Date.now = realNow;

console.log("rewardedAd-compensation.test.mjs — all assertions passed");
process.exit(0);

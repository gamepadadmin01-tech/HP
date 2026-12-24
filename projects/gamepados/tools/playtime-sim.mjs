// The free players' clock with random players, phone and server together (100 players = about 25 s; start two at a time):
//   node tools/playtime-sim.mjs [playtime.ts to test] [first seed = 1] [how many = 50] [quiet|trace] [server billing dir]
// The phone's real playtime.ts + billing.ts + rewardedAd.ts against the server's real playtime.js + adtime.js (its own
// in-memory test database), with random players: short and long sittings, ads, slow network, lost answers, no internet,
// app killed, app frozen, a second phone, day changes. Checks after each scenario:
//   A nobody is charged for more than was played;   B nobody is locked while the server still has time for them;
//   C a lock always has the ad button (when online);  D the player gets the ad time that was promised.
// Known and left (2026-12-24): D with "never" in its name (Google never confirms the ad to our server), and B + C in seed 5019
// (locked over the daily reset at 04:00 India; opening the controller again clears it). An older phone version needs its own
// files too: ADS=<rewardedAd.ts> BILL=<billing.ts>. An older server: its billing folder as the last argument.
import { createRequire } from "node:module";
import path from "node:path"; import fs from "node:fs"; import os from "node:os"; import { pathToFileURL } from "node:url";
const G = path.resolve(import.meta.dirname, "..").replaceAll("\\", "/"), UI = G + "/apps/controller-ui";      // projects/gamepados
const full = (p, usual) => path.resolve(p || usual).replaceAll("\\", "/");
const [, , phone, firstSeed = "1", count = "50", mode = "", server] = process.argv;
const playtimeFile = full(phone, UI + "/src/app/store/playtime.ts"), SRV = full(server, G + "/website/backend/billing");
const require = createRequire(UI + "/package.json");
const { build } = require("esbuild");
const sreq = createRequire(SRV + "/playtime.js");
process.env.SESSION_TICKET_ED25519_PRIVATE_KEY = "07".repeat(32);
const { openSession, heartbeat, stopSession, reapExpired, ensureBilling, usedSecondsFor, PlaytimeError } = sreq("./playtime");
const { availableFor, remainingWithBank, spendFor, ensureWelcome, canEarnAd, creditAdReward, AD_REWARD_SECONDS } = sreq("./adtime");
const { createTestDb, BILLING_SPEC } = sreq("./testdb");
const { resolveEffective } = sreq("./entitlement");

// ── the phone's bundle ───────────────────────────────────────────────────────────────────────────────────────────
const stubs = {
  account: `export const getSession = () => globalThis.P.session; export const onSessionChange = () => {};`,
  apiBilling: `const c = (n) => (t, a) => globalThis.P.net(n, a, t);
    export const startSession = c("start"), heartbeatSession = c("heartbeat"), stopSession = c("stop");
    export const getMe = (t) => globalThis.P.net("me", {}, t), getPlans = async () => ({ plans: [] }), claimUnityAd = (t, n) => globalThis.P.net("claim", { nonce: n }, t);
    export const reportAdOutcome = async () => ({ compensated: false }), redeemPromo = async () => ({});`,
  apiAccount: `export class ApiError extends Error { constructor(m, code = "error") { super(m); this.code = code; } }; globalThis.ApiError = ApiError;`,
  guestTrial: `export const guestTrial = () => ({ remainingSeconds: 0, limitSeconds: 0, resetsAt: Date.now() });`,
  native: `export const playSellsNothing = () => false, sendPlaytimeTicket = () => {}, adsSupported = () => true, getAppInfo = () => ({ channel: "x", build: 86 }), showRewardedAd = () => true, nativeCreditGuestFreeTime = () => null, canBuyWithPlay = () => false;`,
  appConfig: `export const outOfTimeText = () => "out", minutesText = (s) => s, ruleWords = () => ({ reward: "30 minutes", cap: "1 hour" }), getAppConfig = () => ({ guest: { adCapSeconds: 3600, adRewardSeconds: 1800 } });`,
  feedback: `export const getInstallId = () => "0123456789abcdef";`,
  storage: `export const KEYS = { playtime: "pt", deviceId: "dev", billing: "bill", offlineAd: "off", adCooldown: "cool" };
    export const readJson = (k, d) => (k in globalThis.P.disk ? JSON.parse(globalThis.P.disk[k]) : d), writeJson = (k, v) => { globalThis.P.disk[k] = JSON.stringify(v); return true; }, remove = (k) => { delete globalThis.P.disk[k]; };`,
};
const pick = (p) => p.endsWith("api/billing") ? "apiBilling" : p.endsWith("api/account") ? "apiAccount" : p.endsWith("/account") ? "account"
  : p.endsWith("/guestTrial") ? "guestTrial" : p.endsWith("platform/native") ? "native" : p.endsWith("/appConfig") ? "appConfig" : p.endsWith("/feedback") ? "feedback" : p.endsWith("/storage") ? "storage" : null;
const out = await build({
  stdin: { contents: `export * as clock from ${JSON.stringify(playtimeFile)}; export * as ads from "./src/app/store/rewardedAd.ts"; export * as billing from "./src/app/store/billing.ts";`, resolveDir: UI, loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "error", define: { __PLAY__: "true" },
  plugins: [{ name: "s", setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (a.kind === "entry-point") return;
      const k = pick(a.path); if (k) return { path: k, namespace: "stub" };
      if (a.path === "./billing") return { path: path.resolve(UI, "src/app/store/billing.ts") };
    });
    if (process.env.ADS) b.onLoad({ filter: /store.rewardedAd\.ts$/ }, () => ({ contents: fs.readFileSync(process.env.ADS, "utf8"), loader: "ts" }));
    if (process.env.BILL) b.onLoad({ filter: /store.billing\.ts$/ }, () => ({ contents: fs.readFileSync(process.env.BILL, "utf8"), loader: "ts" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], loader: "js" }));
  } }],
});
const code = out.outputFiles[0].text; let copies = 0;
const bundleFile = path.join(os.tmpdir(), `playtime-sim-${process.pid}.mjs`); fs.writeFileSync(bundleFile, code);
process.on("exit", () => { try { fs.unlinkSync(bundleFile); } catch { /* gone */ } });
const loadApp = () => import(pathToFileURL(bundleFile).href + "?copy=" + ++copies);

// ── one clock for both ───────────────────────────────────────────────────────────────────────────────────────────
const real = { setImmediate, log: console.log }; let now = 0, seqNo = 1, busy = 0; const timers = new Map(); let owner = "world";
Date.now = () => now; const RealDate = Date;
const add = (fn, ms, every, own = owner) => { const id = seqNo++; timers.set(id, { fn, at: now + Math.max(0, ms || 0), every, own }); return id; };
globalThis.setTimeout = (fn, ms) => add(fn, ms, 0); globalThis.setInterval = (fn, ms) => add(fn, ms, ms);
globalThis.clearTimeout = globalThis.clearInterval = (id) => { timers.delete(id); };
const flush = async () => { do { await new Promise((r) => real.setImmediate(r)); } while (busy > 0); };
const worldTimer = (fn, ms) => add(fn, ms, 0, "world");
globalThis.window = globalThis; globalThis.document = undefined; globalThis.addEventListener = globalThis.removeEventListener = () => {};

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

async function scenario(seed) {
  const R = rng(seed * 7919 + 13), chance = (p) => R() < p, between = (a, b) => a + R() * (b - a);
  timers.clear(); now = Date.parse("2026-12-20T00:00:00Z") + Math.floor(R() * 86400) * 1000;
  const kinds = { lost: chance(0.5), offline: chance(0.4), kill: chance(0.3), freeze: chance(0.3), second: chance(0.15), unity: chance(0.3), never: chance(0.1) };
  const db = createTestDb(BILLING_SPEC, { user: [{ id: "u" }] }); db.$queryRaw = async () => [{ now: new RealDate(now) }];
  const log = []; const say = (...a) => { if (mode === "trace") log.push(new RealDate(now).toISOString().slice(8, 19) + " " + a.join(" ")); };
  const tx = (f) => db.$transaction(f);
  let online = true, flaky = false, played = 0, watched = 0, banked = 0, paidBack = 0, sessions = 0, badLinks = 0, frozenSlack = 0, promised = 0, unbanked = 0;
  // the server's side of each request (routes.js, without express)
  const handlers = {
    async me() {
      const t = new RealDate(now), bill = await ensureBilling(db, "u", t), eff = await resolveEffective(db, "u", t); await ensureWelcome(db, "u");
      const used = await usedSecondsFor(db, "u", bill.periodStart), av = await availableFor(db, "u", bill.periodStart), rem = remainingWithBank(used, eff.dailySeconds, eff.unlimited, av);
      return { success: true, plan: "FREE", unlimited: false, today: { limitSeconds: eff.dailySeconds, usedSeconds: used, remainingSeconds: rem }, adTime: { bankSeconds: av - spendFor(used, eff.dailySeconds, av), rewardSeconds: 1800, canEarn: canEarnAd(rem) }, resetsAt: bill.periodEnd.toISOString(), serverTime: t.toISOString() };
    },
    async start(a) { sessions++; return tx((t) => openSession(t, { userId: "u", ...a })); },
    async heartbeat(a) { const o = await tx((t) => heartbeat(t, { userId: "u", ...a })); if (o.quotaExhausted) { const e = new PlaytimeError(402, "QUOTA_EXHAUSTED", "Daily playtime used up"); e.body = o; throw e; } return o; },
    async stop(a) { return tx((t) => stopSession(t, { userId: "u", ...a })); },
    async claim(a) { return credit("unity:" + a.nonce); },
  };
  let queue = Promise.resolve(); const serial = (f) => { const p = queue.then(f, f); queue = p.catch(() => {}); return p; };
  async function credit(id) {
    const m = await handlers.me(); if (!canEarnAd(m.today.remainingSeconds)) return { success: true, credited: false, reason: "cap" };
    const o = await creditAdReward(db, { userId: "u", transactionId: id, adUnit: "x" }); if (o.credited) { banked++; say("   server banked the ad"); } return { success: true, credited: o.credited };
  }
  const work = async (f) => { busy++; try { return await serial(f); } finally { busy--; } };
  globalThis.P = {
    session: { token: "t", user: { id: "u", email: "p@x.invalid" } }, disk: {},
    net(name, a) {
      const mine = owner; const lat = flaky ? between(0.2, 14) : between(0.08, 0.9), back = lat * between(0.2, 0.6), out = lat - back;
      const lostOut = !online || (flaky && chance(0.25)), lostBack = !lostOut && flaky && chance(0.2);
      if (lostOut || lostBack || lat > 10) badLinks++;
      return new Promise((ok, no) => {
        let over = false; const end = (f) => { if (over) return; over = true; owner = mine; f(); };
        add(() => end(() => no(new ApiError("no answer", "network"))), online && !lostOut ? 10_000 : lostOut && online ? 10_000 : 300, 0, mine);
        if (lostOut) return;
        worldTimer(async () => {
          let ans, err; try { ans = await work(() => handlers[name](JSON.parse(JSON.stringify(a)))); } catch (e) { err = e; }
          if (err && !(err instanceof PlaytimeError)) { real.log("SERVER ERROR", name, err); process.exit(2); }
          say("  ", name, a.clientSeconds ?? "", "->", err ? err.code : JSON.stringify({ used: ans.usedSeconds ?? ans.today?.usedSeconds, rem: ans.remainingSeconds ?? ans.today?.remainingSeconds, credited: ans.credited, bank: ans.bankSeconds ?? ans.adTime?.bankSeconds, held: globalThis.P.disk.off }), lostBack ? "(answer lost)" : "");
          if (lostBack) return;
          add(() => end(() => { if (!err) return ok(JSON.parse(JSON.stringify(ans))); const e = new ApiError(err.message, err.code); e.payload = JSON.parse(JSON.stringify({ code: err.code, resetsAt: err.resetsAt, ...err.body })); no(e); }), back * 1000, 0, mine);
        }, out * 1000);
      });
    },
  };
  let appNo = 0, app, open = false;
  const boot = async () => { appNo++; owner = "app" + appNo; app = await loadApp(); await flush(); app.ads.onAdCredited(() => { if (open && app.clock.isBlocked()) { app.clock.clearBlock(); void app.clock.beginPlay(); } }); };
  // run the world for some seconds; frozen = the phone's own timers do not fire
  let blockedFor = 0, okLink = 0, wrongLock = null, noButton = null, playedDay = 0, dayEnd = 0, openLink = false, otherPhone = 0, looksB = 0, looksC = 0;
  const DAY = 86400e3, resetAfter = (t) => { const r = Math.floor(t / DAY) * DAY + 22.5 * 3600e3; return r > t ? r : r + DAY; };
  async function pass(seconds, frozen = false) {
    const end = now + seconds * 1000;
    let probe = now + 1000;
    for (;;) {
      let best = null, id = null; for (const [k, t] of timers) if (t.at <= end && !(frozen && t.own !== "world") && (!best || t.at < best.at)) { best = t; id = k; }
      const next = best ? Math.max(best.at, now) : end;
      while (probe <= next) {                                               // once a second: what the player sees
        const st = app.clock.getPlaytimeState().status; okLink = online && !flaky ? okLink + 1 : 0; if (!online || flaky) openLink = false;
        if (resetAfter(probe) !== dayEnd) { dayEnd = resetAfter(probe); playedDay = 0; }
        if (open && !frozen && (st === "playing" || st === "starting")) { played++; playedDay++; }
        if (open && st === "blocked" && !frozen) blockedFor++; else { blockedFor = 0; looksB = looksC = 0; }
        if (blockedFor > 45 && okLink > 45 && !wrongLock && blockedFor % 15 === 0) {
          const keep = now; now = probe; const m = await work(() => handlers.me()); now = keep;
          // The server still has time for this player, and it is not play it has yet to hear of. (openLink: the link was
          // fine ever since the controller was opened, so it had every chance to hear of all of it.)
          const heard = openLink && !kinds.second && !kinds.never, unheard = Math.max(0, playedDay + otherPhone - m.today.usedSeconds);
          looksB = m.today.remainingSeconds - (heard ? 0 : unheard) > (heard ? 5 : 60) ? looksB + 1 : 0; looksC = m.adTime.canEarn ? 0 : looksC + 1;
          if (looksB > 1) wrongLock = `locked at ${new RealDate(probe).toISOString()} while the server has ${m.today.remainingSeconds} s left (used ${m.today.usedSeconds}, really played today ${playedDay}${openLink ? ", link fine since opening" : ""})`;
          if (looksC > 1 && !noButton) noButton = `locked at ${new RealDate(probe).toISOString()} without the ad button (server has ${m.today.remainingSeconds} s, played today ${playedDay})`;
        }
        probe += 1000;
      }
      if (!best) break;
      now = next; if (best.every) best.at = Math.max(best.at + best.every, now + (now > best.at + best.every ? best.every : 0)); else timers.delete(id);   // a browser drops the ticks it missed
      const was = owner; owner = best.own; const r = best.fn(); owner = was;
      if (busy || !best.every) { owner = best.own; await flush(); owner = was; } void r;
    }
    now = end;
  }
  const sweep = () => { void work(() => reapExpired(db, new RealDate(now))); worldTimer(sweep, 30_000); }; worldTimer(sweep, 30_000);
  const act = async (f) => { owner = "app" + appNo; f(); await flush(); };
  await boot();
  const adTap = async () => {                                               // the ad button, where the app shows it
    if (!online) return false; owner = "app" + appNo; if (!app.ads.canShowAdButton() || (app.ads.adCooldownLeft?.() ?? 0) > 0) return false;
    let went; await act(() => { went = app.ads.watchAd(); }); if (!went) return false;
    const len = between(15, 45), late = kinds.never && chance(0.5) ? Infinity : chance(0.8) ? -between(0.5, 3) : chance(0.6) ? between(0.2, 5) : between(5, 420); const nonce = "ad" + seed + "-" + watched;
    if (!kinds.unity && late !== Infinity && online) worldTimer(() => work(() => credit(nonce)), (len + late) * 1000);
    if (!kinds.unity && late !== Infinity && !online) worldTimer(() => work(() => credit(nonce)), 3600e3);
    await pass(len); watched++; say("AD WATCHED", kinds.unity ? "unity" : "admob late " + late.toFixed(1), "held", globalThis.P.disk.off ?? "-");
    if (late === Infinity && !kinds.unity) unbanked++;
    await act(() => globalThis.onRewardedAdResult(JSON.stringify(kinds.unity ? { status: "rewarded", network: "unity", claim: nonce } : { status: "rewarded", network: "admob" })));
    return true;
  };
  const days = 1 + Math.floor(R() * 4), until = now + days * 86400e3; let steps = 0;
  while (now < until && steps++ < 60) {
    if (kinds.lost) flaky = chance(0.3); if (kinds.offline) online = !chance(0.25);
    const wants = chance(0.25) ? between(0.2, 5) : chance(0.7) ? between(30, 2400) : between(2400, 9000);
    say("OPEN for", wants.toFixed(0), online ? "" : "OFFLINE", flaky ? "FLAKY" : ""); open = true; openLink = online && !flaky; await act(() => { void app.clock.beginPlay(); });
    let left = wants;
    while (left > 0 && open) {
      const part = Math.min(left, between(5, 900)); await pass(part); left -= part;
      if (app.clock.isBlocked()) {
        await pass(60);                                                     // reads the lock screen
        if (app.clock.isBlocked()) { const got = chance(0.75) && await adTap(); await pass(10); if (got && okLink > 60 && app.clock.isBlocked()) { promised++; if (banked < watched) paidBack++; say("STILL LOCKED 10 s after the ad"); } if (!got) break; }
      }
      if (left > 0 && kinds.lost && chance(0.2)) flaky = !flaky;
      if (left > 0 && kinds.offline && chance(0.2)) online = !online;
      if (left > 60 && kinds.freeze && chance(0.15)) { const f = between(20, 900); say("FROZEN", f.toFixed(0)); frozenSlack += Math.min(f, 400); await pass(f, true); }
      if (left > 60 && kinds.second && chance(0.1) && online) { say("SECOND PHONE"); frozenSlack += 700; otherPhone += 330; await work(() => handlers.start({ deviceId: "other", takeover: true }).then((s) => { worldTimer(() => work(() => handlers.stop({ sessionId: s.sessionId, fence: s.fence }).catch(() => {})), 300e3); }).catch(() => {})); }
      if (left > 0 && kinds.kill && chance(0.08)) { say("KILLED"); for (const [k, t] of timers) if (t.own === "app" + appNo) timers.delete(k); open = false; frozenSlack += 95; await boot(); }
    }
    if (open) { say("CLOSE"); await act(() => { void app.clock.endPlay(); }); open = false; }
    if (kinds.offline && chance(0.5)) online = true; if (kinds.lost && chance(0.5)) flaky = false;
    if (chance(0.3)) await adTap();                                         // the ad button on Home
    await pass(chance(0.5) ? between(0.5, 60) : between(60, 6 * 3600));
  }
  online = true; flaky = false; await pass(400); await flush();
  const spent = db._store.adTimeSpend.reduce((s, r) => s + r.secondsSpent, 0), earned = db._store.adReward.reduce((s, r) => s + r.seconds, 0);
  const ledger = db._store.usageLedger.reduce((s, r) => s + r.secondsDelta, 0);
  const problems = [];
  const slack = sessions * 1.5 + 5 + badLinks * 90 + frozenSlack;
  if (spent > played + slack) problems.push(`A charged ${spent} s for ${played} s played (allowed ${slack.toFixed(0)} more)`);
  if (wrongLock) problems.push("B " + wrongLock); if (noButton) problems.push("C " + noButton); if (promised) problems.push(`D ${promised}x still locked 10 s after an ad`);
  return { seed, kinds, problems, played, spent, earned, ledger, watched, sessions, slack, unbanked, log };
}
let bad = 0, tot = { played: 0, spent: 0, watched: 0, sessions: 0 }, over = 0; const seen = {}; const t0 = performance.now();
for (let s = +firstSeed; s < +firstSeed + +count; s++) {
  const r = await scenario(s); for (const k of Object.keys(tot)) tot[k] += r[k]; over = Math.max(over, r.spent - r.played);
  if (mode === "trace") real.log(r.log.join("\n"));
  for (const p of r.problems) { bad++; seen[p[0]] = (seen[p[0]] || 0) + 1; if (mode !== "quiet" || seen[p[0]] <= 3) real.log(`seed ${s} ${Object.entries(r.kinds).filter((x) => x[1]).map((x) => x[0]).join(",") || "plain"}: ${p}`); }
}
real.log(JSON.stringify({ file: path.basename(playtimeFile), scenarios: +count, problems: seen, hoursPlayed: +(tot.played / 3600).toFixed(1), hoursCharged: +(tot.spent / 3600).toFixed(1), ads: tot.watched, sessions: tot.sessions, seconds: +((performance.now() - t0) / 1000).toFixed(1) }));

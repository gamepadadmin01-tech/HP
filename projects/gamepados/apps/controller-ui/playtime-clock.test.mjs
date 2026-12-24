// Run: node playtime-clock.test.mjs
// The REAL src/app/store/playtime.ts and billing.ts (the free players' play clock, and the ad time the phone holds until
// our server has it) against a small server with our server's rules (website/backend/billing: usage per day, ad time that
// never expires, the larger of the two counts is charged).
// Faults found on 2026-12-24:
//   1. every new day the phone carried yesterday's count along: "out of play time" with 40 minutes saved, or yesterday
//      charged a second time (45 real players, 70 hours); the count was not tied to an account either;
//   2. an ad whose reward reached our server after the phone's own question left the player locked out for good, under
//      "+30 minutes added" (only in 2.2.0 before code 86);
//   3. a session that expired was never opened again, play begun without internet was never reported, and play the server
//      had not heard of could end on a lock without the ad button.
import assert from "node:assert/strict";
import { build } from "esbuild";

const stubs = {
  "./account": `export const getSession = () => globalThis.T.session; export const onSessionChange = (fn) => { globalThis.sessionChanged = fn; };`,
  "../api/billing": `
    export const getMe = () => globalThis.T.me();
    export const getPlans = async () => null, redeemPromo = async () => ({});
    export const startSession = (t, a) => globalThis.T.start(a);
    export const heartbeatSession = (t, a) => globalThis.T.heartbeat(a);
    export const stopSession = async (t, a) => globalThis.T.stop(a);`,
  "../api/account": `export class ApiError extends Error { constructor(m, code) { super(m); this.code = code; } }; globalThis.ApiError = ApiError;`,
  "./guestTrial": `export const guestTrial = () => ({ remainingSeconds: 0, limitSeconds: 0, resetsAt: Date.now() });`,
  "../platform/native": `export const playSellsNothing = () => false; export const sendPlaytimeTicket = () => {}; export const getAppInfo = () => ({ channel: "direct" });`,
  "./appConfig": `export const outOfTimeText = () => "You're out of play time.";`,
  "./storage": `
    export const KEYS = { playtime: "gp_playtime", deviceId: "gp_device", billing: "gp_billing", offlineAd: "gp_offline_ad" };
    export const readJson = (k, d) => (k in globalThis.T.store ? structuredClone(globalThis.T.store[k]) : d);
    export const writeJson = (k, v) => { globalThis.T.store[k] = structuredClone(v); return true; };
    export const remove = (k) => { delete globalThis.T.store[k]; };`,
};
const out = await build({
  stdin: { contents: `export * from "./src/app/store/playtime.ts"; export * as billing from "./src/app/store/billing.ts";`, resolveDir: ".", loader: "ts" }, bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{ name: "stubs", setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: "stub" } : undefined));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], loader: "js" }));
  } }],
});

// ── A clock that can be wound forward ─────────────────────────────────────────────────────────────────────────────
const real = { setTimeout, setImmediate };
let now = Date.parse("2026-12-24T10:00:00Z"), nextId = 1;
const timers = new Map();
Date.now = () => now;
globalThis.setTimeout = (fn, ms = 0) => { const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; };
globalThis.setInterval = (fn, ms) => { const id = nextId++; timers.set(id, { fn, at: now + ms, every: ms }); return id; };
globalThis.clearTimeout = globalThis.clearInterval = (id) => { timers.delete(id); };
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => real.setImmediate(r)); };
async function pass(seconds) {
  const end = now + seconds * 1000;
  for (;;) {
    let first = null;
    for (const [id, t] of timers) if (t.at <= end && (!first || t.at < first[1].at)) first = [id, t];
    if (!first) break;
    const [id, t] = first; now = t.at;
    if (t.every) t.at += t.every; else timers.delete(id);
    t.fn(); await settle();
  }
  now = end; await settle();
}

// ── The server ────────────────────────────────────────────────────────────────────────────────────────────────────
const DAY = 86400e3, resetAfter = (t) => { const d = new Date(t); d.setUTCHours(22, 30, 0, 0); let r = d.getTime(); if (r <= t) r += DAY; return r; };   // 04:00 India
const fail = (code, extra) => { const e = new ApiError(code, code); e.payload = extra; throw e; };
const ME = "p@x.invalid";
function world({ saved, usedToday = 0, phone = null, passEnds = 0 }) {
  timers.clear();
  globalThis.T = { session: null, store: {} }; globalThis.sessionChanged?.();      // signed out: nothing left from the test before
  // passEnds: until then a pass runs, and nothing is counted. goneAnswer: what a heartbeat for an expired session gets. checksDay: the server compares the day sent with the count.
  const srv = { saved, used: usedToday, dayEnds: resetAfter(now), session: null, lastBill: now, log: [], online: true, meOnline: true, slow: 0, slowBack: 0, goneAnswer: "SESSION_GONE", checksDay: false };
  const roll = () => { if (now >= srv.dayEnds) { srv.saved = Math.max(0, srv.saved - srv.used); srv.used = 0; srv.dayEnds = resetAfter(now); } };
  const left = () => Math.max(0, srv.saved - srv.used);          // saved = what the bank held when the day began (plus today's ads)
  const bill = (most) => { srv.used += Math.min(most, Math.floor((now - srv.lastBill) / 1000)); srv.lastBill = now; };
  const expire = () => { if (srv.session && now > srv.session.lease) { bill(srv.session.lease - srv.lastBill > 90e3 ? 30 : 90); srv.session = null; } };
  const iso = () => new Date(srv.dayEnds).toISOString(), onPass = () => now < passEnds;
  globalThis.T = {
    session: { token: "t", user: { email: ME } }, store: phone ? { gp_playtime: phone } : {},
    async me() {
      if (!srv.online || !srv.meOnline) fail("network");
      roll(); srv.log.push(["me", now]);
      return { unlimited: onPass(), resetsAt: iso(), serverTime: new Date(now).toISOString(), today: { limitSeconds: onPass() ? null : 0, usedSeconds: srv.used, remainingSeconds: onPass() ? null : left() }, adTime: { bankSeconds: left(), canEarn: left() < 3600 } };
    },
    async start(a) {
      if (srv.slow) await new Promise((r) => setTimeout(r, srv.slow * 1000));
      if (!srv.online) fail("network");
      roll(); expire(); srv.log.push(["start", now, left() > 0]);
      if (left() <= 0 && !onPass()) { if (srv.slowBack) await new Promise((r) => setTimeout(r, srv.slowBack * 1000)); fail("QUOTA_EXHAUSTED"); }
      if (srv.session && !a.takeover) fail("SESSION_EXISTS");
      if (srv.session) bill(30);
      srv.session = { id: "s" + srv.starts(), lease: now + (onPass() ? 330e3 : 90e3), onPass: onPass() }; srv.lastBill = now;
      return { sessionId: srv.session.id, fence: 1, unlimited: onPass(), remainingSeconds: onPass() ? null : left(), bankSeconds: left(), resetsAt: iso(), nextHeartbeatMs: onPass() ? 300_000 : 60_000, ticket: "" };
    },
    async heartbeat(a) {
      if (!srv.online) fail("network");
      roll(); expire(); const before = srv.used;
      if (a.sessionId !== srv.session?.id) { srv.log.push(["dead", now]); fail(srv.session ? "SESSION_CLOSED" : srv.goneAnswer); }
      if (srv.session.onPass) srv.lastBill = now; else bill(Infinity);       // as the plan was until now
      srv.session.onPass = onPass(); srv.session.lease = now + (onPass() ? 900e3 : 180e3);
      if (onPass()) return { unlimited: true, usedSeconds: srv.used, remainingSeconds: null, bankSeconds: left(), resetsAt: iso(), nextHeartbeatMs: 300_000, ticket: "" };
      if (a.day === iso() || !srv.checksDay) srv.used = Math.max(srv.used, Math.floor(a.clientSeconds || 0));
      srv.log.push(["beat", now, a.clientSeconds, srv.used - before]);
      if (left() <= 0) { srv.session = null; fail("QUOTA_EXHAUSTED", { usedSeconds: srv.used, bankSeconds: 0, resetsAt: iso() }); }
      return { unlimited: false, usedSeconds: srv.used, remainingSeconds: left(), bankSeconds: left(), resetsAt: iso(), nextHeartbeatMs: 60_000, ticket: "" };
    },
    async stop(a) { if (!srv.online) fail("network"); expire(); if (a.sessionId === srv.session?.id) { bill(Infinity); srv.session = null; } return {}; },
  };
  srv.left = left; srv.iso = iso; srv.starts = () => srv.log.filter((l) => l[0] === "start").length;
  srv.beats = () => srv.log.filter((l) => l[0] === "beat");
  return srv;
}
globalThis.window = { addEventListener() {} };
const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const adEnds = () => mod.billing.addOfflineAdSeconds(1800), held = () => mod.billing.offlineAdSeconds();   // the phone holds an ad's 30 minutes
const close = async () => { await mod.endPlay(); await settle(); };
const status = () => mod.getPlaytimeState().status, phoneLeft = () => mod.getPlaytimeState().remainingSeconds;
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, `${why}: ${a}, expected about ${b}`);
const yesterday = () => new Date(resetAfter(now) - DAY).toISOString();
process.on("uncaughtException", (e) => { console.error("FAILED  " + e.message.split("\n")[0] + "  " + (/playtime-clock\.test\.mjs:\d+/.exec(e.stack) || [""])[0]); process.exit(1); });
let done = 0; const ok = (name) => { done++; console.log("ok  " + name); };

// 1. A new day after a 2-hour day, 40 minutes saved: play starts, with all 40 minutes.
{
  const srv = world({ saved: 2400, phone: { periodKey: yesterday(), usedSeconds: 7200, who: ME } });
  await mod.beginPlay(); await settle();
  assert.equal(status(), "playing", "yesterday's play must not lock today");
  near(phoneLeft(), 2400, 1, "all saved minutes are there");
  await pass(300);
  near(srv.used, 300, 2, "5 minutes played = 5 minutes charged");
  await close();
  assert.equal(mod.localUsedSeconds(srv.iso()) <= 301, true, "the count on the phone is today's only");
  ok("new day: yesterday is neither locked in nor charged again");
}
// 2. Several days in a row: nothing piles up.
{
  let srv = world({ saved: 3 * 1800 });
  for (let d = 0; d < 3; d++) { await mod.beginPlay(); await settle(); assert.equal(status(), "playing", "day " + d); await pass(1200); await close(); await pass(86400 - 1200); }
  await mod.beginPlay(); await settle();
  near(phoneLeft(), 5400 - 3600, 5, "3 days of 20 minutes leave 30 of 90 minutes");
  await close();
  ok("three days in a row: only the time really played is gone");
}
// 3. The same day still trusts the higher count (offline play cannot be reset by reopening).
{
  const srv = world({ saved: 2400, usedToday: 600, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 1000, who: ME } });
  await mod.beginPlay(); await settle();
  await pass(61);                                              // the phone counted 1000 s today, the server 600 s
  near(srv.used, 1060, 3, "the first report hands over the phone's higher count of today");
  near(phoneLeft(), 1340, 3, "and both sides agree on what is left");
  await close();
  ok("same day: offline play is still counted");
}
// 4. The day ends while playing (04:00 in India is prime time in Brazil).
{
  now = Date.parse("2026-12-24T22:00:00Z");
  const srv = world({ saved: 7200, usedToday: 0 });
  await mod.beginPlay(); await settle();
  await pass(3600);                                            // 30 minutes before the reset, 30 after it
  assert.equal(status(), "playing");
  near(srv.used, 1800, 62, "the new day is charged only its own 30 minutes");
  near(phoneLeft(), 3600, 65, "one hour of the two is left");
  assert.equal(srv.beats().some((l) => l[2] === 0), true, "the first report after the reset claims nothing");
  await close();
  ok("day change while playing: yesterday's half is not charged twice");
}
// 5. The plan could not be read, but the session opens: still nothing from yesterday.
{
  now = Date.parse("2026-12-26T10:00:00Z");
  const srv = world({ saved: 2400, phone: { periodKey: yesterday(), usedSeconds: 7200, who: ME } }); srv.meOnline = false;
  await mod.beginPlay(); await settle(); await pass(121);
  assert.equal(status(), "playing"); near(srv.used, 121, 3, "only today's play is charged");
  await close();
  ok("plan unreadable, new day: nothing carried over");
}
// 6. The ad on the out-of-time screen, its reward reaching the server late: play at once, session soon after.
for (const late of [2, 20, 247]) {
  const srv = world({ saved: 600, usedToday: 600, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 600, who: ME } });
  await mod.beginPlay(); await settle();
  assert.equal(status(), "blocked", "out of time before the ad");
  adEnds();
  setTimeout(() => { srv.saved += 1800; }, late * 1000);        // Google tells the server later
  mod.clearBlock(); await mod.beginPlay(); await settle();
  assert.equal(status(), "playing", "the player plays at once");
  near(phoneLeft(), 1800, 1, "with 30 minutes");
  await pass(late + 70);
  assert.equal(status(), "playing"); assert.ok(srv.session, `the session opens once the server knows (${late} s late)`);
  assert.equal(held(), 0, "the phone's copy is gone: never counted twice");
  await pass(120);
  near(srv.used - 600, late + 190, 65, "the seconds played meanwhile are charged");
  near(phoneLeft() + (srv.used - 600), 1800, 65, "30 minutes in all, not 60");
  await close();
}
ok("ad on the out-of-time screen, reward 2, 20 and 247 s late: no lock, nothing lost, nothing doubled");
// 7. Google never tells the server: 30 minutes on the phone's count, then the lock; the server is not flooded.
{
  const srv = world({ saved: 600, usedToday: 600, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 600, who: ME } });
  adEnds();
  await mod.beginPlay(); await settle(); await pass(1700);
  assert.equal(status(), "playing"); await pass(200);
  assert.equal(status(), "blocked", "30 minutes, not more");
  assert.ok(srv.starts() <= 32, "about one question a minute: " + srv.starts());
  await close();
  const n = srv.log.length; await pass(600); assert.equal(srv.log.length, n, "nothing keeps asking after the controller is closed");
  ok("reward never arrives: 30 minutes, then the lock, one question a minute");
}
// 8. No ad: out of time stays out of time. And an ad the server refuses is taken back at the next question.
{
  const srv = world({ saved: 600, usedToday: 600 });
  await mod.beginPlay(); await settle(); assert.equal(status(), "blocked");
  await pass(300); assert.equal(srv.starts(), 0, "a fresh answer locks without asking to start");
  adEnds(); mod.clearBlock(); await mod.beginPlay(); await settle(); assert.equal(status(), "playing");
  mod.billing.dropOfflineAd();                                   // refused
  await pass(65); assert.equal(status(), "blocked", "the server's answer counts");
  await close();
  ok("no ad, or a refused ad: locked");
}
// 9. No internet when play begins: the phone counts, and the play is reported once the internet is back, without closing
//    the controller (before, the whole sitting went unreported).
{
  const srv = world({ saved: 2400 });
  await mod.beginPlay(); await settle(); await close(); srv.online = false; const starts = srv.starts();
  await mod.beginPlay(); await settle(); await pass(600);
  assert.equal(status(), "playing"); near(phoneLeft(), 1800, 12, "counted on the phone (each question costs it up to a second)"); assert.equal(srv.starts(), starts);
  srv.online = true; await pass(130);
  assert.equal(srv.starts(), starts + 1, "one session, within a minute"); near(srv.used, 730, 62, "all of it reported, once"); near(phoneLeft(), 1670, 14, "and nothing given away");
  await close();
  ok("play begun without internet: counted on the phone, reported once it is back");
}
// 10. The first start after the update, on a phone where an older version already carried yesterday's two hours into today.
{
  const srv = world({ saved: 2400, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 7200 } });
  await mod.beginPlay(); await settle();
  assert.equal(status(), "playing", "the old version's count is dropped"); near(phoneLeft(), 2400, 1, "all saved minutes are there");
  await pass(61); near(srv.used, 61, 2, "and is not charged"); await close();
  ok("update from an older version: the day it spoiled is healed at once");
}
// 11. Two accounts on one phone, on the same day.
{
  const srv = world({ saved: 1200, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 4800, who: "first@x.invalid" } });
  assert.equal(mod.localUsedSeconds(srv.iso()), 0, "the Account page shows this account's own count");
  await mod.beginPlay(); await settle();
  assert.equal(status(), "playing", "not locked by the other account's play"); await pass(61);
  near(srv.used, 61, 2, "and not charged for it"); await close();
  ok("second account on the phone: only its own play");
}
// 12. Ten minutes without internet: the session expired on the server meanwhile.
for (const answer of ["SESSION_GONE", "LEASE_EXPIRED", "SESSION_CLOSED"]) {
  const srv = world({ saved: 7200 }); srv.goneAnswer = answer;
  await mod.beginPlay(); await settle(); await pass(120); srv.online = false; await pass(600); srv.online = true; await pass(180);
  assert.equal(status(), "playing");
  if (answer !== "SESSION_CLOSED") near(srv.used, 900, 62, answer + ": a new session opened, and the ten minutes were reported once");
  await close();
}
ok("expired session: opened again, the play in between is charged once");
// 13. The same account opened on a second phone: this one goes on playing, but does not take the session back every minute.
{
  const srv = world({ saved: 7200 });
  await mod.beginPlay(); await settle(); await pass(70);
  srv.session = { id: "other phone", lease: now + 1e9 }; srv.lastBill = now; const starts = srv.starts();
  await pass(600);
  assert.equal(status(), "playing"); assert.equal(srv.starts(), starts, "no tug of war"); assert.equal(srv.session.id, "other phone");
  await close();
  ok("second phone took over: no tug of war");
}
// 14. This phone counted more than the server knows (played without internet), with over an hour on the server.
{
  const srv = world({ saved: 5400, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 5400, who: ME } });
  await mod.beginPlay(); await settle();
  assert.equal(status(), "blocked"); assert.equal(srv.left(), 0, "the server heard of it, so the ad button (under 1 hour left) is there");
  await close();
  ok("phone ahead of the server: told before the lock, so the ad button shows");
}
// 15. An ad watched while a little time is left, its reward late: the 30 minutes go on where the old minutes end.
for (const [leftNow, late] of [[30, 1], [30, 50], [30, 247], [300, 400]]) {
  const srv = world({ saved: 600, usedToday: 600 - leftNow });
  await mod.billing.refresh(); adEnds();
  setTimeout(() => { srv.saved += 1800; }, late * 1000);
  await mod.beginPlay(); await settle(); near(phoneLeft(), leftNow + 1800, 1, "old minutes plus the ad's");
  for (let t = 0; t < 1500; t += 10) { await pass(10); assert.equal(status(), "playing", `${leftNow} s left, reward ${late} s late: locked after ${t + 10} s`); }
  assert.equal(held(), 0, "the phone's copy is gone"); near(srv.left(), leftNow + 1800 - 1500, 62, "charged once");
  near(phoneLeft(), leftNow + 1800 - 1500, 62, "and the phone agrees");
  await pass(leftNow + 400); assert.equal(status(), "blocked", "and it ends when it should"); await close();
}
ok("ad watched with 30 s or 5 min left, reward up to 6 min late: no lock, nothing doubled");
// 16. The controller closed again while the server was still opening the session.
{
  const srv = world({ saved: 2400 }); srv.slow = 2;
  void mod.beginPlay(); await settle(); await pass(1); await close(); await pass(5);
  assert.equal(srv.starts(), 1); assert.equal(srv.session, null, "ended at once"); await pass(200); assert.ok(srv.used <= 1, "not charged 90 seconds: " + srv.used);
  ok("closed while opening: the session is ended, not left to run out");
}
// 17. The report just before the reset claims nothing, and every count names its day.
{
  now = resetAfter(now) - 70_000;
  const srv = world({ saved: 7200, usedToday: 3000, phone: { periodKey: new Date(resetAfter(now)).toISOString(), usedSeconds: 3300, who: ME } });
  const seen = []; const beat = T.heartbeat; T.heartbeat = (a) => { seen.push([a.clientSeconds, a.day]); return beat(a); };
  await mod.beginPlay(); await settle(); await pass(300);
  assert.equal(seen[0][0], 0, "10 seconds before the reset: nothing claimed"); assert.equal(seen[0][1], new Date(srv.dayEnds - DAY).toISOString());
  assert.equal(seen.at(-1)[1], srv.iso(), "the new day's name"); near(srv.used, 230, 62, "the new day is charged its own minutes"); await close();
  ok("report near the reset: the old day never reaches the new one");
}
// 18. The plan cannot be read, but the session opens and its answer already has the ad: 30 minutes, not 60.
{
  const srv = world({ saved: 600, usedToday: 600 });
  await mod.beginPlay(); await settle(); assert.equal(status(), "blocked");
  adEnds(); srv.saved += 1800; srv.meOnline = false; mod.clearBlock(); await mod.beginPlay(); await settle();
  assert.equal(status(), "playing"); assert.equal(held(), 0, "settled by the session's own answer"); near(phoneLeft(), 1800, 1, "30 minutes");
  await pass(1700); assert.equal(status(), "playing"); await pass(200); assert.equal(status(), "blocked"); await close();
  ok("plan lost, session answered: the ad is not counted twice");
}
// 19. Two answers cross: "nothing left" was said before our server heard of the ad, and arrives after the plan that has it.
{
  const srv = world({ saved: 600, usedToday: 600 });
  await mod.beginPlay(); await settle(); adEnds(); srv.slowBack = 2; mod.clearBlock(); void mod.beginPlay(); await settle();
  srv.saved += 1800; await mod.billing.refresh(); await settle(); assert.equal(held(), 0, "the plan has the ad");
  await pass(3); assert.equal(status(), "playing", "the late answer does not lock"); srv.slowBack = 0;
  await pass(65); assert.ok(srv.session, "and the session opens"); near(phoneLeft(), 1800 - 68, 3, "30 minutes in all"); await close();
  ok("answers in the wrong order: no lock after an ad");
}
// 20. The mark an ad is compared with is the server's latest number, not the plan's old one from the start of play.
{
  const srv = world({ saved: 1785 });
  await mod.beginPlay(); await settle(); await pass(1785 + 5); assert.equal(status(), "blocked");
  T.store.gp_billing.entitlement.adTime.bankSeconds = 1785; srv.meOnline = false; await mod.billing.refresh();
  adEnds(); srv.saved += 1800; srv.meOnline = true; await mod.billing.refresh();
  assert.equal(held(), 0, "1800 on the server now, 0 before the ad: it has it"); await close();
  ok("an old plan does not hide that the ad arrived");
}
// 21. The limit on this phone was old: an ad was banked while it was offline. The lock is checked once with the server.
{
  const srv = world({ saved: 600 });
  await mod.beginPlay(); await settle(); srv.online = false; await pass(300); srv.saved += 1800; await pass(296); srv.online = true;
  await pass(8); assert.equal(status(), "playing", "the server had 30 more minutes"); near(phoneLeft(), 1796, 6, "exactly those");
  await pass(1700); assert.equal(status(), "playing"); await pass(200); assert.equal(status(), "blocked", "and then it ends"); assert.equal(srv.left(), 0);
  const n = srv.log.length; await pass(600); assert.equal(srv.log.length, n, "a real lock asks nothing more"); await close();
  ok("old limit on the phone: play goes on, once");
}
// 22. A second phone had taken over and stopped, so this one's reports were refused: the lock still ends with the ad button.
{
  const srv = world({ saved: 4800 }); srv.goneAnswer = "SESSION_CLOSED";
  await mod.beginPlay(); await settle(); await pass(100); srv.session = null;
  await pass(4800); assert.equal(status(), "blocked"); assert.equal(srv.left(), 0, "the count arrived, so the ad button (under 1 hour left) is there");
  assert.equal(srv.starts(), 2, "one more session, not one after another"); await close();
  ok("reports refused: told at the lock, so the ad button shows");
}
// 23. A 3-day pass runs out in the middle of play: from there on the phone counts too, and warns before the lock.
{
  const srv = world({ saved: 3000, passEnds: now + 2350e3 }), heard = [];
  mod.onPlaytimeChange(() => { const a = mod.getPlaytimeAlert(); if (a !== "none" && heard.at(-1) !== a) heard.push(a); });
  await mod.beginPlay(); await settle(); assert.equal(status(), "unlimited");
  await pass(2399); assert.equal(status(), "unlimited");
  await pass(2); assert.equal(status(), "playing", "the report of minute 40 says that the pass is over"); near(phoneLeft(), 3000, 3, "nothing was counted during the pass");
  const left = phoneLeft(); await pass(20); near(phoneLeft(), left - 20, 1, "now every second counts");
  srv.online = false; await pass(1500); srv.online = true; near(phoneLeft(), left - 1520, 2, "also without internet");
  await pass(1470); assert.equal(status(), "playing"); assert.deepEqual(heard, ["warn-15", "warn-10", "warn-5"], "warned three times"); await pass(20); assert.equal(status(), "blocked");
  await close(); ok("a pass that ends in the middle of play: the countdown and its warnings start");
}
// 24. The time runs out while a report is on its way: the late answer must not lift the lock.
for (const lost of [false, true]) {
  const srv = world({ saved: 565 }), send = T.heartbeat;
  T.heartbeat = async (a) => { const out = await send(a).then((r) => () => r, (e) => () => { throw e; }); await new Promise((r) => setTimeout(r, 3000)); if (lost && srv.used > 560) fail("network"); return out(); };
  await mod.beginPlay(); await settle(); await pass(567); assert.equal(status(), "blocked", "565 seconds are played");
  for (let i = 0; i < 90; i++) { await pass(1); assert.equal(status(), "blocked", "still locked " + (i + 3) + " s later"); }
  await close(); if (lost) ok("a late answer (or none) does not lift the lock");
}
console.log(`\nplaytime-clock: ${done} checks passed`);

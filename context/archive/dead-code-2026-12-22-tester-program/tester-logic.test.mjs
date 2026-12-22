// Run: node tester-logic.test.mjs
// The tester program's rules in the app (owner's plan, 2026-12-07). Pure logic, no browser:
//   * what appears at start-up and in which order (Activate first, then the invitation or the question, once);
//   * the label of the Tester button;
//   * the Google Play build's first rating card after 20 minutes of play in total (and never after a forced exit),
//     while every other build keeps its old pacing;
//   * notifications with up to 3 buttons, the "testers" button, and per-button translations.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
const entry = `
export * as testers from "./src/app/store/testers";
export * as intro from "./src/app/FeatureIntroOverlay";
export * as notes from "./src/app/store/notifications";
`;
async function load(play) {
  const out = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts", sourcefile: "entry.ts" },
    bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', __PLAY__: String(play) },
  });
  const dir = mkdtempSync(join(tmpdir(), "tester-logic-"));
  const file = join(dir, `bundle-${play}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href + `?v=${Math.random()}`);
}

// A phone-ish environment: localStorage, and a window the stores can listen on.
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { AndroidBridge: undefined });
globalThis.document = Object.assign(new EventTarget(), { hidden: false, documentElement: {} });
// (node already has a navigator)

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log("ok -", name); };

const play = await load(true);
const other = await load(false);
const S = play.testers;

const me = (over = {}) => ({ email: "a@gmail.com", joined: false, status: null, stage: "none", playEmail: null, activatedAt: null,
  offer: { state: "none", endsAt: null }, premiumUntil: null, playLink: null, ...over });
const ctx = (over = {}) => ({ play: true, signedIn: false, me: null, guest: false, prompted: false, activateShown: false, ...over });

t("start-up: only the Google Play build has tester screens", () => {
  assert.equal(S.startupStep(ctx({ play: false })), null);
  assert.equal(S.startupStep(ctx({ play: false, signedIn: true, me: me({ offer: { state: "available" } }) })), null);
});

t("an older server's /me (no offer, no stage) never crashes start-up — blank-screen bug 2026-12-07", () => {
  const old = S.normaliseMe({ success: true, email: "a@gmail.com", name: "P", joined: false, status: null, joinedAt: null });
  assert.deepEqual(old.offer, { state: "none", endsAt: null });
  assert.equal(old.stage, "none");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: old })), "prompt");
  const oldIn = S.normaliseMe({ success: true, email: "a@gmail.com", joined: true, status: "new" });
  assert.equal(oldIn.stage, "waiting");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: oldIn })), null);
  for (const junk of [null, undefined, "x", 3, [], { offer: "nope" }, { offer: { state: "weird" } }]) {
    assert.equal(S.normaliseMe(junk).offer.state, "none");
  }
  const full = me({ joined: true, status: "added", stage: "added", offer: { state: "available", endsAt: null }, playLink: "https://x" });
  assert.deepEqual(S.normaliseMe({ success: true, ...full }), full, "a full answer passes through unchanged");
});

t("start-up: signed out, first launch -> the invitation; asked before -> nothing; a guest who asked -> nothing", () => {
  assert.equal(S.startupStep(ctx()), "invite");
  assert.equal(S.startupStep(ctx({ prompted: true })), null);
  assert.equal(S.startupStep(ctx({ guest: true })), null);
});

t("start-up: signed in, first launch -> the question, but only for someone not in yet", () => {
  assert.equal(S.startupStep(ctx({ signedIn: true, me: me() })), "prompt");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: me({ joined: true, status: "new", stage: "waiting" }) })), null);
  assert.equal(S.startupStep(ctx({ signedIn: true, me: me(), prompted: true })), null, "asked before");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: null })), null, "status still loading: wait");
});

t("start-up: Added and not activated -> the Activate card first, on every open until Activate", () => {
  const added = me({ joined: true, status: "added", stage: "added", offer: { state: "available", endsAt: null } });
  assert.equal(S.startupStep(ctx({ signedIn: true, me: added })), "activate");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: added, prompted: true })), "activate", "even after the first launch");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: added, activateShown: true })), null, "Later: not again on this open");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: me({ joined: true, status: "added", stage: "activated", offer: { state: "active", endsAt: "x" } }) })), null, "already started");
  assert.equal(S.startupStep(ctx({ signedIn: true, me: me({ joined: true, status: "added", stage: "added", offer: { state: "none", endsAt: null } }) })), null, "after 31 December");
  assert.equal(S.startupStep(ctx({ signedIn: false, me: added, prompted: true })), null, "the card belongs to the signed-in account");
  // priority: Activate wins over the first-launch question
  assert.equal(S.startupStep(ctx({ signedIn: true, me: added, prompted: false })), "activate");
});

t("the Tester button: 'Join as a tester' until someone is in or has asked as a guest", () => {
  assert.equal(S.statusButtonLabel({ me: null, failed: false, guest: null }), "Join as a tester");
  assert.equal(S.statusButtonLabel({ me: me(), failed: false, guest: null }), "Join as a tester", "signed in but declined");
  assert.equal(S.statusButtonLabel({ me: me({ joined: true }), failed: false, guest: null }), "Tester status");
  assert.equal(S.statusButtonLabel({ me: null, failed: false, guest: { email: "g@gmail.com", at: 1 } }), "Tester status");
});

t("Gmail check", () => {
  assert.ok(S.isGmail("a@gmail.com") && S.isGmail(" A@GoogleMail.com "));
  assert.ok(!S.isGmail("a@yahoo.com") && !S.isGmail("a@gmail.com.evil.io") && !S.isGmail(""));
});

t("first-launch memory and the once-per-open Activate flag", () => {
  assert.equal(S.promptedBefore(), false);
  S.markPrompted();
  assert.equal(S.promptedBefore(), true);
  assert.equal(S.activateShownThisOpen(), false);
  S.markActivateShown();
  assert.equal(S.activateShownThisOpen(), true);
});

// ── The rating card ──────────────────────────────────────────────────────────
const MIN = 60 * 1000;
function session(intro, minutes, { forced = false } = {}) {
  const t0 = 1_700_000_000_000 + (session.n = (session.n || 0) + 1) * 3.6e6;
  intro.noteControllerOpened(t0);
  if (forced) intro.suppressIntroOnce();
  return intro.recordSessionEnd(t0 + minutes * MIN);
}

t("Play: the first card comes after 20 minutes of play in total, short sessions counting", () => {
  mem.clear(); session.n = 0;
  for (let i = 0; i < 9; i++) assert.equal(session(play.intro, 2), false, `session ${i + 1} (${(i + 1) * 2} min in total)`);
  assert.equal(session(play.intro, 2), true, "the 10th session crosses 20 minutes");
  assert.equal(session(play.intro, 5), false, "not again straight away");
});

t("Play: a forced exit (out of play time) never asks, but its minutes count", () => {
  mem.clear(); session.n = 0;
  assert.equal(session(play.intro, 25, { forced: true }), false, "25 minutes, but forced out");
  assert.equal(session(play.intro, 1), true, "the next session the player ends themselves asks");
});

t("Play: later asks keep the old pacing (15 more real sessions and 3 days)", () => {
  mem.clear(); session.n = 0;
  assert.equal(session(play.intro, 21), true);
  for (let i = 0; i < 20; i++) assert.equal(session(play.intro, 4), false, "3 days have not passed");
});

t("other builds: unchanged — the first card after 3 sessions of 3+ minutes, short sessions never count", () => {
  mem.clear(); session.n = 0;
  assert.equal(session(other.intro, 1), false);
  assert.equal(session(other.intro, 25, { forced: true }), false);
  assert.equal(session(other.intro, 4), false);
  assert.equal(session(other.intro, 4), false);
  assert.equal(session(other.intro, 4), true, "the third real session");
});

// ── Notifications ────────────────────────────────────────────────────────────
const N = play.notes;

t("notifications: up to 3 buttons, the first also the old single action, 'testers' is a known button", () => {
  const [n] = N.sanitizeNotes([{ id: "a", text: "Hi", actions: [
    { kind: "plans", label: "See plans" }, { kind: "testers", label: "Tester status" },
    { kind: "link", label: "Open", url: "https://gamepad.space/" }, { kind: "settings", label: "Fourth" } ] }]);
  assert.deepEqual(n.actions.map((a) => a.kind), ["plans", "testers", "link"], "three at most");
  assert.equal(n.action.kind, "plans", "older apps read the first one");
  assert.equal(N.noteButtons(n).length, 3);
});

t("notifications: a bad button is dropped; one good button stays the single action; no buttons is fine", () => {
  const [n] = N.sanitizeNotes([{ id: "a", text: "Hi", actions: [{ kind: "hack", label: "x" }, { kind: "link", label: "L", url: "http://x.test" }, { kind: "layout", label: "Layout" }] }]);
  assert.equal(n.actions, undefined, "only one left: the single action");
  assert.equal(n.action.kind, "layout");
  const [m] = N.sanitizeNotes([{ id: "b", text: "Hi" }]);
  assert.deepEqual(N.noteButtons(m), []);
  const [o] = N.sanitizeNotes([{ id: "c", text: "Old style", action: { kind: "testers", label: "Tester status" } }]);
  assert.deepEqual(N.noteButtons(o).map((a) => a.kind), ["testers"]);
});

t("notifications: every button is translated by its own label; a missing one stays English", () => {
  const [n] = N.sanitizeNotes([{ id: "a", text: "Hello", actions: [{ kind: "plans", label: "See plans" }, { kind: "testers", label: "Tester status" }],
    translations: { "de-DE": { text: "Hallo", label: "Pläne ansehen", labels: ["Pläne ansehen", "Teststatus"] }, fr: { text: "Bonjour", label: "Voir les offres" } } }]);
  const de = N.inLanguage(n, "de-DE");
  assert.deepEqual(de.actions.map((a) => a.label), ["Pläne ansehen", "Teststatus"]);
  assert.equal(de.action.label, "Pläne ansehen");
  const fr = N.inLanguage(n, "fr-FR");
  assert.deepEqual(fr.actions.map((a) => a.label), ["Voir les offres", "Tester status"], "no second label: English");
  assert.deepEqual(N.inLanguage(n, "ja-JP").actions.map((a) => a.label), ["See plans", "Tester status"]);
});

console.log(`\n${ok} passed`);

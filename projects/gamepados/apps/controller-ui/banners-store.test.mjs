// Run: node banners-store.test.mjs
// Home banners (src/app/store/banners.ts, owner 2026-12-09). Pure logic, no browser needed.
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
// banners.ts imports notifications.ts without a file ending (normal for the app's bundler), so bundle it first.
import { build } from "esbuild";
const out = await build({ entryPoints: ["src/app/store/banners.ts"], bundle: true, format: "esm", write: false, platform: "neutral" });
const b = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log("ok -", name); };
const DAY = 24 * 3600 * 1000;
const list = () => b.sanitizeBanners([
  { id: "pin", title: "Pinned", pinned: true, every: { mode: "days", days: 9 } },
  { id: "open", title: "Every open", every: { mode: "open" } },
  { id: "days", text: "Every 3 days", every: { mode: "days", days: 3 } },
]);

t("sanitize: empty and duplicate banners dropped, pictures https only, odd rules = every open, at most 6", () => {
  const got = b.sanitizeBanners([
    { id: "a", title: "A", image: "http://x.test/a.jpg" },
    { id: "a", title: "Again" },
    { id: "b", image: "https://x.test/b.jpg" },
    { id: "c", title: "", text: "  " },
    { id: "d", title: "D", every: { mode: "days", days: 0 } },
    { id: "e", title: "E", action: { kind: "link", label: "Go", url: "javascript:alert(1)" } },
    "nonsense",
  ]);
  assert.deepEqual(got.map((x) => x.id), ["a", "b", "d", "e"]);
  assert.equal(got[0].image, "", "http picture dropped, the words stay");
  assert.equal(got[1].image, "https://x.test/b.jpg", "a picture alone is a banner");
  assert.deepEqual(got[2].every, { mode: "open" });
  assert.equal(got[3].action, undefined, "unsafe link: no button");
  assert.equal(b.sanitizeBanners(Array.from({ length: 9 }, (_, i) => ({ id: "x" + i, title: "x" }))).length, 6);
  assert.deepEqual(b.sanitizeBanners(null), []);
});

t("pinned can't be closed", () => {
  b._resetBannersForTest();
  b.closeBanner(list()[0]);
  assert.deepEqual(b.visibleBanners(list()).map((x) => x.id), ["pin", "open", "days"]);
});

t("every open: gone until the app is opened again", () => {
  b._resetBannersForTest();
  b.closeBanner(list()[1]);
  assert.deepEqual(b.visibleBanners(list()).map((x) => x.id), ["pin", "days"]);
  assert.equal(mem.get("gp_banners_closed_v1") ?? null, null, "nothing kept on the phone");
});

t("every 3 days: gone for 3 days, then back (also after the app restarts)", () => {
  b._resetBannersForTest();
  const now = Date.parse("2026-12-09T10:00:00Z");
  b.closeBanner(list()[2], now);
  // A restart forgets this run's memory but keeps the phone's record.
  const kept = mem.get("gp_banners_closed_v1");
  b._resetBannersForTest(); mem.set("gp_banners_closed_v1", kept);
  assert.deepEqual(b.visibleBanners(list(), now + 2.9 * DAY).map((x) => x.id), ["pin", "open"]);
  assert.deepEqual(b.visibleBanners(list(), now + 3 * DAY).map((x) => x.id), ["pin", "open", "days"]);
});

t("a changed banner (new id from the portal) shows again", () => {
  b._resetBannersForTest();
  b.closeBanner(list()[2]);
  const changed = b.sanitizeBanners([{ id: "days2", text: "New words", every: { mode: "days", days: 3 } }]);
  assert.deepEqual(b.visibleBanners(changed).map((x) => x.id), ["days2"]);
});

t("language: the phone's language, else English; blank parts stay blank", () => {
  const [x] = b.sanitizeBanners([{ id: "l", title: "Update", text: "", action: { kind: "plans", label: "See plans" },
    translations: { de: { title: "Aktualisierung", label: "Tarife" }, "pt-BR": { title: "Atualização" } } }]);
  const de = b.bannerInLanguage(x, "de-DE");
  assert.equal(de.title, "Aktualisierung"); assert.equal(de.text, ""); assert.equal(de.action.label, "Tarife");
  assert.equal(b.bannerInLanguage(x, "pt-BR").title, "Atualização");
  assert.equal(b.bannerInLanguage(x, "fr").title, "Update");
});

console.log(`banners-store.test.mjs — ${ok} checks passed`);

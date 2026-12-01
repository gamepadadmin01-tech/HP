// Run: node notifications-list.test.mjs
// The notifications list (src/app/store/notifications.ts, owner 2026-12-01). Pure logic, no browser needed.
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const n = await import("./src/app/store/notifications.ts");

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log("ok -", name); };

t("sanitize: bad items dropped, duplicates removed, pinned first, links https only", () => {
  const got = n.sanitizeNotes([
    { id: "a", text: "Clearable" },
    { id: "b", text: "Pinned", pinned: true },
    { id: "a", text: "Duplicate" },
    { id: "", text: "No id" },
    { id: "c", text: "   " },
    { id: "d", text: "Bad link", action: { kind: "link", label: "Go", url: "http://x.test" } },
    { id: "e", text: "Good link", action: { kind: "link", label: "Go", url: "https://gamepad.space/" } },
    { id: "f", text: "Unknown button", action: { kind: "hack", label: "Go" } },
    "nonsense",
  ]);
  assert.deepEqual(got.map((x) => x.id), ["b", "a", "d", "e", "f"]);
  assert.equal(got.find((x) => x.id === "d").action, undefined, "http link: no button");
  assert.equal(got.find((x) => x.id === "e").action.url, "https://gamepad.space/");
  assert.equal(got.find((x) => x.id === "f").action, undefined);
  assert.deepEqual(n.sanitizeNotes(null), []);
});

t("sanitize: at most 20", () => {
  assert.equal(n.sanitizeNotes(Array.from({ length: 40 }, (_, i) => ({ id: "i" + i, text: "x" }))).length, 20);
});

t("language: exact code, then base language, else English", () => {
  const note = { id: "x", text: "Hello", pinned: false, action: { kind: "plans", label: "See plans" },
    translations: { "pt-BR": { text: "Olá", label: "Ver planos" }, hi: { text: "नमस्ते" } } };
  assert.equal(n.inLanguage(note, "pt-BR").text, "Olá");
  assert.equal(n.inLanguage(note, "pt-BR").action.label, "Ver planos");
  assert.equal(n.inLanguage(note, "pt-PT").text, "Olá", "same base language");
  assert.equal(n.inLanguage(note, "hi-IN").text, "नमस्ते");
  assert.equal(n.inLanguage(note, "hi-IN").action.label, "See plans", "no translated label: the English one");
  assert.equal(n.inLanguage(note, "fr").text, "Hello");
});

t("seen and cleared: per app; pinned can never be cleared; unread count", () => {
  const notes = n.sanitizeNotes([
    { id: "p", text: "Pinned", pinned: true }, { id: "a", text: "A" }, { id: "b", text: "B" },
  ]);
  let m = n.readNoteMemory("camos");
  assert.deepEqual(n.visibleNotes(notes, m), { list: notes, unread: 3 });
  m = n.rememberSeen("camos", ["p", "a"]);
  assert.equal(n.visibleNotes(notes, m).unread, 1, "only B is new");
  m = n.rememberCleared("camos", notes);           // "Clear all"
  const v = n.visibleNotes(notes, m);
  assert.deepEqual(v.list.map((x) => x.id), ["p"], "the pinned one stays");
  assert.equal(v.unread, 0, "cleared counts as seen");
  assert.deepEqual(n.readNoteMemory("gp"), { seen: [], cleared: [] }, "GamepadOS remembers its own");
  // The portal unpins it later: it can be cleared then.
  const unpinned = notes.map((x) => ({ ...x, pinned: false }));
  m = n.rememberCleared("camos", unpinned.filter((x) => x.id === "p"));
  assert.equal(n.visibleNotes(unpinned, m).list.length, 0);
});

t("a new notification after clearing shows as new", () => {
  const m = n.readNoteMemory("camos");
  const v = n.visibleNotes(n.sanitizeNotes([{ id: "z", text: "New one" }, { id: "a", text: "A" }]), m);
  assert.deepEqual(v.list.map((x) => x.id), ["z"]);
  assert.equal(v.unread, 1);
});

console.log(`notifications-list.test.mjs — ${ok} checks passed`);

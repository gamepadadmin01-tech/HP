// The notifications list (owner, 2026-12-01): several notifications at once, shared by GamepadOS and CamOS.
// The portal (website/backend/notifications.js) sends each app its own list, pinned first then newest:
//   { id, text, pinned, action?, translations? }
// Pinned ones can't be cleared by the player; the others can. What this phone has opened ("seen") and cleared
// is kept here, per app, in localStorage. Pure: no bridge, no network. The bell is components/NotificationsBell.tsx.

// "testers" (2026-12-07): the Tester status button. An app from before that update ignores a kind it doesn't know.
export type NoticeActionKind = "link" | "plans" | "connect" | "settings" | "signin" | "layout" | "testers";
export type NoticeAction = { kind: NoticeActionKind; label: string; url?: string };
/** `labels`: the button labels in order when a notification has 2 or 3 buttons (`label` stays the first one). */
export type NoticeTranslations = Record<string, { text: string; label?: string; labels?: string[] }>;
/** `action` is the first button (the only one older apps read); `actions` lists every button when there are 2 or 3. */
export type AppNote = { id: string; text: string; pinned: boolean; action?: NoticeAction; actions?: NoticeAction[]; translations?: NoticeTranslations };

const NOTICE_KINDS: NoticeActionKind[] = ["link", "plans", "connect", "settings", "signin", "layout", "testers"];
const MAX_BUTTONS = 3;
const MAX_NOTES = 20;
const MAX_REMEMBERED = 100;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The button, only if it is one we know; a link only if it is a plain https:// address (the server checks this
 *  too, this is the second lock). Anything else: no button, the text still shows. */
export function noticeAction(a: any): { action?: NoticeAction } {
  if (!a || typeof a !== "object" || !NOTICE_KINDS.includes(a.kind)) return {};
  const label = str(a.label, 30);
  if (!label) return {};
  if (a.kind !== "link") return { action: { kind: a.kind, label } };
  const url = typeof a.url === "string" ? a.url.trim() : "";
  try { if (new URL(url).protocol !== "https:") return {}; } catch { return {}; }
  return { action: { kind: "link", label, url: url.slice(0, 400) } };
}

/** The text in other languages (2.1): short plain strings per language code, anything else dropped. */
export function noticeTranslations(t: any): { translations?: NoticeTranslations } {
  if (!t || typeof t !== "object" || Array.isArray(t)) return {};
  const out: NoticeTranslations = {};
  for (const [code, v] of Object.entries(t).slice(0, 30)) {
    if (!/^[A-Za-z0-9-]{2,6}$/.test(code) || !v || typeof v !== "object") continue;
    const text = str((v as any).text, 800);
    if (!text) continue;
    const label = str((v as any).label, 30);
    const labels = Array.isArray((v as any).labels)
      ? (v as any).labels.slice(0, MAX_BUTTONS).map((l: unknown) => str(l, 30))
      : [];
    out[code] = { text, ...(label ? { label } : {}), ...(labels.some(Boolean) ? { labels } : {}) };
  }
  return Object.keys(out).length ? { translations: out } : {};
}

/** The buttons of one notification, up to three: the `actions` list when it has one, else the single `action`. */
export function noteButtons(n: Pick<AppNote, "action" | "actions">): NoticeAction[] {
  if (n.actions && n.actions.length) return n.actions.slice(0, MAX_BUTTONS);
  return n.action ? [n.action] : [];
}

/** The buttons from the server's list, each checked like a single one (the good ones, in order). */
function checkedButtons(list: any): NoticeAction[] {
  if (!Array.isArray(list)) return [];
  const out: NoticeAction[] = [];
  for (const a of list.slice(0, MAX_BUTTONS)) {
    const one = noticeAction(a).action;
    if (one) out.push(one);
  }
  return out;
}

/** The list from the server, cleaned: unknown fields dropped, duplicates removed, pinned first (as sent). */
export function sanitizeNotes(raw: any): AppNote[] {
  if (!Array.isArray(raw)) return [];
  const out: AppNote[] = [];
  const ids = new Set<string>();
  for (const n of raw) {
    if (!n || typeof n !== "object") continue;
    const id = str(n.id, 32), text = str(n.text, 800);
    if (!id || !text || ids.has(id)) continue;
    ids.add(id);
    // With a list of 2 or 3 buttons, the first is also `action` (older apps read only that one). One good button, or
    // none from the list, falls back to the single `action` field.
    const list = checkedButtons(n.actions);
    const first = list[0] ?? noticeAction(n.action).action;
    out.push({ id, text, pinned: n.pinned === true, ...(first ? { action: first } : {}), ...(list.length > 1 ? { actions: list } : {}), ...noticeTranslations(n.translations) });
    if (out.length >= MAX_NOTES) break;
  }
  return out.sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

/** One notification in the phone's language: exact code ("pt-BR"), then the base language ("pt"), else English. */
export function inLanguage(n: AppNote, lang: string): AppNote {
  const t = n.translations;
  if (!t || !lang) return n;
  const base = lang.split("-")[0].toLowerCase();
  const tr = t[lang] || t[base] || Object.entries(t).find(([k]) => k.split("-")[0].toLowerCase() === base)?.[1];
  if (!tr) return n;
  // Several buttons: label i comes from `labels[i]` (the first also from `label`), else the English one.
  const labelAt = (i: number, english: string) => (i === 0 ? tr.labels?.[0] || tr.label : tr.labels?.[i]) || english;
  const actions = n.actions?.map((a, i) => ({ ...a, label: labelAt(i, a.label) }));
  const first = actions ? actions[0] : n.action ? { ...n.action, label: labelAt(0, n.action.label) } : undefined;
  return { ...n, text: tr.text, ...(first ? { action: first } : {}), ...(actions ? { actions } : {}) };
}

// ── What this phone has opened and cleared, per app ─────────────────────────

function readIds(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(-MAX_REMEMBERED) : [];
  } catch { return []; }
}
function writeIds(key: string, ids: string[]) {
  try { localStorage.setItem(key, JSON.stringify(Array.from(new Set(ids)).slice(-MAX_REMEMBERED))); } catch { /* storage off */ }
}

export type NoteMemory = { seen: string[]; cleared: string[] };

/** prefix: "gp" for GamepadOS, "camos" for CamOS. */
export function readNoteMemory(prefix: string): NoteMemory {
  return { seen: readIds(`${prefix}_notes_seen`), cleared: readIds(`${prefix}_notes_cleared`) };
}
export function rememberSeen(prefix: string, ids: string[]): NoteMemory {
  writeIds(`${prefix}_notes_seen`, [...readIds(`${prefix}_notes_seen`), ...ids]);
  return readNoteMemory(prefix);
}
/** Pinned ones are never cleared, whatever the caller asks. */
export function rememberCleared(prefix: string, notes: AppNote[]): NoteMemory {
  const ids = notes.filter((n) => !n.pinned).map((n) => n.id);
  writeIds(`${prefix}_notes_cleared`, [...readIds(`${prefix}_notes_cleared`), ...ids]);
  return rememberSeen(prefix, ids);
}

/** What the bell shows: everything not cleared (a pinned one always), and how many are new. */
export function visibleNotes(notes: AppNote[], mem: NoteMemory): { list: AppNote[]; unread: number } {
  const cleared = new Set(mem.cleared), seen = new Set(mem.seen);
  const list = notes.filter((n) => n.pinned || !cleared.has(n.id));
  return { list, unread: list.filter((n) => !seen.has(n.id)).length };
}

// Home-screen banners (owner, 2026-12-09): a slider at the bottom of Home, switched on in the portal's App control
// (website/backend/banners.js). The server sends only the banners that are On and inside their time window:
//   { id, title?, text?, image? (full https address), action?, pinned, every: { mode: "open" } | { mode: "days", days },
//     translations? }
// Pinned: no close button. Otherwise the player can close it and it comes back the next time the app opens
// ("open") or after N days ("days"). Pure apart from localStorage: the slider is components/BannerSlider.tsx.

import { noticeAction, type NoticeAction } from "./notifications";

export type BannerEvery = { mode: "open" } | { mode: "days"; days: number };
export type AppBanner = {
  id: string; title: string; text: string; image: string; pinned: boolean; every: BannerEvery;
  action?: NoticeAction; translations?: Record<string, { title?: string; text?: string; label?: string }>;
};

const MAX_BANNERS = 6;
const KEY = "gp_banners_closed_v1";             // { id: closed-at ms } for "comes back after N days"
const DAY = 24 * 3600 * 1000;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanTranslations(t: any): AppBanner["translations"] | undefined {
  if (!t || typeof t !== "object" || Array.isArray(t)) return undefined;
  const out: NonNullable<AppBanner["translations"]> = {};
  for (const [code, v] of Object.entries(t).slice(0, 30)) {
    if (!/^[A-Za-z0-9-]{2,6}$/.test(code) || !v || typeof v !== "object") continue;
    const e = { title: str((v as any).title, 60), text: str((v as any).text, 160), label: str((v as any).label, 30) };
    if (e.title || e.text || e.label) out[code] = e;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The server's list, cleaned: a picture only from an https address, a banner needs something to show. */
export function sanitizeBanners(raw: any): AppBanner[] {
  if (!Array.isArray(raw)) return [];
  const out: AppBanner[] = [];
  const ids = new Set<string>();
  for (const b of raw) {
    if (!b || typeof b !== "object") continue;
    const id = str(b.id, 32);
    if (!id || ids.has(id)) continue;
    let image = str(b.image, 400);
    try { if (image && new URL(image).protocol !== "https:") image = ""; } catch { image = ""; }
    const title = str(b.title, 60), text = str(b.text, 160);
    if (!title && !text && !image) continue;
    ids.add(id);
    const days = Math.round(Number(b.every?.days));
    const every: BannerEvery = b.every?.mode === "days" && days >= 1 ? { mode: "days", days: Math.min(60, days) } : { mode: "open" };
    const tr = cleanTranslations(b.translations);
    out.push({ id, title, text, image, pinned: b.pinned === true, every, ...noticeAction(b.action), ...(tr ? { translations: tr } : {}) });
    if (out.length >= MAX_BANNERS) break;
  }
  return out;
}

/** One banner in the app's language: exact code, then the base language, else English. */
export function bannerInLanguage(b: AppBanner, lang: string): AppBanner {
  const t = b.translations;
  if (!t || !lang) return b;
  const base = lang.split("-")[0].toLowerCase();
  const tr = t[lang] || t[base] || Object.entries(t).find(([k]) => k.split("-")[0].toLowerCase() === base)?.[1];
  if (!tr) return b;
  return { ...b, title: b.title ? tr.title || b.title : "", text: b.text ? tr.text || b.text : "",
    ...(b.action ? { action: { ...b.action, label: tr.label || b.action.label } } : {}) };
}

// ── Closed banners ───────────────────────────────────────────────────────────
// "Comes back every time the app opens": remembered only until the app is closed (this page's memory).
// "Comes back after N days": the time it was closed, kept on the phone.
const closedThisRun = new Set<string>();

function readClosed(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

/** The banners to show now, in the server's order. */
export function visibleBanners(list: AppBanner[], now = Date.now()): AppBanner[] {
  const closed = readClosed();
  return list.filter((b) => {
    if (b.pinned) return true;
    if (closedThisRun.has(b.id)) return false;
    if (b.every.mode === "days") {
      const at = closed[b.id];
      if (typeof at === "number" && now - at < b.every.days * DAY) return false;
    }
    return true;
  });
}

/** The player closed a banner. Old entries (over 60 days) are dropped so the list stays small. */
export function closeBanner(b: AppBanner, now = Date.now()): void {
  if (b.pinned) return;
  closedThisRun.add(b.id);
  if (b.every.mode !== "days") return;
  const closed = readClosed();
  for (const [id, at] of Object.entries(closed)) if (typeof at !== "number" || now - at > 60 * DAY) delete closed[id];
  closed[b.id] = now;
  try { localStorage.setItem(KEY, JSON.stringify(closed)); } catch { /* storage off: it comes back next open */ }
}

/** Tests only. */
export function _resetBannersForTest(): void { closedThisRun.clear(); try { localStorage.removeItem(KEY); } catch { /* none */ } }

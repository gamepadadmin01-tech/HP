// What the server says this app should show: GET /api/app-config?app=<app>. One request for everything (notifications,
// banners, tests to invite to, the kill switch). The last answer is kept on the phone, so it works offline. Asked again
// every 5 minutes while the app is open and when it comes back to the front.
import { useSyncExternalStore } from "react";
import { API_ORIGIN } from "../app/api/account";
import { sanitizeNotes, type AppNote } from "../app/store/notifications";
import { sanitizeBanners, type AppBanner } from "../app/store/banners";
import { kit, recall, remember } from "./host";

export type OpenTest = {
  app: string; name: string; text: string; icon: string; premium: boolean; endsAt: string | null; group: boolean;
  translations?: Record<string, { text?: string }>;
};
export type ServerState = {
  notes: AppNote[]; banners: AppBanner[]; tests: OpenTest[];
  kill: { message: string; storeUrl: string } | null;
};
const EMPTY: ServerState = { notes: [], banners: [], tests: [], kill: null };
const EVERY_MS = 5 * 60 * 1000;
const FOCUS_THROTTLE_MS = 2 * 60 * 1000;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const https = (v: unknown) => { const s = text(v, 400); return s.startsWith("https://") ? s : ""; };

function tests(raw: unknown): OpenTest[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => x && typeof x === "object" && text(x.app, 30) && text(x.name, 40)).slice(0, 5).map((x) => ({
    app: text(x.app, 30), name: text(x.name, 40), text: text(x.text, 160), icon: https(x.icon), premium: x.premium === true,
    endsAt: Number.isNaN(Date.parse(x.endsAt)) ? null : x.endsAt, group: x.group === true,
    ...(x.translations && typeof x.translations === "object" ? { translations: x.translations } : {}),
  }));
}

/** The server's answer, cleaned: a field that is missing or odd becomes "nothing", never a crash. */
export function clean(raw: any): ServerState {
  const r = raw && typeof raw === "object" ? raw : {};
  const url = https(r.kill?.storeUrl);
  return { notes: sanitizeNotes(r.notifications), banners: sanitizeBanners(r.banners), tests: tests(r.tests),
    // No way to update = no lock: a screen with no way out would be worse than the old build.
    kill: r.kill?.killed === true && url ? { message: text(r.kill.message, 600), storeUrl: url } : null };
}

let state: ServerState = EMPTY;
let raw = "";
const listeners = new Set<() => void>();
function set(json: any) {
  const next = JSON.stringify([json?.notifications, json?.banners, json?.tests, json?.kill]);
  if (next === raw) return;                 // unchanged: nothing redraws
  raw = next; state = clean(json); listeners.forEach((f) => f());
}

let started = false, busy = false, last = 0;
export async function refreshServer(): Promise<void> {
  if (busy) return;
  busy = true; last = Date.now();
  const h = kit();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const q = new URLSearchParams({ app: h.app, channel: h.channel, tz: String(-new Date().getTimezoneOffset()) });
    if (h.versionCode > 0) q.set("versionCode", String(h.versionCode));
    const res = await fetch(`${API_ORIGIN}/api/app-config?${q}`, { cache: "no-store", signal: ctrl.signal });
    const json = res.ok ? await res.json() : null;
    if (!json || json.success !== true) return;                    // an error: keep what we had
    const keep = { notifications: json.notifications, banners: json.banners, tests: json.tests, kill: json.kill };
    remember("server", { code: h.versionCode, keep });
    set(keep);
  } catch { /* offline */ } finally { clearTimeout(timer); busy = false; }
}
function start() {
  if (started) return;
  started = true;
  const saved = recall<{ code?: number; keep?: any }>("server", {});
  // A kill is about ONE version: after an update the old answer must not lock the new build.
  if (saved.keep) set(saved.code === kit().versionCode ? saved.keep : { ...saved.keep, kill: null });
  void refreshServer();
  setInterval(() => { if (!document.hidden) void refreshServer(); }, EVERY_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > FOCUS_THROTTLE_MS) void refreshServer(); });
}

const subscribe = (fn: () => void) => { start(); listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useServer = (): ServerState => useSyncExternalStore(subscribe, () => state, () => EMPTY);

// The app kit: the parts every one of our apps shares (owner, 2026-12-22). README.md in this folder says how to add it.
//
// The kit never names an app. Everything it needs to know about the app it is running in is given once, at start-up:
export type KitHost = {
  /** This app's short id in the portal's app list ("camos"). The server answers for this app. */
  app: string;
  name: string;
  /** Where this build came from ("playstore", "direct", …) and its version. versionCode 0 = unknown: never killed. */
  channel: string; versionCode: number; version: string;
  /** The app's language, for the words staff write in the portal. The kit's own words go through `t`. */
  lang?: () => string;
  t?: (text: string, vars?: Record<string, string | number>) => string;
  session: () => { token: string; userId: string; email: string } | null;
  /** Call `fn` whenever someone signs in or out; returns "stop listening". */
  onSession: (fn: () => void) => () => void;
  signIn: () => void;
  openUrl: (url: string) => void;
};

let host: KitHost | null = null;
export function setupKit(h: KitHost): void { host = h; }
export function kit(): KitHost {
  if (!host) throw new Error("setupKit() has not been called");
  return host;
}

/** A sentence in the app's language (the app's own translator), {name} filled in. */
export function say(text: string, vars: Record<string, string | number> = {}): string {
  const t = kit().t;
  return t ? t(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Everything the kit remembers sits under one prefix. Storage can be refused: then it simply forgets.
export function remember(key: string, value: unknown): void {
  try { localStorage.setItem("kit_" + key, JSON.stringify(value)); } catch { /* storage off */ }
}
export function recall<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem("kit_" + key) || "null") as T) ?? fallback; } catch { return fallback; }
}

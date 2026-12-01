// CamOS's notifications list (owner, 2026-12-01): the same portal list as GamepadOS, only the ones ticked for
// CamOS (GET /api/app-config?app=camos). No install id is sent: CamOS players are not counted as GamepadOS
// players. The last answer is kept on the phone so the bell works offline; asked again every 5 minutes while
// the app is open and when it comes back to the front.
import { useEffect, useState } from "react";
import { API_ORIGIN } from "../app/api/account";
import { sanitizeNotes, type AppNote } from "../app/store/notifications";

const STORE_KEY = "camos_notes_v1";
const REFRESH_MS = 5 * 60 * 1000;
const FOCUS_THROTTLE_MS = 2 * 60 * 1000;

function load(): AppNote[] {
  try { return sanitizeNotes(JSON.parse(localStorage.getItem(STORE_KEY) || "[]")); } catch { return []; }
}

export function useNotes(): AppNote[] {
  const [notes, setNotes] = useState<AppNote[]>(load);
  useEffect(() => {
    let last = 0, busy = false, alive = true;
    const ask = async () => {
      if (busy) return;
      busy = true; last = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(`${API_ORIGIN}/api/app-config?app=camos&tz=${-new Date().getTimezoneOffset()}`,
          { cache: "no-store", signal: ctrl.signal });
        const json = res.ok ? await res.json() : null;
        if (!alive || !json || json.success !== true) return;   // offline or an error: keep what we had
        const next = sanitizeNotes(json.notifications);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* storage off */ }
        setNotes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      } catch { /* offline */ } finally { clearTimeout(timer); busy = false; }
    };
    void ask();
    const t = window.setInterval(() => { void ask(); }, REFRESH_MS);
    const front = () => { if (document.visibilityState === "visible" && Date.now() - last > FOCUS_THROTTLE_MS) void ask(); };
    document.addEventListener("visibilitychange", front);
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", front); };
  }, []);
  return notes;
}

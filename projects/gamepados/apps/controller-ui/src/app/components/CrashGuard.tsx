// The crash safety net (owner, 2026-12-07). Before this, any error while React was drawing a screen took the whole
// page down and the player saw only the app's plain background — a blank screen with no way out but to clear the
// app (the signed-in tester bug that day). Now such an error shows a calm "Something went wrong" page instead:
//
//   • "Reopen" reloads the page. Nothing saved is touched: layouts, settings and the sign-in all stay.
//   • If it crashes again within two minutes and someone is signed in, "Sign out and reopen" is offered as well.
//     Account data from the server is the most common thing that differs between one phone and the next, and
//     signing out (nothing else is removed) gets the player back in; they can sign in again at once.
//
// It is deliberately plain: inline styles, no animation library, no stores. Whatever crashed may be one of those,
// and the safety net must still draw. The last error is kept on the phone (gp_last_crash) for support.
// Used by both entries: GamepadOS (src/main.tsx) and CamOS (src/camos/main.tsx).

import React from "react";
import { t } from "../../kit/i18n";

const CRASH_KEY = "gp_last_crash";
const ACCOUNT_KEY = "gp_account";   // KEYS.account in store/storage.ts (read directly: the store may be what broke)
const REPEAT_MS = 2 * 60_000;

type Crash = { message: string; at: number; count: number };

function readCrash(): Crash | null {
  try { const c = JSON.parse(localStorage.getItem(CRASH_KEY) || "null"); return c && typeof c.at === "number" ? c : null; } catch { return null; }
}

/** Remember this crash; returns how many happened back to back (each within two minutes of the one before). */
export function recordCrash(message: string, now = Date.now()): number {
  const prev = readCrash();
  const count = prev && now - prev.at < REPEAT_MS ? prev.count + 1 : 1;
  try { localStorage.setItem(CRASH_KEY, JSON.stringify({ message: String(message).slice(0, 500), at: now, count })); } catch { /* full or off */ }
  return count;
}

function signedIn(): boolean {
  try { return !!localStorage.getItem(ACCOUNT_KEY); } catch { return false; }
}

/** The translation, or the English if translating is itself what is broken. */
function say(en: string): string {
  try { return t(en) || en; } catch { return en; }
}

type State = { crashed: boolean; repeat: number };

export class CrashGuard extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { crashed: false, repeat: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error("[CrashGuard]", message, info?.componentStack);
    this.setState({ repeat: recordCrash(message) });
    // The phone side: let the splash go (it waits for the page) and leave a controller's landscape/full screen.
    try {
      const bridge = (window as any).AndroidBridge;
      bridge?.setScreenOrientation?.("portrait");
      bridge?.onUiReady?.();
    } catch { /* older phone side */ }
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    const offerSignOut = this.state.repeat >= 2 && signedIn();
    const reopen = () => { try { window.location.reload(); } catch { /* nothing else to do */ } };
    const signOutAndReopen = () => { try { localStorage.removeItem(ACCOUNT_KEY); } catch { /* ignore */ } reopen(); };
    const button: React.CSSProperties = {
      width: "100%", maxWidth: 320, height: 52, borderRadius: 26, font: "600 16px Inter, system-ui, sans-serif", cursor: "pointer",
    };
    return (
      <div role="alert" data-testid="crash-screen" style={{
        position: "fixed", inset: 0, zIndex: 2147483647, display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", gap: 14, padding: "32px 28px", textAlign: "center", background: "#1a1210", color: "#f6ede9",
        font: "400 15px/1.5 Inter, system-ui, sans-serif",
      }}>
        <div aria-hidden="true" style={{ width: 64, height: 64, borderRadius: 32, background: "#3d1e10", color: "#ee6630",
          display: "flex", alignItems: "center", justifyContent: "center", font: "700 30px Inter, system-ui, sans-serif" }}>!</div>
        <h1 style={{ margin: "6px 0 0", font: "600 22px Inter, system-ui, sans-serif" }}>{say("Something went wrong")}</h1>
        <p style={{ margin: 0, maxWidth: 340, color: "#b8a59d" }}>{say("The app hit a problem. Nothing you saved is lost.")}</p>
        {offerSignOut && <p style={{ margin: 0, maxWidth: 340, color: "#b8a59d" }}>{say("It happened again. Signing out and back in often fixes it.")}</p>}
        <div style={{ height: 8 }} />
        <button type="button" data-testid="crash-reopen" onClick={reopen}
          style={{ ...button, border: "none", background: "#ee6630", color: "#1a1210" }}>{say("Reopen")}</button>
        {offerSignOut && <button type="button" data-testid="crash-signout" onClick={signOutAndReopen}
          style={{ ...button, border: "1px solid #3f2e28", background: "transparent", color: "#f6ede9" }}>{say("Sign out and reopen")}</button>}
      </div>
    );
  }
}

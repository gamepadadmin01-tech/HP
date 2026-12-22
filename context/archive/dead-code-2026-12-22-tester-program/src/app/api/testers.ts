// ─── Tester program API ───────────────────────────────────────────────────────
//
// /api/testers/* on the GamepadOS server (website/backend/testers.js). Same transport and the same ApiError as the
// other api files. Three rules the server keeps and this file must not undo:
//   • a GUEST (no token) only ever hears "received" — never a status, so nobody can find out who is a tester;
//   • a signed-in account's own sign-in email is what links it to its tester row; the Google account used for the
//     Play test list (`playEmail`) may be a different address, and a non-Gmail account must give a Gmail;
//   • the 3 free days start only when the player taps Activate, once per account.

import { API_ORIGIN, apiFetch } from "./account";

/** none: no reward to offer · available: Added, 3 days not started · active/expired: started (ends at endsAt). */
export type TesterOffer = { state: "none" | "available" | "active" | "expired"; endsAt: string | null };
export type TesterStage = "none" | "waiting" | "added" | "activated";

export type TesterMe = {
  email: string;
  joined: boolean;
  status: string | null;
  stage: TesterStage;
  /** The Google account for the Play test list, when it differs from the sign-in email. */
  playEmail: string | null;
  activatedAt: string | null;
  offer: TesterOffer;
  /** End of the CamOS Premium reward (an ISO time) while an Added tester still has it. */
  premiumUntil: string | null;
  playLink: string | null;
};

const call = <T,>(path: string, token?: string, body?: unknown) =>
  apiFetch<T>(`${API_ORIGIN}/api/testers${path}`, { token, ...(body === undefined ? {} : { body }) });

/** The signed-in account's tester status. */
export function getTesterMe(token: string) {
  return call<{ success: true } & TesterMe>("/me", token);
}

/** Join with the signed-in account. `playEmail` is needed only when the account's own email is not a Gmail. */
export function joinSignedIn(token: string, playEmail?: string) {
  return call<{ success: true; joined: true; stage: TesterStage }>("/join", token, { source: "app", ...(playEmail ? { playEmail } : {}) });
}

/** Ask to join as a guest: a Gmail typed twice. The answer is always just "received". */
export function joinAsGuest(email: string, confirmEmail: string) {
  return call<{ success: true; received: true }>("/join", undefined, { source: "app", email, confirmEmail });
}

/** Start the 3 days of unlimited GamepadOS (once per account, only after being Added). */
export function activate(token: string) {
  return call<{ success: true; already?: boolean; offer: TesterOffer }>("/activate", token, {});
}

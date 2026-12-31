// ─── Buying a plan ────────────────────────────────────────────────────────────
//
// One provider — Razorpay, in the website and Uptodown builds (the Play build
// sells nothing since 2026-09-30) — and a hard rule underneath: **the client
// never grants anything**. A purchase here ends in a server call that verifies
// the payment independently, and the entitlement only exists once that call
// succeeds. Nothing in this file can make the app think it is Premium.
//
// The shape:
//
//   1. ask the server to create the order
//   2. hand off to the native sheet through the bridge
//   3. wait for `window.onPurchaseResult`
//   4. send the receipt back for verification
//   5. re-read the entitlement
//
// Step 4 is the one that matters. Steps 1–3 are just how the money moves.
//
// Why native sheets rather than Razorpay's checkout.js: the UI is served from
// appassets.androidplatform.net, so the web checkout would be running
// cross-origin inside a WebView, where its popup and redirect handling is
// exactly the part that breaks. The Android SDKs are the supported path.

import * as api from "../api/billing";
import { ApiError } from "../api/account";
import { getSession } from "./account";
import { refresh } from "./billing";
import {
  acknowledgePlayPurchase, canBuyWithPlay, getAppInfo, restorePlayPurchases, startPlayPurchase, startRazorpayCheckout,
} from "../platform/native";
import { clearBlock } from "./playtime";

/** What the native side posts back to `window.onPurchaseResult`. */
type NativeResult =
  | { status: "ok"; provider: "razorpay"; razorpay_payment_id: string; razorpay_order_id?: string;
      razorpay_subscription_id?: string; razorpay_signature: string }
  | { status: "ok"; provider: "play"; purchaseToken: string; productId?: string; orderId?: string }
  | { status: "cancelled"; diag?: PlayDiag }
  | { status: "error"; message?: string; diag?: PlayDiag };
/** What Google Play told the app about a purchase that did not finish (playbilling BillingBridge.diag). */
type PlayDiag = { stage?: string; code?: string; subCode?: string; debug?: string; country?: string; ms?: number; productId?: string };

export type PurchaseOutcome = {
  ok: boolean;
  /** Set only when `ok`. */
  plan?: api.PlanCode;
  /** The user backed out. Not a failure — the caller should say nothing. */
  cancelled?: boolean;
  /** Set when `ok` is false and `cancelled` is not. Safe to show the user. */
  message?: string;
};

const CANCELLED: PurchaseOutcome = { ok: false, cancelled: true };

function failed(message: string): PurchaseOutcome {
  return { ok: false, cancelled: false, message };
}

// ─── The callback ─────────────────────────────────────────────────────────────
//
// A single pending waiter, deliberately. Two purchase sheets cannot be open at
// once, and queueing them would let a stale result settle the wrong purchase:
// a second tap releases the first (awaitResult).

let pending: ((r: NativeResult) => void) | null = null;

declare global {
  interface Window {
    onPurchaseResult?: (json: string) => void;
  }
}

function installCallback() {
  if (window.onPurchaseResult) return;
  window.onPurchaseResult = (json: string) => {
    let parsed: NativeResult;
    try {
      parsed = JSON.parse(json) as NativeResult;
    } catch {
      parsed = { status: "error", message: "The payment app sent something unreadable." };
    }
    const waiter = pending;
    pending = null;
    // No waiter: a late answer after the wait timed out. Nothing to settle here —
    // Razorpay's webhook credits the payment server-side regardless.
    if (!waiter) {
      // A Play purchase nobody is waiting for (finished while the app was closed, or handed back by
      // restore): forward it to the server all the same. Safe to repeat: a token is credited once.
      if (parsed.status === "ok" && parsed.provider === "play") void creditPlayPurchase(parsed.purchaseToken);
      return;
    }
    waiter(parsed);
  };
}

/** Resolve when the sheet answers, or after `timeoutMs` of silence. The timeout
 *  exists so a sheet that dies without a callback cannot leave the button
 *  spinning forever; it never cancels the payment, which is why the entitlement
 *  is re-read afterwards regardless. */
function awaitResult(timeoutMs = 10 * 60 * 1000): Promise<NativeResult> {
  installCallback();
  // Buy tapped on the other plan before Google's sheet covered the screen: the answer belongs to this tap now. The first
  // card stayed on "Opening..." until the player left the screen.
  const before = pending;
  pending = null;
  before?.({ status: "cancelled" });
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pending) {
        pending = null;
        resolve({ status: "error", message: "The payment screen didn't come back." });
      }
    }, timeoutMs);
    pending = (r) => {
      clearTimeout(timer);
      resolve(r);
    };
  });
}

// ─── Razorpay ─────────────────────────────────────────────────────────────────

let ordering = false;

async function buyWithRazorpay(plan: api.CataloguePlan): Promise<PurchaseOutcome> {
  const session = getSession();
  if (!session) return failed("Sign in to buy a plan.");

  // Until the sheet covers the screen the other plan can be tapped too: that opened two sheets, and both could be paid.
  // Only this short time is guarded; a sheet that dies without an answer must not block the next try.
  if (ordering) return failed("A purchase is already in progress.");
  ordering = true;
  let order: api.RazorpayOrder;
  try {
    order = await api.createRazorpayOrder(session.token, plan.code, plan.currency);
  } catch (e) {
    ordering = false;
    return failed(e instanceof ApiError ? e.message : "Could not start checkout.");
  }

  // Everything the sheet needs. The amount is echoed from the server's answer,
  // never recomputed here — Razorpay checks it against the order anyway, and a
  // mismatch would simply be rejected.
  const launched = startRazorpayCheckout({
    key: order.keyId,
    amount: order.amountMinor,
    currency: order.currency,
    name: "GamepadOS",
    description: plan.displayName,
    orderId: order.orderId,
    subscriptionId: order.subscriptionId,
    prefillEmail: session.user.email,
    prefillName: session.user.displayName,
  });
  setTimeout(() => { ordering = false; }, launched ? 1500 : 0);      // the sheet needs a moment to appear
  if (!launched) return failed("This build cannot take payments. Buy at gamepad.space instead.");

  const r = await awaitResult();
  if (r.status === "cancelled") return CANCELLED;
  if (r.status === "error") return failed(r.message || "The payment was not completed.");
  if (r.provider !== "razorpay") return failed("The payment app answered unexpectedly.");

  try {
    const out = await api.verifyRazorpay(session.token, plan.code, {
      razorpay_payment_id: r.razorpay_payment_id,
      razorpay_order_id: r.razorpay_order_id,
      razorpay_subscription_id: r.razorpay_subscription_id,
      razorpay_signature: r.razorpay_signature,
    });
    await refresh();
    // Someone who just bought their way out of a lockout should not have to
    // back out of the controller and come in again.
    clearBlock();
    return { ok: true, plan: out.plan };
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : "Payment could not be verified.";
    // The money may already be gone: the webhook settles this even if the
    // client call never lands, so do not tell the user they were not charged.
    return failed(`${msg} If you were charged, it will appear within a few minutes.`);
  }
}

// ─── Google Play ──────────────────────────────────────────────────────────────

/** Hand a purchase token to the server, which checks it with Google. Never throws. */
async function creditPlayPurchase(purchaseToken: string): Promise<PurchaseOutcome> {
  const session = getSession();
  if (!session) return failed("Sign in to finish this purchase.");
  try {
    const out = await api.verifyGoogle(session.token, purchaseToken);
    if (out.pending) return failed(out.message || "Your payment is still being processed. It will appear once it completes.");
    // The server acknowledges with Google itself; if it could not, ask Play from the phone as well.
    if (out.acknowledged === false) acknowledgePlayPurchase(purchaseToken);
    await refresh();
    clearBlock();
    return { ok: true, plan: out.plan };
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : "The purchase could not be confirmed.";
    // Google keeps the purchase, and the app asks again next time (restore), so nothing is lost.
    return failed(`${msg} If you were charged, it will appear within a few minutes.`);
  }
}

async function buyWithPlay(plan: api.CataloguePlan): Promise<PurchaseOutcome> {
  const session = getSession();
  if (!session) return failed("Sign in to buy a plan.");
  if (!plan.playProductId) return failed("That plan is not available on Google Play yet.");

  if (!startPlayPurchase(plan.playProductId, session.user.id)) {
    return failed("This version of the app cannot take payments. Update from Google Play.");
  }
  let r = await awaitResult();
  // The other plan, bought earlier and handed back just now (the plan screen asks for it when it opens): credit it as
  // always and keep waiting. It is not the answer to this tap, which would show a plan as bought that was not.
  while (r.status === "ok" && r.provider === "play" && r.productId && r.productId !== plan.playProductId) {
    void creditPlayPurchase(r.purchaseToken);
    r = await awaitResult();
  }
  if (r.status === "cancelled" || r.status === "error") reportPlayAttempt(r, plan.playProductId);
  if (r.status === "cancelled") return CANCELLED;
  if (r.status === "error") {
    // Play says this account already owns Lifetime (a purchase the server never confirmed, e.g. it was down or refused):
    // have Play hand it back so the server can confirm it now, instead of leaving the player stuck on "Buy".
    if (/already own/i.test(r.message || "")) restorePlayPurchases();
    return failed(r.message || "The payment was not completed.");
  }
  if (r.provider !== "play") return failed("The payment app answered unexpectedly.");
  return creditPlayPurchase(r.purchaseToken);
}

/** Tell the server why a Play purchase did not finish (owner, 2026-11-14: "we should know the reason behind Google
 *  Play"). Fire and forget: a report that cannot be sent changes nothing for the buyer. */
function reportPlayAttempt(r: { status: "cancelled" | "error"; message?: string; diag?: PlayDiag }, productId?: string) {
  const session = getSession();
  if (!session) return;
  const d = r.diag || {};
  const STAGES = ["setup", "query", "launch", "sheet", "pending", "timeout"] as const;
  const stage = (STAGES as readonly string[]).includes(d.stage || "") ? (d.stage as api.PlayAttempt["stage"])
    : r.status === "error" && /didn't come back/.test(r.message || "") ? "timeout" : "sheet";
  const cut = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : undefined);
  void api.reportPlayAttempt(session.token, {
    outcome: r.status, stage,
    code: cut(d.code, 40), subCode: cut(d.subCode, 60), debug: cut(d.debug, 300),
    message: r.status === "error" ? cut(r.message, 300) : undefined,
    country: cut(d.country, 8), ms: typeof d.ms === "number" ? Math.max(0, Math.min(3600000, Math.round(d.ms))) : undefined,
    productId: cut(d.productId || productId, 64), appVersion: cut(getAppInfo().version, 32),
  }).catch(() => {});
}

/** On opening the plan screen: ask Play for purchases made while the app was closed, so a paid-for
 *  Lifetime always arrives. Does nothing outside a Play build with billing, or when signed out. */
export function syncPlayPurchases(): void {
  if (getAppInfo().channel !== "playstore" || !canBuyWithPlay() || !getSession()) return;
  installCallback();   // the answer must have somewhere to land: without this a fresh start drops the restored purchase
  restorePlayPurchases();
}

// ─── Entry point ──────────────────────────────────────────────────────────────

let busy = false;

/**
 * Buy `plan`. Routes by the build's own distribution channel: Razorpay in the
 * website and Uptodown builds, nothing anywhere else.
 *
 * The caller is still responsible for only showing a button when the SERVER
 * said the channel is purchasable. This function refuses anything else as a
 * backstop, not as the gate.
 */
export async function purchase(plan: api.CataloguePlan): Promise<PurchaseOutcome> {
  // The Play build sells nothing (2026-09-30) — time comes from rewarded ads.
  // An older Play build (no Play Billing inside) sells nothing; a newer one buys through Google Play only.
  if (getAppInfo().channel === "playstore" && !canBuyWithPlay()) return failed("Nothing is sold in this version of the app.");
  if (busy) return failed("A purchase is already in progress.");
  if (!plan.purchasable) return failed("This build cannot sell plans.");

  busy = true;
  try {
    const channel = getAppInfo().channel || "direct";
    const session = getSession();
    if (!session) return failed("Sign in to buy a plan.");

    // Google Play requires its own billing for digital goods, so the Play build buys through Google
    // Play and nothing else (the Razorpay checkout is not in that build at all).
    // (An if/else on purpose: the build drops the whole else branch from the Play bundle, taking the
    // Razorpay code with it. A plain early return would leave that code in the bundle, unused.)
    if (__PLAY__) {
      return buyWithPlay(plan);
    } else {
      if (channel === "playstore") return failed("Plans cannot be bought in this version of the app.");

      // Razorpay: the website build, and Uptodown since 2026-09-30 (owner's
      // decision — its build now carries the same checkout, see build.gradle.kts).
      if (channel === "direct" || channel === "uptodown") return buyWithRazorpay(plan);

      // amazonstore, aptoide, indusstore, apkpure — the store's own billing is
      // mandatory (or unconfirmed), so there is nothing to launch and nothing to link.
      return failed("Plans cannot be bought in this version of the app.");
    }
  } finally {
    busy = false;
  }
}

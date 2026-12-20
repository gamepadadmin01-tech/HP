// ─── The subscription zone ────────────────────────────────────────────────────
//
// What plan you are on, how much of today is left, and how to change it.
//
// The copy leads with the free hour as a TRIAL rather than as a restriction —
// "30 free minutes to start" is the offer; "you have 42m left" is the status. A
// panel that opens with what the user cannot do reads as a paywall even to
// someone who was never going to hit the limit.
//
// Two gates decide whether any price or button appears at all, and BOTH must
// agree:
//
//   • the server's `purchasable` flag for this build's channel — amazonstore,
//     aptoide, uptodown, indusstore and apkpure mandate the store's own billing,
//     and even a "manage your plan at gamepad.space" link is a policy breach
//     there, so those builds get status and nothing else;
//   • `priceFromStore`, set on the playstore flavour, where Play Console holds
//     the authoritative price and rendering our own number beside a Play SKU is
//     a violation in its own right.
//
// Neither is second-guessed locally. If the server says no, this renders status.

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Infinity as InfinityIcon, Clock, Ticket, RefreshCw, Check } from "lucide-react";
import type { CataloguePlan, PlanCode } from "../api/billing";
import {
  getBillingState, onBillingChange, refresh, redeemPromo,
  formatDuration, formatPrice, formatResetsAt,
} from "../store/billing";
import { purchase, syncPlayPurchases } from "../store/purchase";
import { getPlayPrice, getPlayPricesVersion, onPlayPricesChange, requestPlayPrices } from "../store/playPrices";
import { localUsedSeconds } from "../store/playtime";
import { FADE, still } from "../motion";
import { FreeCard, FreeDivider, freePlayAvailable } from "./FreePlay";
import { getAppConfig, onAppConfigChange, ruleWords } from "../store/appConfig";
import { openUrl } from "../platform/native";

const ACCENT = "var(--calm-accent, #abc8db)";
const MUTED = "var(--calm-muted, #a6b0b3)";
const DANGER = "var(--calm-error, #ffaba6)";
const GOOD = "var(--calm-good, #a7cfb6)";

/** Fallback labels for the plan the user is ON. `/billing/me` answers with a
 *  code, not a name; the catalogue carries the real display name and wins when
 *  it has loaded. */
const PLAN_LABEL: Record<PlanCode, string> = {
  FREE: "Free",
  THREE_DAY: "3-Day Pass",
  QUARTERLY: "Quarterly",
  LIFETIME: "Lifetime",
  CAMOS_LIFETIME: "CamOS Premium",
  PACK_LIFETIME: "The Pack",
};

/**
 * Ordering of the plans, worst to best. Only used to decide what counts as an
 * UPGRADE — see `offers` below. Anything at or below the user's current rank is
 * never offered, so a Lifetime holder is shown no purchase rail at all.
 *
 * Keep this in step with PlanCode. A new code missing from here falls back to
 * rank 0, which means it is treated as the lowest tier and simply never shown as
 * an upgrade — the safe direction to fail, since the alternative is offering an
 * existing customer a downgrade.
 */
const PLAN_RANK: Record<PlanCode, number> = {
  FREE: 0,
  THREE_DAY: 1,
  QUARTERLY: 2,
  LIFETIME: 3,
  CAMOS_LIFETIME: 3,   // a CamOS-only plan: never offered or shown by the GamepadOS panel
  PACK_LIFETIME: 4,
};

/** What each plan actually gives, in the terms the buyer is deciding in. */
function planBullets(p: CataloguePlan): string[] {
  const out: string[] = [];
  if (p.unlimited) out.push("Unlimited playtime");
  else if (p.dailySeconds) out.push(`${Math.round(p.dailySeconds / 3600)} hours a day`);
  if (p.durationHours) out.push(`Lasts ${p.durationHours} hours`);
  else if (p.durationMonths) out.push(`Lasts ${p.durationMonths} months`);
  else if (p.code === "LIFETIME" || p.code === "PACK_LIFETIME") out.push("Yours forever");
  if (p.code === "PACK_LIFETIME") out.push("Every app: GamepadOS, CamOS and every future app");
  return out;
}

/** Drawn INSIDE the Account card (signed in), so its blocks have no outer frame of their own and the code box
 *  starts folded away. */
export function PlanPanel() {
  const state = useSyncExternalStore(onBillingChange, getBillingState, getBillingState);
  useSyncExternalStore(onAppConfigChange, getAppConfig, getAppConfig);   // the time rules can change
  const words = ruleWords();

  // One read on mount. The panel is not on the input path, so a network call
  // here costs nothing that matters.
  useEffect(() => { void refresh(); syncPlayPurchases(); }, []);

  const ent = state.entitlement;

  if (state.status === "loading" && !ent) {
    return (
      <InCardSection title="Your plan">
        <InCardPanel>
          <div className="p-4 flex items-center gap-3">
            <RefreshCw size={16} className="animate-spin" style={{ color: MUTED }} />
            <span className="text-sm" style={{ color: MUTED }}>Checking your plan…</span>
          </div>
        </InCardPanel>
      </InCardSection>
    );
  }

  if (state.status === "error" && !ent) {
    return (
      <InCardSection title="Your plan">
        <InCardPanel>
          <div className="p-4">
            <p className="text-sm font-medium" style={{ color: DANGER }}>{state.message}</p>
            <button onClick={() => void refresh()}
              className="mt-3 px-3 py-2 rounded-lg text-xs font-semibold"
              style={{ background: "rgba(255,104,38,0.12)", color: ACCENT }}>
              Try again
            </button>
          </div>
        </InCardPanel>
      </InCardSection>
    );
  }

  if (!ent) return null;

  const catalogue = state.catalogue;
  // Show what is ENFORCED, not what the server last heard about.
  //
  // The playtime clock bills max(local, server) so that clearing app data
  // cannot restore a spent quota. This panel used to render the server's
  // usedSeconds alone, which is lower than the effective figure for as long as
  // the device has un-synced time — up to a whole heartbeat in normal play, and
  // indefinitely after playing offline. The result was an Account tab promising
  // minutes that the controller then refused to hand over.
  const serverUsed = ent.today.usedSeconds;
  const deviceUsed = localUsedSeconds(ent.resetsAt);
  const usedSeconds = Math.max(serverUsed, deviceUsed);
  const limitSeconds = ent.today.limitSeconds;
  const remainingSeconds = ent.unlimited || limitSeconds === null
    ? null
    : Math.max(0, limitSeconds - usedSeconds);
  // Ad time (1.4.6): banked, never expires, spent once the free time is gone.
  // "Out of time" means BOTH are gone; free time gone with a bank left is just
  // playing from the bank.
  //
  // Since 2026-09-30 FREE has no daily time at all (limitSeconds 0): the bank --
  // the one-time 30 minutes plus ads -- is everything. The server's
  // remainingSeconds already includes it; take off whatever this phone has
  // counted that the server has not heard about yet.
  const noDaily = limitSeconds === 0;
  const bankSeconds = ent.unlimited ? 0 : ent.adTime?.bankSeconds ?? 0;
  const serverLeft = ent.today.remainingSeconds;
  const totalLeft = typeof serverLeft === "number"
    ? Math.max(0, serverLeft - Math.max(0, deviceUsed - serverUsed))
    : (remainingSeconds ?? 0) + bankSeconds;
  const freeGone = !noDaily && remainingSeconds !== null && remainingSeconds <= 0;
  const exhausted = totalLeft <= 0;

  // A granted entitlement borrows a plan's POLICY, not its identity. The launch
  // bonus is 24h of unlimited built on the 3-Day Pass policy, and calling it
  // "3-Day Pass" would tell the user they own something they never bought — and
  // that expires two days earlier than the name implies. Anything granted is
  // described by what it does instead.
  const isGift = ent.source === "PROMO" || ent.source === "MANUAL";
  const name = isGift
    ? (ent.unlimited ? "Unlimited" : PLAN_LABEL[ent.plan] || ent.plan)
    : ent.pack ? PLAN_LABEL.PACK_LIFETIME
    : (catalogue?.plans.find((p) => p.code === ent.plan)?.displayName
        || PLAN_LABEL[ent.plan] || ent.plan);

  // The upgrade rail is offered only for plans that are actually a step UP from
  // where the user already is, so a Lifetime holder is never shown a way to buy
  // something worse.
  //
  // That was the stated intent, but the filter only excluded the user's CURRENT
  // plan — so someone on Lifetime was still shown Three-Day and Quarterly, i.e.
  // invited to pay again for strictly less than they already own. Ranking the
  // codes is what actually implements the comment: Lifetime outranks everything,
  // so `offers` comes back empty and the whole disclosure below is hidden.
  //
  // `unlimited` covers the gift/promo path (source PROMO or MANUAL), where the
  // plan code can still be a lower tier while the entitlement is effectively
  // uncapped — those users must not be sold a "limit" they do not have either.
  //
  // The Pack (every app) is the one exception to "unlimited sees nothing": a Lifetime owner (App only) or a gifted
  // unlimited account may still buy it. A Pack owner is offered nothing. The server reports a Pack owner's plan as
  // LIFETIME for older builds, so ownership comes from `ent.pack`, never from the plan code.
  const currentRank = ent.pack ? PLAN_RANK.PACK_LIFETIME : (PLAN_RANK[ent.plan] ?? 0);
  const offers = (catalogue?.purchasable && !ent.pack ? catalogue.plans : [])
    .filter(
      (p) =>
        p.code !== "FREE" &&
        p.purchasable &&
        (!ent.unlimited || p.code === "PACK_LIFETIME") &&
        (PLAN_RANK[p.code] ?? 0) > currentRank
    );
  // Outside India (2026-11-15): Lifetime is bought on Google Play for now, so that card stands in for the plans.
  const onPlay = !!catalogue?.buyOnGooglePlay && !ent.pack;

  return (
    <>
      <InCardSection title="Your plan">
        <InCardPanel>
          {/* ── What you have ── */}
          <div className="flex items-center gap-3 p-4">
            <div className="p-2.5 rounded-xl"
              style={{
                background: ent.unlimited ? "rgba(95,191,143,0.10)" : "rgba(255,104,38,0.10)",
                color: ent.unlimited ? GOOD : ACCENT,
              }}>
              {ent.unlimited ? <InfinityIcon size={18} /> : <Clock size={18} />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold calm-ink">{name}</p>
              <p className="text-xs mt-0.5" style={{ color: MUTED }}>
                {ent.unlimited
                  ? (ent.endsAt
                      ? `${isGift ? "Gift · unlimited until" : "Unlimited until"} ${formatDate(ent.endsAt)}`
                      : "Unlimited playtime")
                  : noDaily
                    ? `${words.welcome} free to start, then ${words.reward} more per ad`
                    : `${formatDuration(ent.today.limitSeconds || 0)} a day`}
              </p>
            </div>
            <button onClick={() => void refresh()} aria-label="Refresh plan"
              className="p-2 rounded-lg" style={{ color: MUTED }}>
              <RefreshCw size={14} className={state.status === "loading" ? "animate-spin" : ""} />
            </button>
          </div>

          {/* ── Today ── Only for a capped plan: an unlimited plan has no
              meaningful meter, and drawing an empty one implies a limit. */}
          {!ent.unlimited && ent.today.limitSeconds !== null && (
            <div className="p-4">
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xs font-semibold" style={{ color: MUTED }}>{noDaily ? "Play time" : "Today"}</span>
                <span className="text-sm font-bold tabular-nums"
                  style={{ fontFamily: "system-ui, sans-serif", color: exhausted ? DANGER : "var(--calm-ink, #f0f2ed)" }}>
                  {formatDuration(totalLeft)} left
                </span>
              </div>
              {/* A bar needs a daily limit to be a fraction of; the bank has none. */}
              {!noDaily && <Meter
                used={usedSeconds}
                limit={limitSeconds}
                exhausted={exhausted}
              />}
              <p className="text-xs mt-2" style={{ color: exhausted ? DANGER : MUTED }}>
                {exhausted
                  ? `You're out of play time — watch an ad for ${words.reward} more.`
                  : noDaily
                    ? `Your time never expires. Ads are available when your play time is below ${words.cap}.`
                  : freeGone
                    ? `Today's free time is used — playing from your ad time. ${formatResetsAt(ent.resetsAt)}`
                    : formatResetsAt(ent.resetsAt)}
              </p>
            </div>
          )}
        </InCardPanel>
      </InCardSection>

      {/* ── The plans: the one big choice, shown open (owner, 2026-10-26: plans are the point of
          this page; they used to sit behind a collapsed row). Absent where the channel forbids it
          and for anyone already unlimited. ── */}
      {offers.length > 0 && (
        <PlansHero
          title={ent.plan === "FREE" ? "Play without the limit" : ent.unlimited ? "Every app, once" : "Change plan"}
          offers={offers}
        />
      )}
      {onPlay && (
        <InCardSection title="Play without the limit">
          <GooglePlayCard url={catalogue?.playStoreUrl} />
        </InCardSection>
      )}

      {/* ── Then free: one card with the ads message and the ad button. ── */}
      {!ent.unlimited && freePlayAvailable() && <>
        {(offers.length > 0 || onPlay) && <FreeDivider />}
        <FreeCard />
      </>}

      {ent.plan !== "LIFETIME" && <PromoFold />}

    </>
  );
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

/** The plans, open: the biggest thing on the page after the player's own status. */
function PlansHero({ title, offers }: { title: string; offers: CataloguePlan[] }) {
  const words = ruleWords();
  // Google bills a Play purchase (and handles tax and refunds), so the website's GST / refund line is wrong there.
  const viaPlay = offers.some((p) => p.priceFromStore);
  return (
    <InCardSection title={title}>
      <div className="space-y-2.5">
        {/* Two plans sit side by side (2.2.0, owner 2026-12-15: "the plans page is very long"). */}
        <div className={offers.length === 2 ? "calm-plan-duo" : "space-y-2.5"}>
          {offers.map((p) => <PlanCard key={p.code} plan={p} />)}
        </div>
        <p className="text-xs leading-relaxed px-1" style={{ color: MUTED }}>
          {viaPlay
            ? "Paid once through Google Play. Unlimited play starts right away and never expires."
            : <>Prices include GST. Access starts immediately, so purchases are final
              and non-refundable — try your free {words.welcome} first.</>}
        </p>
      </div>
    </InCardSection>
  );
}

/** Lifetime for a player outside India (owner, 2026-11-15). Razorpay takes Indian payments only for now, so
 *  instead of a dollar price that would fail, this sends the player to GamepadOS on Google Play. A Play purchase
 *  belongs to the account, so it works on every phone they sign in on. This build and the Play one share the app
 *  id but not the signature, so Google Play may ask to remove this copy first. */
export function GooglePlayCard({ url, guest = false }: { url?: string; guest?: boolean }) {
  return (
    <motion.div className="console-plan-card" data-plan="LIFETIME" data-testid="plan-google-play-card"
      initial={{ opacity: 0, transform: still("translateY(12px)") }} animate={{ opacity: 1, transform: still("translateY(0px)"), transitionEnd: { transform: "none" } }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
      <p className="text-sm font-bold calm-ink">Lifetime</p>
      <ul className="mt-1.5 space-y-0.5">
        {["Unlimited playtime", "Yours forever"].map((b) => (
          <li key={b} className="text-xs" style={{ color: MUTED }}><Check size={12} aria-hidden="true" />{b}</li>
        ))}
      </ul>
      <p className="text-xs mt-2.5 leading-relaxed" style={{ color: MUTED }}>
        Payments from outside India are made on Google Play for now. Get GamepadOS from Google Play,
        {guest ? " sign in" : " sign in with this same account"} and buy Lifetime or the Pack there. It then works on every
        phone you sign in on. If Google Play can't install it, remove this copy first.
      </p>
      <button
        data-testid="google-play-button"
        onClick={() => openUrl(url || "https://play.google.com/store/apps/details?id=com.gamepad.client")}
        className="console-plan-buy mt-3 w-full py-3 rounded-xl text-sm font-semibold transition-colors"
        style={{ background: "rgba(255,104,38,0.14)", border: "1px solid rgba(255,104,38,0.35)", color: ACCENT }}>
        Get it on Google Play
      </button>
    </motion.div>
  );
}

/** The quota bar. Turns red only when the time is actually gone: a bar that
 *  warns at 80% reads as a problem while the user still has twelve minutes. */
function Meter({ used, limit, exhausted }: { used: number; limit: number; exhausted: boolean }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--calm-soft, #292f31)" }}>
      {/* scaleX, not width. Width is a layout property, so animating it reflows
          the row on every frame; a transform is composited and costs nothing.
          The bar is full-width and scaled down from the left edge, which looks
          identical and animates on the GPU. */}
      <div
        className="h-full w-full rounded-full"
        style={{
          background: exhausted ? DANGER : ACCENT,
          transform: `scaleX(${pct / 100})`,
          transformOrigin: "left center",
          transition: "transform 400ms ease-out, background 200ms ease",
          willChange: "transform",
        }}
      />
    </div>
  );
}

export function PlanCard({ plan, onChoose }: { plan: CataloguePlan; onChoose?: (plan: CataloguePlan) => void }) {
  useSyncExternalStore(onPlayPricesChange, getPlayPricesVersion, getPlayPricesVersion);
  useEffect(() => { if (__PLAY__) requestPlayPrices([plan.playProductId]); }, [plan.playProductId]);
  // The price to show: on Play, only the price Google Play itself reports (the one set in Play Console);
  // everywhere else, ours (rupees in India, dollars elsewhere).
  const price = __PLAY__ ? getPlayPrice(plan.playProductId) : formatPrice(plan.priceMinor, plan.currency);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);

  async function buy() {
    if (onChoose) { onChoose(plan); return; }
    setBusy(true);
    setMsg("");
    const out = await purchase(plan);
    setBusy(false);
    if (out.ok) {
      setDone(true);
      return;
    }
    // A cancellation is a decision, not a failure — saying nothing is the
    // correct amount to say about it.
    if (!out.cancelled) setMsg(out.message);
  }

  return (
    <motion.div className="console-plan-card" data-plan={plan.code} data-testid={`plan-${plan.code.toLowerCase()}-card`}
      data-featured={plan.code === "PACK_LIFETIME" ? "true" : undefined}
      style={plan.code === "PACK_LIFETIME" ? { borderColor: "rgba(255,104,38,0.45)" } : undefined}
      initial={{ opacity: 0, transform: still("translateY(12px)") }} whileInView={{ opacity: 1, transform: still("translateY(0px)"), transitionEnd: { transform: "none" } }} viewport={{ once: true, amount: .1 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold calm-ink">{plan.displayName}</p>
          <ul className="mt-1.5 space-y-0.5">
            {planBullets(plan).map((b) => (
              <li key={b} className="text-xs" style={{ color: MUTED }}><Check size={12} aria-hidden="true" />{b}</li>
            ))}
          </ul>
        </div>
        {/* On Play the price is Google Play's own (playPrices.ts), never a number of ours that could differ. */}
        {price ? (
          <p className="console-plan-price text-xl font-bold shrink-0" data-testid="plan-price"
            style={{ fontFamily: "system-ui, sans-serif", color: "var(--calm-ink, #f0f2ed)" }}>
            {price}
          </p>
        ) : (
          <p className="console-plan-price-note shrink-0" data-testid="plan-price-note">Price shown by<br />Google Play</p>
        )}
      </div>

      <button
        data-testid={`choose-${plan.code.toLowerCase()}-button`}
        onClick={() => void buy()}
        disabled={busy || done}
        className="console-plan-buy mt-3 w-full py-3 rounded-xl text-sm font-semibold transition-colors disabled:opacity-60"
        style={{
          background: done ? "rgba(95,191,143,0.14)" : "rgba(255,104,38,0.14)",
          border: `1px solid ${done ? "rgba(95,191,143,0.35)" : "rgba(255,104,38,0.35)"}`,
          color: done ? GOOD : ACCENT,
        }}>
        {done ? <span className="inline-flex items-center gap-1.5"><Check size={14} /> Active</span>
          : busy ? "Opening…"
          : plan.priceFromStore ? (price ? `Buy for ${price}` : "Buy with Google Play")
          : `Get ${plan.displayName}`}
      </button>

      <AnimatePresence>
        {msg && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE} className="text-xs mt-2 leading-relaxed" style={{ color: DANGER }}>
            {msg}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}


/** Promo redemption. Also the surface the admin portal's hand-granted free
 *  trials arrive through, which is why it is shown on every channel — a granted
 *  entitlement is not a purchase and no store objects to it. */
function PromoRow() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setMsg("");
    try {
      const plan = await redeemPromo(code);
      setOk(true);
      setMsg(`Done — you're on ${PLAN_LABEL[plan] || plan}.`);
      setCode("");
    } catch (err) {
      setOk(false);
      setMsg(err instanceof Error ? err.message : "That code could not be used.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="p-4">
      <div className="flex gap-2">
        <div className="calm-promo-field flex-1 flex items-center gap-2 px-3 rounded-lg"
          style={{ background: "var(--calm-soft, #292f31)", border: "1px solid var(--calm-line, #343c3f)" }}>
          <Ticket size={14} style={{ color: MUTED }} />
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label="Promo code" placeholder="Enter code"
            maxLength={40}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 bg-transparent py-2.5 text-sm calm-ink outline-none placeholder:text-white/25"
          />
        </div>
        <button type="submit" disabled={busy || !code.trim()}
          className="px-4 rounded-lg text-sm font-semibold disabled:opacity-40"
          style={{ background: "rgba(255,104,38,0.14)", border: "1px solid rgba(255,104,38,0.35)", color: ACCENT }}>
          {busy ? "…" : "Redeem"}
        </button>
      </div>
      <AnimatePresence>
        {msg && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE} className="text-xs mt-2" style={{ color: ok ? GOOD : DANGER }}>
            {msg}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}

// ─── Shells ───────────────────────────────────────────────────────────────────

/** "Have a code?" inside the Account card: one quiet line that opens the code box, so a rarely used field
 *  does not take a whole block of the page. */
function PromoFold() {
  const [open, setOpen] = useState(false);
  return (
    <div className="calm-incard-section">
      <button type="button" className="calm-promo-fold" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Ticket size={14} aria-hidden="true" /> Have a code?
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={FADE} style={{ overflow: "hidden" }}>
            <div className="calm-incard-panel"><PromoRow /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The blocks of the plan when it sits INSIDE the Account card: a small heading, no frame of its own. */
function InCardSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="calm-incard-section">
      <h3 className="calm-incard-title">{title}</h3>
      {children}
    </div>
  );
}

function InCardPanel({ children }: { children: React.ReactNode }) {
  return <div className="calm-incard-panel">{children}</div>;
}

function formatDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

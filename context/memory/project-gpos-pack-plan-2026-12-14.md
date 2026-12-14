---
name: project-gpos-pack-plan-2026-12-14
description: "Plan (owner 2026-12-14) to sell the Pack inside GamepadOS 2.2.0: Play one-time product gpos_pack (NOT a subscription), UI cards, entitlement edge cases, test matrix he runs today"
metadata:
  type: project
  updated: 2026-12-14
---

**Decision (owner, 2026-12-14):** the next GamepadOS version (2.2.0, code 77, with OSapp Server 2.4.0) sells the **Pack**
(every app, ₹29 / $0.99 — prices stay tiny, [[feedback-pricing-users-dont-pay]]) inside the app. He creates the product in
Play Console, we add it to the app, and he does all the testing **today**.

**"Lifetime subscription" = a one-time in-app product.** Play subscriptions always renew, so a lifetime plan must be a
*one-time product*. `BillingBridge.kt` already queries `ProductType.INAPP`, so a subscription would never be found.
Product id **`gpos_pack`** (already accepted by the server: `routes.googleplay.js:31` -> `PLAN.PACK_LIFETIME`).
`gpos_lifetime` (App only, ₹19/$0.50) stays as is. See [[project-payments-and-plans]].

**What exists already:** backend maps `gpos_pack`; `BillingBridge.startPlayPurchase(productId, accountId)` takes any id;
`playPrices.ts` / `onPlayPrices({productId: price})`; CamOS already shows two cards (`PlanCard`, `CamOSApp.tsx:1237`) —
copy that pattern. **What is missing:** the GamepadOS `PlanPanel.tsx` (Play build) has no Pack card and `playPrices.ts` /
`purchase.ts` don't carry `gpos_pack`.

**Plan**
1. *Owner, Play Console, first:* Monetize -> In-app products -> create `gpos_pack` (one-time, ₹29, $0.99, other countries
   auto-converted), set Active. Check `gpos_lifetime` is Active. Add his license-tester Gmail.
2. *Claude, app:* Pack card + "App only" card in the Play-build plan panel (hide "App only" once the account has the
   Pack); fetch Play prices for both ids; buy flow for `gpos_pack`; `purchase.ts` result handling; keep the non-Play
   bundle untouched unless he decides the website APK also sells the Pack (Razorpay, India only — ask).
3. *Claude, logic:* Pack bought in CamOS must unlock GamepadOS (server `apps`/`pack` flags, not `plan===LIFETIME` alone);
   App-only owner can still buy Pack (Play can't discount — accept); restore after reinstall covers both ids; pending
   (slow payment) purchases show "processing" not "unlocked"; refund/voided purchase revokes (check server route);
   ads/guest-quota hidden for Pack owners; old builds still read a Pack as LIFETIME.
4. *Claude, tests:* update `purchase-play.test.mjs`, `play-plans-dom.test.mjs`, page tests, tsc, `build:all` (copy both
   bundles — rule in CLAUDE.md), phone unit tests, server tests if the backend changes.
5. *Owner, today:* a build in the **internal testing** track (no Play review, so it can be tested the same day) installed
   from Play; matrix: new App-only buy, new Pack buy, App-only -> Pack, Pack bought in CamOS then open GamepadOS,
   uninstall/reinstall + restore, no internet, cancel the sheet, slow/pending test card, refund, sign-in with another
   account, abroad price display. Test purchases are marked `test:true` (excluded from revenue).
6. Then archive the release (CLAUDE.md rule 10) once Play approves.

**Open questions for him:** does the website APK / Uptodown build also sell the Pack through Razorpay? Is Pack the
default highlighted card? Anything to say in the in-app text ("Every app, once")?

**Progress 2026-12-14 (owner answered YES to both questions: website APK/Uptodown also sell the Pack via Razorpay, India only;
the Pack is the highlighted card).** Built, not yet pushed/uploaded:
- *Website repo (owner pushes):* `plans.js` ON_SALE_PLANS now `[LIFETIME, PACK_LIFETIME]`; `routes.js` lists the Pack only when
  the client asks `?pack=1` (older builds never see it); `seed.js` adds PACK_LIFETIME rows (INR 2900 / USD 99, playProductId
  `gpos_pack`) created at boot; `eligibility.js` — Pack sellable to anyone not owning it at list price (even a Lifetime owner,
  no credit), a Pack owner can buy nothing; `routes.razorpay.js` accepts PACK_LIFETIME and cancels renewals like Lifetime.
  Server tests: whole `npm test` passes (routes/admin/adtime/eligibility fixtures updated + new Pack cases).
- *App (controller-ui):* `PlanCode` gains PACK_LIFETIME; `getPlans` sends `&pack=1`; `PlanPanel` offers the Pack to FREE and to
  Lifetime/unlimited owners (an unlimited account used to be shown nothing), none to `ent.pack` owners (server still reports a
  Pack owner as plan LIFETIME for old builds, so `pack` is the truth); Pack card is `data-featured`; 3 new strings translated
  into the 19 languages. New tests: `plan-panel-pack-dom.test.mjs`, Pack cases in `purchase-play.test.mjs` / `play-plans-dom.test.mjs`.
- *Release candidate:* versionCode 77 / 2.2.0. The phone connection recorder is now opt-in (file `connection-log.on` in the app's
  external files dir) and the experimental steady 8 ms heartbeat is NOT in it (commit e880388 holds it; re-apply for the F1 retest).
- Refunds checked 2026-12-14: Play refunds/voided purchases are NOT automatic for any plan (by design, see routes.googleplay.js header); revoking is manual and plan-agnostic (`revokeEntitlement` in grant.js by source + externalRef), so a Pack refund is revoked the same way as Lifetime.

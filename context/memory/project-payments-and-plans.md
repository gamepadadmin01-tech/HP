---
name: project-payments-and-plans
description: "Plans and payments for GamepadOS + CamOS: one-time 'App only' (GamepadOS ₹29/$0.59, CamOS ₹19) and 'Pack' ₹39/$0.99; Google Play Billing; Razorpay India-only since 2026-11-15 (foreigners sent to Play); server plan codes; Play build shows only Play's price"
metadata:
  type: project
  updated: 2026-12-24
---

**Plans (owner 2026-11-29), all paid once:** each app has "App only" (GamepadOS ₹29 / $0.59, CamOS ₹19) and the "Pack"
(₹39 / $0.99, every app); live server checked 2026-12-23. Old GamepadOS Lifetime buyers keep **GamepadOS only** (not CamOS). Prices stay tiny on
purpose ([[feedback-pricing-users-dont-pay]]).

**Server (website backend):** plan codes `LIFETIME` (= GamepadOS only), `CAMOS_LIFETIME`, `PACK_LIFETIME`; each plan
lists its `apps`; `GET /api/billing/me` returns `apps {gamepados, camos}` + `pack` (Pack reported as `plan: LIFETIME` to
old GamepadOS builds). CamOS Premium = `apps.camos`, never `plan === LIFETIME`. Since 2026-12-16 it is named **CamOS Lifetime** everywhere: admin portal, CamOS app, the stored Plan.displayName (both live rows updated in Supabase) and seed.js. The code stays CAMOS_LIFETIME.
Play products: CamOS `camos_lifetime`, `camos_pack`; GamepadOS `gpos_lifetime`; `gpos_pack` is sold by the app from 2.2.0.
The Pack's price outside India is set by him, on the website and in Google Play (24 Dec): never change prices.

**Channels:** the Google Play build uses Play Billing and shows only Play's price (separate UI bundle `dist-play`, no
Razorpay). Website APK / Uptodown use **Razorpay** — **India only since 2026-11-15** (Individual account can't take
foreign cards). Abroad, `/api/billing/plans` returns `purchasable:false` + `buyOnGooglePlay:true`, and the app/site show
a "Lifetime on Google Play" card. When Razorpay approves international (needs Udyam → sole proprietorship), set
`RAZORPAY_INTERNATIONAL=on` in Railway; keep the Google Play card code.

**Google Play in the app (`BillingBridge.kt`, `store/purchase.ts`; fixed for code 86):** one connection for everybody who asks at once (else one plan's
price or "restore purchase" got lost); a price Play did not answer is asked again; a plan bought earlier that Play hands back is credited but is not the
answer to the plan just tapped; Buy on the second plan releases the first card. Left: Play never answering keeps "Opening..." up to 10 minutes.

**Test purchases:** Play tester purchases are marked `"test":true` in `Entitlement.meta`; exclude them and the tester
list ([[reference-tester-accounts-list]]) from revenue.

Related: [[reference-playtime-clock]], [[project-camos-status]], [[project-company-and-naming]].

**The Pack gets dearer as we add apps** (owner, 30 Dec 2026: "price increases as new apps are developed"); owners never pay again. Text is in
website branch main (`PACK_RISES` in `store/apps.mjs`), live since Website 2.3.0, 30 Dec. US price $0.99 on Play, confirmed by him 30 Dec.
A price change must be made in Google Play and on our server + website the same day. No test purchase of `gpos_pack` recorded yet.

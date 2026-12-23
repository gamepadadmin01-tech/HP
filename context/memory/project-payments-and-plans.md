---
name: project-payments-and-plans
description: "Plans and payments for GamepadOS + CamOS: one-time 'App only' (GamepadOS ₹29/$0.59, CamOS ₹19) and 'Pack' ₹39/$0.99; Google Play Billing; Razorpay India-only since 2026-11-15 (foreigners sent to Play); server plan codes; Play build shows only Play's price"
metadata:
  type: project
  updated: 2026-12-08
---

**Plans (owner 2026-11-29), all paid once:** each app has "App only" (GamepadOS ₹29 / $0.59, CamOS ₹19) and the "Pack"
(₹39 / $0.99, every app); live server checked 2026-12-23. Old GamepadOS Lifetime buyers keep **GamepadOS only** (not CamOS). Prices stay tiny on
purpose ([[feedback-pricing-users-dont-pay]]).

**Server (website backend):** plan codes `LIFETIME` (= GamepadOS only), `CAMOS_LIFETIME`, `PACK_LIFETIME`; each plan
lists its `apps`; `GET /api/billing/me` returns `apps {gamepados, camos}` + `pack` (Pack reported as `plan: LIFETIME` to
old GamepadOS builds). CamOS Premium = `apps.camos`, never `plan === LIFETIME`. Since 2026-12-16 it is named **CamOS Lifetime** everywhere: admin portal, CamOS app, the stored Plan.displayName (both live rows updated in Supabase) and seed.js. The code stays CAMOS_LIFETIME.
Play products: CamOS `camos_lifetime`, `camos_pack`; GamepadOS `gpos_lifetime`; `gpos_pack` is accepted by the server
but the GamepadOS app does not sell it yet.

**Channels:** the Google Play build uses Play Billing and shows only Play's price (separate UI bundle `dist-play`, no
Razorpay). Website APK / Uptodown use **Razorpay** — **India only since 2026-11-15** (Individual account can't take
foreign cards). Abroad, `/api/billing/plans` returns `purchasable:false` + `buyOnGooglePlay:true`, and the app/site show
a "Lifetime on Google Play" card. When Razorpay approves international (needs Udyam → sole proprietorship), set
`RAZORPAY_INTERNATIONAL=on` in Railway; keep the Google Play card code.

**Test purchases:** Play tester purchases are marked `"test":true` in `Entitlement.meta`; exclude them and the tester
list ([[reference-tester-accounts-list]]) from revenue.

Related: [[project-camos-status]], [[project-company-and-naming]].

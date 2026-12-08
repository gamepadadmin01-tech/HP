---
name: camos-payments-2026-11-26
description: "Payments = two one-time plans per app (App only ₹19/$0.50, Pack ₹29/$0.99 = every app); old GamepadOS Lifetime = GamepadOS only; Play products, server plan codes, what waits on the owner"
metadata:
  node_type: memory
  type: project
  originSessionId: 64e04cd2-3152-4441-b61d-d0dfabbe018d
  modified: 2026-11-29T15:23:34.581Z
---

Owner decisions: 2026-11-26 "same as GamepadOS" (Play Billing, shared account, AdMob "watch an ad → 45 min HD"); **2026-11-29: each app has two plans, both paid once — "App only" ₹19/$0.50 and the "Pack" ₹29/$0.99 (every app). People who already bought GamepadOS Lifetime keep GamepadOS ONLY (not CamOS).** CamOS reuses GamepadOS's upload key.

Server (website repo, commit 72d1e1b, needs the owner's push): plan codes LIFETIME = GamepadOS only, CAMOS_LIFETIME, PACK_LIFETIME (priority 110); every plan lists its `apps`; GET /api/billing/me adds `apps {gamepados, camos}` + `pack` (Pack reported as `plan: LIFETIME` for old GamepadOS builds). Play products: CamOS `camos_lifetime`, `camos_pack`; GamepadOS `gpos_lifetime` (plan table), `gpos_pack` (accepted by the server, but the GamepadOS app does not sell it yet — needs a GamepadOS update).

CamOS 1.0.0 (code 100) built + archived 2026-11-29 (releases/2026-11-29_CamOS-1.0.0_code100, tag camos-v1.0.0-code100) with Google TEST ad ids; Gamepad Server 2.2.0 installer archived (tag pc-server-v2.2.0) for launch day.

**Why:** owner's pricing and fairness decisions; prices tiny ([[feedback-users-dont-pay-price-low]]).
**How to apply:** CamOS Premium = `apps.camos`, never `plan === LIFETIME`. Show Google Play's prices only. Never live ad ids on his own phone ([[admob-invalid-traffic-2026-10]]). Account wording: [[account-naming-os-account-2026-11-29]]. Related: [[camos-heat-manager-2026-11-29]].

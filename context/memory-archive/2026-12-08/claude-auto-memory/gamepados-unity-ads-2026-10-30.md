---
name: gamepados-unity-ads-2026-10-30
description: "Unity Ads added to direct + uptodown builds (Play stays AdMob); ids, trust-the-phone claim route, 30-minute ad cap, test mode"
metadata:
  node_type: memory
  type: project
  originSessionId: af31f727-5489-4ad5-82a9-a25bbadde25a
  modified: 2026-10-30T15:02:49.516Z
---

AppLovin MAX refused new publishers (2026-10-30), so Akhil signed up to **Unity Ads** instead.

- Unity app: Game ID `800418226`, rewarded placement `BP_Rewarded_Android` (public ids, safe in code). Org core ID 13469993906256.
- **direct (website APK) and uptodown** play Unity ads; **playstore stays on AdMob**. `BuildConfig.AD_NETWORK` picks it. Code: `src/unityads/java/.../UnityRewarded.kt` (real), `src/nounity/java/...` (stub for playstore), branch in `src/ads/java/.../AdsBridge.kt`. SDK `com.unity3d.ads:unity-ads:4.16.6`.
- **No Unity server callback.** Unity only sends a signed S2S callback after Support enables it; Akhil chose not to wait ("give the control to unity"). Signed-in claims go through `POST /api/ads/unity/claim` (billing/routes.ads.js): phone sends a one-time nonce, server credits 30 min once, only under the cap. If cheating appears, ask Unity Support for S2S redeem callbacks (needs Game ID + callback URL, returns a secret; put it in Railway, never in chat) and add the HMAC route beside the claim route.
- **Ad cap is now 30 minutes** (was 1 hour), no per-day ad limit. Guest "Get free time" button keeps its own 6/day.
- Test mode: `UNITY_TEST_MODE` is true in debug and false in a live release build; Unity dashboard also has Settings > Test mode > "Override client test mode". Never click live ads on his own phone (Unity flags fraud like AdMob did).

**Why:** AdMob match rate was ~1% and the account had invalid-traffic limits; Unity gives a second source. Related: [[admob-invalid-traffic-2026-10]], [[feedback-users-dont-pay-price-low]], [[gamepados-open-play-switch-2026-10-24]].

**How to apply:** don't re-propose AppLovin; keep Play on AdMob unless he says otherwise; when touching the ad cap change server `adtime.js`, app defaults and `GuestQuota.kt` together.

**2026-10-31 update — per-network ads switch (built, committed, not pushed):** admin "App control" has two switches: Play Store build = AdMob (`adsSwitchAdmob`), website APK + Uptodown = Unity (`adsSwitchUnity`). Old single `adsSwitch` row is only a fallback. Accounts get open play only when BOTH are down; guests get the free-time button per build; other stores follow "any network down". No new APK needed. Plan: `projects/gamepados/docs/PLAN_per_network_ads_switch.md`.

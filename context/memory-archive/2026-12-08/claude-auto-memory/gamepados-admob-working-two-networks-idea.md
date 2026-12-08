---
name: gamepados-admob-working-two-networks-idea
description: "2026-11-08: Akhil says Google (AdMob) ads work now; idea to use AdMob for the small reward and Unity for the big reward in the Play build — feasible, not built"
metadata:
  node_type: memory
  type: project
  originSessionId: 4fcd7f55-0bf4-455d-bd8e-935db89de39f
  modified: 2026-11-08T09:42:10.722Z
---

On 2026-11-08 Akhil said **Google ads (AdMob) are working now** (after the invalid-traffic limit of Oct 2026, see [[admob-invalid-traffic-2026-10]]).

His idea: in the Google Play build keep **both** ad SDKs — AdMob for the **smaller** play-time reward, Unity for the **larger** one.

**What Claude found (not built yet):** the playstore flavour ALREADY bundles both SDKs (Unity added 2026-11-01, `src/unityads` in playstore's source sets); `AdsBridge.kt` picks one per build via `BuildConfig.AD_NETWORK` ("admob" for playstore, "unity" for direct/uptodown). Doing it per button needs: `showRewardedAd(userId, network)`, two ad buttons on the page, per-network reward sizes in `/api/app-config` + portal, and the server crediting by network (AdMob = signed SSV callback; Unity = `/api/ads/unity/claim`, trust-the-phone). Play allows several ad SDKs; both must be in the Data safety form; UMP consent already gates both. Alternative: AdMob mediation with the Unity adapter (one button, Google picks the higher payer, but no per-network reward).

**Status 2026-11-08: DRAFTED / parked by Akhil** ("the ads thing will be drafted for now"). Same day the compensation logic was reviewed: phone-side fault sorting (AdFailure.kt) is sound; a real server race was fixed (website 36756f3 — the 3-a-day limit now uses per-day reward slots `compensation:<user>:<day>:1..3`; a burst of 10 parallel reports used to pay 10×20 min). Needs a Railway deploy to take effect (he pushes the website repo).

**How to apply:** before building, ask him the reward sizes (e.g. AdMob +15 min, Unity +30 min) and whether caps differ; keep AdMob traffic modest given the Oct 2026 invalid-traffic episode. See [[gamepados-unity-ads-2026-10-30]].

**2026-11-09 — built a different version of this: a portal SWITCH for the Play build** (HP 98a0f47, website 438e670,
not pushed). Portal App control → "Google Play build · which ad network" → Use AdMob / Use Unity (Setting
`playAdNetwork`, PUT /api/admin/app-control/play-network). Play builds from 1.4.17 send `?switchable=1` to
/api/app-config and get `ads.network`; AdsBridge.setAdNetwork switches and remembers it. Older Play builds, the website
app and Uptodown are untouched (website + Uptodown always Unity). Never chosen = Play keeps its built-in Unity. Needs
a Play release (versionCode 71+) to take effect. The "small AdMob reward + big Unity reward" split is still not built.

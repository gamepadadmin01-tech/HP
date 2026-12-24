---
name: project-ads-setup
description: "Ads in GamepadOS/CamOS: Play build = AdMob with a portal switch to Unity (1.4.17+), website + Uptodown = Unity; 30-minute ad cap; strict rules after AdMob's Oct 2026 invalid-traffic limit (never tap own ads, test ads on own phone)"
metadata:
  type: project
  updated: 2026-12-24
---

**Networks per build (`BuildConfig.AD_NETWORK`, `AdsBridge.kt`):**
- **Google Play build:** AdMob by default (pub-5878015482565093, app com.gamepad.client, one rewarded unit). Since 1.4.17
  the portal can switch Play builds to **Unity**: App control → "Google Play build · which ad network" (Setting
  `playAdNetwork`; app asks `/api/app-config?switchable=1` and remembers `ads.network`). Both SDKs are bundled.
- **Auto-switch (backend/adAutoSwitch.js):** each India day starts on AdMob; it moves to Unity for the day when 5 DIFFERENT players in a row get no AdMob ad within 2 h (one phone tapping counts once; INVALID_REQUEST ignored; changed 2026-12-20 after one impatient player tapping 7× in 20 s switched everyone while AdMob served fine). Two bad days in a row = Unity until the owner presses Use AdMob. AdMob has no API for the "ad serving limited" status: only its website and email show it.
- **Built in 2.2.0 (since code 77, commit f6286f3; reaches players when 2.2.0 is live on Play):** Watch-an-ad cooldown, max one request per 20 s counted from the request (so no wait after a watched ad), countdown after a no-ad, 20→40→60 s.
- **Website APK (`direct`) and Uptodown:** Unity only — Game ID `800418226`, placement `BP_Rewarded_Android`
  (public ids). No Unity server callback: signed-in claims go through `POST /api/ads/unity/claim` (one-time nonce,
  credited once, under the cap). If cheating appears, ask Unity Support for S2S callbacks.
- **CamOS:** "watch an ad → 45 min HD". Play build = AdMob (CamOS AdMob app "Requires review — limited ad serving" until a public store is linked: AdMob → Apps → CamOS → Add store when Play goes public). Website build = Unity since 2026-12-15 (same game 800418226 / BP_Rewarded_Android as GamepadOS; `src/direct/CamUnity.kt`, stub in playstore; test mode unless live release).
- AppLovin MAX refused new publishers (2026-10-30) — don't re-propose it.

**Rules:** ad cap 30 minutes (change server `adtime.js`, app defaults and `GuestQuota.kt` together). **Never tap live
ads** on his or friends' phones; on his own phone use a test-ads build (`-PtestAds=true`) or an AdMob test device.
Don't make a second AdMob account. Tell Google only what is true.

**History:** AdMob limited serving 2026-10-23 (invalid traffic: 27% CTR, clicks concentrated in India); AdMob works
again since 2026-11-08. The coarse-location notice (Nov 2026) doesn't apply: classic `play-services-ads`, no location
permission — if the Next-Gen SDK or any location permission is ever added, disable location collection and update the
privacy policy + Data safety.

**Parked idea:** AdMob for a small reward + Unity for a big one in the same Play build ([[project-ideas-parked]]).

How the 30 minutes reach the player (phone holds them until the server confirms): [[reference-playtime-clock]].
Numbers (read 2026-12-24): in 6 of 323 ads Google's call came later than the phone's question (worst 248 s), 3 of 326 were never confirmed.

Related: [[project-server-switches]], [[feedback-pricing-users-dont-pay]].

---
name: admob-invalid-traffic-2026-10
description: "AdMob limited ad serving 2026-10-23 (invalid traffic); limit lifted ~10-26 but match rate still ~1%; findings, rules for testing, what to check"
metadata:
  node_type: memory
  type: project
  originSessionId: af31f727-5489-4ad5-82a9-a25bbadde25a
  modified: 2026-10-26T16:56:28.282Z
---

AdMob (pub-5878015482565093, app com.gamepad.client, one rewarded unit `…/2095058092`) limited ad serving on 2026-10-23. Policy centre said "No current issues" on 2026-10-26, but serving stayed near 0 (match rate ~1.4% that day vs 67% over the prior 28 days). Support case 00491061 was escalated to the policy team; a later "out of scope" reply from Mica was NOT a lift notice.

**Findings (AdMob Ads Activity, 7 days to 10-26):** 138 impressions, 37 clicks (27% CTR; normal 1-5%). India: 63 impressions, 31 clicks (49%). ~20 other countries: ~0 clicks. So the app itself does not cause clicks; they came from a group in India. Akhil says he watched only ~6 ads himself; open question is whether friends/classmates tapped ads, or a modded APK. Earnings are tiny (US$1.15 for the month), so the real cost is the free tier depending on ads.

**Rules:** never tap inside ads (Install / Learn more / end screen) on any own or friends' phone. Own phone: TESTADS build (`-PtestAds=true`, releases/mobile/1.4.12/…-TESTADS-own-phone-only.apk) or an AdMob test device (advertising ID added in AdMob > Settings > Test devices). Do not create a second AdMob account to get round the limit. Tell Google only what is true about who clicked.

**How to apply:** keep the portal Ads switch on "Ads are down" until AdMob match rate is back to ~30%+, then "Ads are working". Check AdMob Home daily; if still ~0-2% after 3 days, follow up in the Chaitanya thread with the day-by-day table. See [[gamepados-open-play-switch-2026-10-24]] for the switch.

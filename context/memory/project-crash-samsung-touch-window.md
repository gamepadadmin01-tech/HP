---
name: project-crash-samsung-touch-window
description: 2.2.0 and 2.2.1 crash on Samsung phones with a controller open (the fast-touch window); fixed in 2.2.2 code 91 (built 31 Dec 2026, not yet tried on any phone, not uploaded)
metadata:
  type: project
  updated: 2026-12-31
---

**Fault:** `TouchWindow.kt` (new in 2.2.0) is made by the "touch" thread. When the screen settings change (turning the phone is
the likely trigger) while it is up, Android updates it from the main thread and the app dies: `CalledFromWrongThreadException`, ViewRootImpl.updateConfiguration.
Play Console 28-30 Dec, code 87: 56 crashes, about 10 users. All 4 reports: Samsung only, 10 models, Android 13-17. Stock Android updates only the main window (source read). Only his POCO was tested.
2.2.1 (code 88, live on the website, not on Google Play) has the same file unchanged.

**Ratings:** two silent 1-star ratings on 28 and 29 Dec, a 3-star review on 30 Dec; Play rating 3.25 of 16. Link with the crash is likely, not proven.

**State 31 Dec:** 2.2.2 (**91**, not 89 or 90) keeps the window with 2.2.1's speed, never on Samsung, and never again on a phone that crashed with it once (`TouchWindowRules.kt`, his decision). 85 unit tests + release check pass; upload set in `releases/2026-12-31_GamepadOS-2.2.2_code91/UPLOAD-2.2.2`.
Turn test on his POCO passed 31 Dec 09:51 with code 90 (26 turns, fast touches on, no crash); 91 only adds the tilt rule.
He also felt more lag in ONE landscape side in 2.2.0 before release and said so on 31 Dec: cause unknown, `tools/phone-side-test.py` measures it (touch delay + Wi-Fi per side). Waits for: his play test, a Samsung test, his word "works". New release sequence: `docs/REGRESSION_CHECKLIST.md` D6 (turn the phone, Samsung, what was removed, 20 % rollout, day 1/2/7 checks); `tools/phone-turn-test.py`.
Server switch `touchWindow` in `/api/app-config` (Portal 2.2.5, 31 Dec 2026): false below GamepadOS code 90, true from 90 on (2.2.2 turns the layer off on Samsung by itself). Brake for everyone: `TOUCH_WINDOW_MIN_CODE = Infinity` in `website/backend/appcontrol.js`. The app reads it at start (needs internet) and uses it when a controller opens.
Portal: Samsung banner On + pinned, AI / Loopi / YouTube banners Off (not deleted). After 2.2.2 is live: turn that round.

**How to apply:** never upload code 88 to Google Play. Try every new touch or window idea on a Samsung first. `check-release.py` fails if the Samsung rule is missing.
Back to touches on the main thread = slower let-go after a pause (59 instead of 4 ms), see [[project-latency-sweep-2026-12-23]].

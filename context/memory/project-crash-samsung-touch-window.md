---
name: project-crash-samsung-touch-window
description: 2.2.0 and 2.2.1 crash on Samsung phones with a controller open (the fast-touch window); fixed in 2.2.2 code 93 (built + stress-tested on his POCO 31 Dec 2026, no real Samsung tried yet, not uploaded)
metadata:
  type: project
  updated: 2026-12-31
---

**Fault:** `TouchWindow.kt` (new in 2.2.0) is made by the "touch" thread. When the screen settings change (turning the phone is
the likely trigger) while it is up, Android updates it from the main thread and the app dies: `CalledFromWrongThreadException`, ViewRootImpl.updateConfiguration.
Play Console 28-30 Dec, code 87: 56 crashes, about 10 users. All 4 reports: Samsung only, 10 models, Android 13-17. Stock Android updates only the main window (source read). Only his POCO was tested.
2.2.1 (code 88, live on the website, not on Google Play) has the same file unchanged.

**Ratings:** two silent 1-star ratings on 28 and 29 Dec, a 3-star review on 30 Dec; Play rating 3.25 of 16. Link with the crash is likely, not proven.

**State 31 Dec, evening:** 2.2.2 **code 93** (not 88-92) keeps the window with 2.2.1's speed, never on Samsung, and never again on a phone that crashed with it once (`TouchWindowRules.kt`, his decision). Upload set: `releases/2026-12-31_GamepadOS-2.2.2_code93/UPLOAD-2.2.2`; that exact website APK is on his POCO.
93 = 92 + the rating pop-up only after 30 minutes of play with a PC answering, in every build, never when the connection just broke (his wish; `FeatureIntroOverlay.tsx`). New in 92 against 91: tilt bar empty while IDLE and rest from the first moment on a table; tilt axes and fixed screen side on tablets (`ScreenAxes`, manifest property, ends with targetSdk 37; an old saved middle is turned back once); a late ad never opens over a game; one Razorpay sheet per tap; a pending old Play purchase no longer answers for a new one; message instead of a crash when Android System WebView is missing; status bar gone again after Home and back on Android 10 and older; a Bluetooth gamepad no longer restarts the screen; USB tethering named ncm0; no socket storm without a network; ROTATE side remembered; ad wait 10 s instead of 20 (his wish; then 40 / 60).
Tested on the POCO with the real file: 5-minute endurance (59 rounds, memory flat), 30x leave/return, 41 quick turns, every control finger-to-packet, both sides 1 ms typical touch delay (224 touches each). Android 9 in BlueStacks: turns, resize, Home and back. 89 unit tests, 48 page tests, 2,700 random actions.
**Samsung path proven without a Samsung (31 Dec evening):** a throwaway build that says "samsung" (`test-builds/fake-samsung-20261231`) never makes the window; all controls finger-to-packet right, 20 leave/shade rounds, no crash. Not yet: a real Galaxy. Samsung's sign-in page ignores Claude's click on "Sign in with Google": he has to press it himself (account gamepadadmin01).
**Lag with the camera end on the RIGHT:** not in our app (same delay on both sides). Left over: his hand over the Wi-Fi antenna, or the touch panel; needs him holding the phone (`tools/phone-side-test.py`).
**Waits for:** his play test with the PC (scan the QR code again: a made-up PC is saved on his phone from the test), a real Samsung (he has none: Samsung Remote Test Lab, free, developer.samsung.com/remotetestlab, he signs in; first show the crash with 2.2.1, then 2.2.2), his word "works".
Left for 2.2.3: encryption greeting longer than 2.9 s, turns lost when USB debugging hands over to Wi-Fi, Unity ad time lost when offline, the clock hides on Home while reconnecting to a silent PC. New release sequence: `docs/REGRESSION_CHECKLIST.md` D6 and `tools/phone-tests/`.
Server switch `touchWindow` in `/api/app-config` (Portal 2.2.5, 31 Dec 2026): false below GamepadOS code 90, true from 90 on (2.2.2 turns the layer off on Samsung by itself). Brake for everyone: `TOUCH_WINDOW_MIN_CODE = Infinity` in `website/backend/appcontrol.js`. The app reads it at start (needs internet) and uses it when a controller opens.
Portal: Samsung banner On + pinned, AI / Loopi / YouTube banners Off (not deleted). After 2.2.2 is live: turn that round.

**How to apply:** never upload code 88 to Google Play. Try every new touch or window idea on a Samsung first. `check-release.py` fails if the Samsung rule is missing.
Back to touches on the main thread = slower let-go after a pause (59 instead of 4 ms), see [[project-latency-sweep-2026-12-23]].

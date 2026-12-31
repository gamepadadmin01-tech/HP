---
name: project-crash-samsung-touch-window
description: 2.2.0 and 2.2.1 crash on Samsung phones with a controller open (the fast-touch window); off switch and fix still to do, found 31 Dec 2026
metadata:
  type: project
  updated: 2026-12-31
---

**Fault:** `TouchWindow.kt` (new in 2.2.0) is made by the "touch" thread. When the screen settings change (turning the phone is
the likely trigger) while it is up, Android updates it from the main thread and the app dies: `CalledFromWrongThreadException`, ViewRootImpl.updateConfiguration.
Play Console 28-30 Dec, code 87: 56 crashes, about 10 users. 3 of the 4 reports opened: Samsung only, Android 13-17. Only his POCO was tested.
2.2.1 (code 88, live on the website, not on Google Play) has the same file unchanged.

**Ratings:** two silent 1-star ratings on 28 and 29 Dec, a 3-star review on 30 Dec; Play rating 3.25 of 16. Link with the crash is likely, not proven.

**How to apply:** do NOT upload code 88 to Google Play. (1) Server: `/api/app-config` must send `touchWindow: false` (2.2.0+ obey it; the server
does not send it yet; website chat, needs his yes). (2) App: new version with the window off by default, tried on a Samsung.
Back to touches on the main thread = slower let-go after a pause (59 instead of 4 ms), see [[project-latency-sweep-2026-12-23]].

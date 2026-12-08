---
name: gamepados-open-play-switch-2026-10-24
description: "OPEN_PLAY_UNTIL = \"ads are down\" switch: accounts unlimited, guests get the Get-free-time button (app 1.4.11+), plans message; plus /api/app-config, kill switch, notice"
metadata:
  node_type: memory
  type: project
  originSessionId: af31f727-5489-4ad5-82a9-a25bbadde25a
  modified: 2026-10-25T19:56:01.681Z
---

**One Railway variable, `OPEN_PLAY_UNTIL`** (ISO date; unset / `off` / not a date = off). While on, ads are treated as not working:
- Signed-in accounts with no plan (old and new alike) play unlimited — `billing/plans.js` `freeEffective(now)`. The app shows "Unlimited playtime", no date. NOT forever: only while the variable is on.
- Guests (app 1.4.11+): the ad button stays visible but disabled, and "Get free time" sits beside it: +30 min per tap, only while under 30 min is left (max 59 min), 6 taps per install per IST day. The server saves only the tap (`GuestFreeTap` table, hashed install id) — Akhil explicitly did not want server-side time monitoring.
- Plans screens show the server's message about the technical issue.

History: on 2026-10-24/25 a different design (guest open play via a 30-min lease, `/api/billing/open-play`) was built then **reverted on Akhil's request** (HP `9cd7492`, website `a805fc29`). Don't bring it back.

**Server-driven app config (2026-10-26, website `4e3a01ef`, HP `d8b626b`):** `GET /api/app-config` (website/backend/appcontrol.js) gives ads on/off + message, guest rules (welcome/reward/cap, clamped in app and GuestQuota.kt), free-time numbers + pop-up text, notice line, and kill state per channel+versionCode. Admin portal: "App control" page (status, counts, notice, messages) and kill switches in Releases (website builds from versionCode 65, never the live one) + "Store versions" list per store (each store keeps ≥1 working version). Killed build = full-screen frosted lock with a button to its store. Counts: guests from taps only; signed-in from PlaySession.

**Why:** AdMob limited ad serving 2026-10-23 (own-device live-ad testing is the likely cause); everything that decided guest time lived in the APK, so nothing could change without a new build.

**How to apply:** ads back → set `OPEN_PLAY_UNTIL=off`. Old builds (≤1.4.10) ignore all of this. Tell users honestly that ads have a temporary technical issue (his wish); never mention maintenance mode ([[gamepados-maintenance-mode-2026-10-23]]).

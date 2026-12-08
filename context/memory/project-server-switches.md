---
name: project-server-switches
description: "Things the server/portal controls without a new app build: /api/app-config (ads on/off, guest rules, notice, kill switch per version), OPEN_PLAY_UNTIL 'ads are down' switch, per-network ad switches, notification bell with up to 3 buttons"
metadata:
  type: project
  updated: 2026-12-08
---

**`GET /api/app-config`** (website `backend/appcontrol.js`, since 2026-10-26; apps re-check every 5 min): ads on/off +
message, guest rules (welcome/reward/cap — clamped in the app and `GuestQuota.kt`), free-time numbers + pop-up text,
the notice, and **kill state per channel + versionCode**. Portal pages: **App control** (status, counts, notice,
messages, ad switches) and **Releases** (Register & Activate, kill switch — website builds from versionCode 65, never
the live one) + "Store versions" (each store keeps ≥1 working version). A killed build shows a full-screen lock with a
button to its store.

**Ad switches:** Play build = AdMob switch (`adsSwitchAdmob`), website APK + Uptodown = Unity switch (`adsSwitchUnity`),
plus the Play network chooser ([[project-ads-setup]]). Accounts get open play only when both are down.

**`OPEN_PLAY_UNTIL`** (Railway variable, ISO date; unset/`off` = off) = "ads are down": signed-in accounts with no plan
play unlimited while it's on; guests (1.4.11+) get a "Get free time" button (+30 min per tap while under 30 min left,
6 taps per install per IST day; server stores only taps, hashed install id); Plans screens show the server's message.
Ads back → `OPEN_PLAY_UNTIL=off`. A different "guest open play lease" design was built and reverted on his request —
don't bring it back. Tell users honestly ads have a temporary technical issue.

**Notifications:** bell beside the account button; portal can attach **up to 3 buttons** per notice (kinds
link|plans|connect|settings|signin|layout|testers; https-only links, checked on server and app), with translations.

Related: [[project-website-and-backend]], [[project-tester-program-2026-12]].

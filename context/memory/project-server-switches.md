---
name: project-server-switches
description: "Things the server/portal controls without a new app build: /api/app-config (ads on/off, guest rules, notice, kill switch per version), OPEN_PLAY_UNTIL 'ads are down' switch, per-network ad switches, notification bell with up to 3 buttons, Home banners slider (2026-12-09)"
metadata:
  type: project
  updated: 2026-12-09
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

**Per app since 2026-12-22:** notifications, banners and the kill switch take any app in the portal's list ([[project-app-kit]]).

**Home banners (2026-12-09; website `backend/banners.js`, app `components/BannerSlider.tsx` + `store/banners.ts`):**
portal App control → "Home banners". Each: picture (Setting row `appBannerImage:<id>`, served by public
`/api/app-banner-image/:id`, 1-year cache; portal shrinks to ≤1280 px JPEG, GIF kept), title (60), line (160), one button
(notification kinds), **On/Off switch** (prepare, switch on later), pinned or closable → back every app open / every N
days (1–60), show from / remove at (player's local time), order ↑↓, auto-translated (`translate.translateBanner`).
`/api/app-config` sends `banners` (On + live only, per app since 2026-12-22). App: slider at
the bottom of Home (owner chose bottom), native scroll-snap, glides every 6 s, no space when none is On. Needs app
2.1.4+. Same change removed the Play build's Tester status button from Home (owner request); the notification
"Tester status" button now opens the testers web page. Website commit fd90c44 (owner pushes), HP 6858de2.

**Three GamepadOS banners LIVE since 30 Dec 2026 15:01 (On, app only, back after 3 days, no end date):** AI gamepads (link /gamepados#ai), Loopi (link = trailer on YouTube, not
the APK, because the Google Play version of GamepadOS shows banners too), YouTube subscribe. Pictures, words in 20 languages and a look:
`projects/gamepados/marketing/notifications/home-banners-2026-12-30/`. When 2.2.1 is live, change "Coming in the next version" on the AI banner.

**Website banners (Website 2.3.3, 30 Dec):** slide every 6 s with a pause button; a portal change shows within about a minute; "Also show it on the website" was
ticked by him for AI + YouTube. App 2.2.1 is live on the website, not yet on Google Play. New AI banner text (20 languages, "New in version 2.2.1") is in
`home-banners-2026-12-30/ai-translations.txt`; approved by him, waits only for his portal sign-in.

Related: [[project-website-and-backend]], [[project-tester-program-2026-12]].

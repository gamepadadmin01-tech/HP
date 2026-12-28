---
name: project-anekbit-store-plan
description: "Website 2.2.0 (store, plans page, Loopi beta, moving pages, account pop-up) and Portal 2.1.0 (one place per app, Loopi) are LIVE since 28 Dec 2026; how they are built, how to go back, what to do next in Google Search; previews read the live database through a read-only login"
metadata:
  type: project
  updated: 2026-12-28
---

His plan (28 Dec): the website is a simple store (apps by platform, a page per app with "what improved", sign-in pop-up, the
apps' banners, no guides) and the portal becomes multi-app. He said yes to the store and to removing the guides ("i have no ad revenue
for website"), and asked for the best wording for views.

**LIVE since 2026-12-28 17:51** (dddda53, tags website-v2.0.0 / portal-v2.0.0; he said "also push the changes and we will see what happens").
Going back: `website/VERSIONS.md`, tags website-v1.0.0 / portal-v1.0.0. Checked after the push: all pages, downloads, old guide links, live versions, sign-in screens.
The signed-in live portal and the phone admin app: he has not reported yet.
**Website 2.1.0 + Portal 2.1.0: LIVE since 28 Dec 21:45 (5b837f5, his yes, tags website-v2.1.0 / portal-v2.1.0).** Every page moves like Support (`data-rise`,
`data-in`, `data-tilt` in the templates; css/store.css "coming in"; js/site.js); the account is a pop-up (js/account.js), `/account` = the store with it
open; Loopi ([[project-loopi]]); `/guides/` repaired. A `<dialog>` covers Razorpay's window, so the pop-up closes while someone pays.
**Website 2.2.0: LIVE since 28 Dec 22:16 (ddbdbdc, his yes, tag website-v2.2.0).** `/plans` sells the Pack, GamepadOS and CamOS Lifetime (js/plans.js;
server list `?site=1`; Get asks for a sign-in, then pays); the Pack banner leads there; the account pop-up no longer sells. Server repair: the plan
given is the one the ORDER was made for (verifyPlan.test.js). Loopi carries a Beta label. Open question to him: is the Pack on sale in the Play build?
**Live data in the previews (his yes, 28 Dec, after a first no):** database login `preview_reader` in Supabase: reads everything, writes only
AdminSession / UserSession (sign-in). Password only in `website/backend/.env.preview.local` (not in git). `backend/preview.js` + `preview-start.js`
refuse every other write, load no other keys, run no jobs. Remove it with `drop owned by preview_reader; drop role preview_reader;`.
New tables need `grant select on "X" to preview_reader`. Previews: portal http://localhost:3000/staff (he signs in himself), website
http://localhost:5173 (uses that same preview server, so payments, Google sign-in, new accounts and contact messages don't work there).
Other database queries by Claude: ask first.
Versions: rule 12 in CLAUDE.md, `website/VERSIONS.md`; 1.0.0 = before 28 Dec 2026.

**Store: how it is built** (the website checkout is on `main` again; `anekbit-store` = the same commit).
- Everything about the apps is in `frontend/store/apps.mjs`; `scripts/build-store.mjs` makes the pages, header/footer and sitemap.
  Never edit index / gamepados / camos / osapp-server.html by hand. New release: add its "improved" lines there.
- `GET /api/store` (backend/storeFeed.js): live versions, Go Live message, banners; from memory, one read per 5 min. Banners have a
  "show on the website" tick in the portal (default yes). Go Live in the browser now writes to Activity (`release.live`).
- His wishes of 28 Dec, done: moving background (`.s-bg` in store.css, transform only, no blur; 144 fps on his PC), animated buttons, no "favourite store"
  list, nothing private in public pages (no supplier names, no owner notes: the build strips HTML comments), new portal sign-in screen (`login.html`).
- Contact page (his wish, 28 Dec): questions change with the kind of problem; answers arrive in the ticket message under "Details";
  `/contact?app=camos&about=payment` preselects. Tickets for the PC program get the tag `osapp` (needs the new server).
- When CamOS is public on Play: `play:` of CamOS, `PLAY` in js/store.js. When CamOS AND GamepadOS 2.2.0 are on Play (2.2.0 is listed there since 28 Dec): `CAMOS_USD` / `PACK_USD`
  in apps.mjs become '$0.50' / '$0.99' (outside India nobody can pay for them before that).
- AdSense is off every page; ads.txt and app-ads.txt stay (app-ads.txt is for the apps). Exclusive guides are off sale (0 buyers).
- Local preview: server `website`, port 5173, talks to the real server through `frontend/.env.development.local` (not in git).
  Google sign-in there returns to the live site.

**Google, 27 Sep to 26 Dec 2026 (Search Console, his Chrome is signed in):** 1,134 clicks, 24,100 shown, place 7.1, growing (about 5 a day
to 20 a day). Home 842 clicks. `/gamepados` had 0 shown: it was missing from the sitemap. All guides together about 2-3 clicks a day but about two
thirds of "shown", so "shown" will drop after the push; judge by clicks and downloads.
Words: gamepados 338 clicks, gamepad space 63 (433 shown), osapp server 35; "use phone as controller for pc" in about 70 forms at place 9-10 with no
clicks; "gamepad server (for pc)", "gamepad download"; "gyro steering wheel". CamOS: no searches yet.

**Google, 28 Dec 22:20:** new sitemap sent (11 pages, was 35), indexing asked for /loopi, /plans, /gamepados, /camos, /osapp-server and the home page
(Google had never known /gamepados). Look on 31 Dec if they are indexed; compare clicks on 11 Jan and 25 Jan 2027 with the numbers above.
**Ideas offered, not built:** Bing Webmaster Tools (free, needs him), a cookie-free visitor counter, app pages in other languages (Play texts exist).
**Multi-app portal (Portal 2.0.0): built 28 Dec, reviewed twice, 18 findings fixed.** Pick All apps / GamepadOS / CamOS / OSapp Server on the left,
then a section: Overview, Releases, Users, Plans and payments, Ads, Banners and notices, Testers, Tickets, History; for all apps also Customers,
Analytics (opens inside), Send email, Apps, Team, System, Database. Address `#/app/section`, so Back and Refresh keep the place.
- Code: `backend/portal/apps.js` + `apps.css` (menu and new pages), `backend/portalApps.js` (read-only routes `/api/admin/portal/*`, 30 s memory),
  the older screens still live in `admin.html` and draw into `#modalBox`; forms open in their own `#dialog`.
- The phone admin app wraps this page (`mobile.js`: needs `.side`, `#nav`, ids `nav-inbox/overview/releases`, `#modalBox`, `uiForm`). Its script was
  tried on the new page in a browser: works. Not tried on the real phone yet.
- Tested on live data with the read-only login: all 33 pages without an error, day mode, phone width, Back, Escape, forms.
- App star ratings are stored as tickets: they are not open support questions (Analytics counted 21, real open tickets 0; repaired).
Home page: "Latest updates" is a closed drop-down (his wish).

Codex's copy = `website-studio` (port 5174); its backend is old, never deploy it.
Related: [[project-anekbit-site-and-portal-redesign]], [[project-website-and-backend]], [[project-app-kit]].

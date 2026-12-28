---
name: project-anekbit-store-plan
description: "Anekbit Store (website as a store) is BUILT on the website branch anekbit-store, not pushed; multi-app portal comes after it. Has the Google search numbers of 28 Dec and the words to use"
metadata:
  type: project
  updated: 2026-12-28
---

His plan (28 Dec): the website is a simple store (apps by platform, a page per app with "what improved", sign-in pop-up, the
apps' banners, no guides) and the portal becomes multi-app. He said yes to the store and to removing the guides ("i have no ad revenue
for website"), and asked for the best wording for views.

**Store: built, tested, reviewed; commit f7baeba on website branch `anekbit-store`. WAITS FOR HIS YES TO PUSH.**
- The website checkout IS ON THAT BRANCH now. Another website fix must go on `main` (switch first), or wait.
- To publish: `git checkout main`, `git merge --ff-only anekbit-store`, push main (Railway + Vercel deploy at once).
- Everything about the apps is in `frontend/store/apps.mjs`; `scripts/build-store.mjs` makes the pages, header/footer and sitemap.
  Never edit index / gamepados / camos / osapp-server.html by hand. New release: add its "improved" lines there.
- `GET /api/store` (backend/storeFeed.js): live versions, Go Live message, banners; from memory, one read per 5 min. Banners have a
  "show on the website" tick in the portal (default yes). Go Live in the browser now writes to Activity (`release.live`).
- When CamOS is public on Play: `play:` of CamOS, `PLAY` in js/store.js. When CamOS AND GamepadOS 2.2.0 are on Play: `CAMOS_USD` / `PACK_USD`
  in apps.mjs become '$0.50' / '$0.99' (outside India nobody can pay for them before that).
- AdSense is off every page; ads.txt and app-ads.txt stay (app-ads.txt is for the apps). Exclusive guides are off sale (0 buyers).
- Local preview: server `website`, port 5173, talks to the real server through `frontend/.env.development.local` (not in git).
  Google sign-in there returns to the live site.

**Google, 27 Sep to 26 Dec 2026 (Search Console, his Chrome is signed in):** 1,134 clicks, 24,100 shown, place 7.1, growing (about 5 a day
to 20 a day). Home 842 clicks. `/gamepados` had 0 shown: it was missing from the sitemap. All guides together about 2-3 clicks a day but about two
thirds of "shown", so "shown" will drop after the push; judge by clicks and downloads.
Words: gamepados 338 clicks, gamepad space 63 (433 shown), osapp server 35; "use phone as controller for pc" in about 70 forms at place 9-10 with no
clicks; "gamepad server (for pc)", "gamepad download"; "gyro steering wheel". CamOS: no searches yet.

**After the push:** in Search Console ask Google to index /gamepados, /camos, /osapp-server; compare clicks after 2 and 4 weeks.
**Ideas offered, not built:** Bing Webmaster Tools (free, needs him), a cookie-free visitor counter, app pages in other languages (Play texts exist).
**Then:** the multi-app portal; look in `projects/gamepados/website-next/portal.html` (port 5175), order of work in PLAN.md there. He has not
commented on the portal look yet.

Codex's copy = `website-studio` (port 5174); its backend is old, never deploy it.
Related: [[project-anekbit-site-and-portal-redesign]], [[project-website-and-backend]], [[project-app-kit]].

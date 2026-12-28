# Anekbit Store + multi-app portal: plan (28 Dec 2026)

First look only: `index.html` (store) and `portal.html` (portal). Static, no server, nothing live. Preview server
`website-next` in `.claude/launch.json`, port 5175. Waiting for the owner's yes before the real build.

## What he asked for
Store landing with all apps by platform (Android + Windows now; iOS, macOS, Linux when they exist), app pages with
details, downloads and what improved per version, sign-in as a pop-up, the apps' banners on the site too, important
pages kept, guides removed. Portal rebuilt per app, with a clear trace of everything about each app.

## Decisions taken from the code check
- Pages kept: Support, Contact, Privacy, Refunds, About, `/account` (plans, payments, Google return, old links),
  `/testers` (linked from apps and mails).
- Addresses shipped inside apps must keep working: `/#download`, `/contact.html`, `/privacy.html`, `/testers`,
  `/app-icon.png`, `/camos-icon.png`, `ads.txt`, `app-ads.txt`. `/gamepados` and `/camos` stay the app page addresses.
- Guides: 28 pages. 0 buyers of GUIDES_LIFETIME (checked 28 Dec). Stop the sale first (`billing/plans.js` ON_SALE_PLANS
  and the lists in `routes.razorpay.js`), move the must-have help into Support, redirect every guide to its match.
  The sitemap is made by `build-guides.mjs`, so it needs a new maker. AdSense + search effect unknown.
- Banners on the site: `GET /api/app-config?app=…` already allows it; never send `installId` from the website (it would count
  visitors as players). Add places: app / website / both. App-only buttons need a website meaning.
- Existing API routes and answers never change (installed apps and PC servers use them). New work = new `/api/store`,
  one cached answer from server memory, so visitors cost almost no database traffic.
- Portal gaps to close: Go Live from the browser writes no history; Ticket and AuditLog have no app; the `app` column is
  not filled on Download, Payment, Entitlement; CamOS cannot be scheduled and its Play versions are not read by
  themselves; OSapp Server is not an app of its own; two tester systems; three notice systems.
- Database: only additions (App, AppListing, AppRelease tables; empty-allowed columns). `/api/version` keeps its old source.
- The phone admin app wraps `backend/admin.html` (`apps/admin-android/.../mobile.js`): old portal stays until that app is
  updated too. Keep: owner / co-owner / agent rights, release key, phone approval, 20-minute sign-out.
- Do not copy anything over from `website-studio/backend`: it is older than the live one.

## Order (each step shown to him, pushed only on his yes; main goes live at once, so build on a branch)
1. Records on the server: app list, stores, release history, every action logged with its app.
2. The store website: home, app pages, sign-in pop-up, banners, guides out with redirects.
3. New portal frame: All apps, and per app Overview, Releases, Store page, History.
4. Move the rest in, one section at a time: Tickets, Users, Plans and payments, Ads, Banners and notices, Testers.
5. Update the phone admin app, then retire the old portal.

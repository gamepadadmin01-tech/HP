---
name: project-anekbit-site-and-portal-redesign
description: 2026-12-15 website is Anekbit Labs (home = both apps + downloads, GamepadOS moved to /gamepados) and admin portal clean-up; both pushed and live 2026-12-15 ~22:40 IST; real PC install count; automatic store versions
metadata:
  type: project
updated: 2026-12-24
---

The owner asked on 2026-12-15 for two things. Both are done and pushed (website repo, ~22:40 IST, after the CamOS launch).

**Apple-style redesign REJECTED (owner, 2026-12-24: "revert back i dont like this changes").** It was never live. He asked for an iOS/macOS
glass look and fewer pages, then disliked the finished result; the reason is not known yet. Next time: show ONE page or a few looks and
get his yes before rebuilding everything. The site stays as described below. The rejected work is kept only on this PC, on the website
branch `saved/apple-redesign-2026-12-24` (commit 5b60d9d); never merge or push it without his words.

**Public website: DONE** (`projects/gamepados/website/frontend`, commit 01b22a2):
- **Home `/`** is the Anekbit Labs front door, players first. A short hero, then one big card per app (GamepadOS,
  CamOS). After that: a "One PC app runs both" band (OSapp Server), `#download` with every download in one place, three
  "why" cards and help cards (Guides, Support, Contact).
- **`/gamepados`** is the old home page, unchanged apart from the menu. The CamOS launch banner was removed there.
- Old links `/#features`, `/#how`, `/#latency` and `/#demo` forward to `/gamepados#…` (an inline script on the home
  page). `/#download` stays on the home page.
- **Menu on every page:** Anekbit Labs · GamepadOS · CamOS · Guides · Support · Contact · Downloads · Sign in.
  - The logo (2026-12-22) is an A whose last piece is a loose "bit" ("anek" = many): site `public/logo.svg`, favicon, touch icon; masters + draw-logo.py in `projects/gamepados/marketing/anekbit-labs-logo/`. GamepadOS and CamOS pages keep their own tab icons. `og-image.jpg` is still the old blue GamepadOS picture; `public/camos-icon.png` was added.
  - The footer has an "Apps" column; the copyright line reads "© 2026 Anekbit Labs".
  - Generic page titles now end in "— Anekbit Labs". The app pages keep their own titles.
- **Menu pill (commit 4786841):** one orange pill (`.nav-ind`, code at the end of `js/nav-auth.js`, the one script every page loads) marks the current page and slides to it from its spot on the previous page (sessionStorage `navPill`). On the home page it sits on Downloads only while that section is on screen. Downloads is a plain item; the account item has no outlined box. On phones the current row is orange.
- The guide pages are generated from `scripts/build-guides.mjs`, so the menu is changed there too.
- **The domain stays gamepad.space.** Write nothing about a domain change until revenue pays for one.
- `about.html` rewritten for Anekbit Labs (commit 76d308b): both apps, one PC app, cost, data, help. No personal name.
- **Menu fixes (76d308b):** `html` no longer has `scroll-behavior:smooth` (an arrival at /#download from another page started at the old spot, then jumped ~230 px); `scroll-padding-top` keeps headings clear of the bar; same-page # links glide via `js/main.js`; every bar item is 38 px; the phone menu fades open and closes on an outside tap or Escape.
- **Site motion (2026-12-22):** every page uses the Apps menu's soft bounce (`mo-rise` / `mo-fade` / `mo-pop`, `--mo-bounce` in
  style.css; account.css for sign-in, account, testers, refunds). CSS keyframes, never a `transition` for reveals: tilt and hover
  styles override a transition, which made cards snap in on PCs. GamepadOS and CamOS heroes keep GSAP.
- **CamOS page (commit 2e91d5c):** the countdown banner is gone; the page opens in its after-launch state (it used to flash the pre-launch banner, then swap). New hero stage (phone, dashed link, monitor in a video call, LIVE light, 1080p · 60 fps pill), animated by `js/camos.js` (GSAP, mouse parallax). Animated parts start hidden via `html.camos-anim`, with safety nets at 2.5 s and 4.5 s. **`PLAY_PUBLIC` now lives in `js/camos.js`**: set it to true when CamOS is public on Play. `js/camos-banner.js` was deleted 2026-12-16 at the owner's request (commit 271f526).

**Admin portal: DONE** (pushed 2026-12-15; rebased onto the owner's launch commits, which had been pushed under new hashes):
- Night mode is black and white. The bottom three buttons are one icon row. The dino game sits under My queue.
- **Releases:** one live card per app, schedules last, cancelled/done folded under History.
- **Store versions:** read on their own from Google Play (androidpublisher tracks) and Uptodown every 6 h, and on
  "↻ Check stores now". The check only adds versions and **never kills one**. Code is in `storeSync.js`. A 403 means the
  Play service account needs "View app information".
- **Send email:** three steps (Who: five use-case tiles; Message: four starters; Send).
- **App control:** columns. **Billing:** one card per plan on sale. **Analytics:** one headline row, the rest folded.

**PC install count (real):** the `PcInstall` table was created by the deploy (`prisma db push` OK, 37 tables). It gets
one row per PC from its own `/api/version` check; only the GamepadServer and OSapp user agents count. A PC is keyed by an
address hash until it sends `X-Install-Id`; repeats never count. **The count starts from 2026-12-15**, because there is no
history. OSapp Server 2.4.0 sends the ID (HP commit e117842; not yet built or released).

Related: [[project-website-and-backend]], [[project-server-switches]], [[project-pc-server]], [[feedback-check-query-cost]].

- **Exclusive guides (2026-12-19):** plan `GUIDES_LIFETIME` (own app `guides`, Rs 19 once, Razorpay on the website, INR only; NOT included in Lifetime or the Pack, owner's choice). 8 exclusive slugs listed in `frontend/scripts/build-guides.mjs` EXCLUSIVE; public page = opening + unlock card; full text goes to `backend/exclusive-guides.json` (written by `npm run guides`, must be committed) and is served by `backend/exclusiveGuides.js` (`/api/guides/exclusive[/:slug]`). Setup/fix/account/privacy/CamOS guides stay free. Menu: GamepadOS + CamOS now sit in an "Apps" dropdown (nav-auth.js). Seed row created on next Railway boot.

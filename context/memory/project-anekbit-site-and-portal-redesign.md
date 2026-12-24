---
name: project-anekbit-site-and-portal-redesign
description: Website redesigned in Apple style 2026-12-24 (commit 5b60d9d, not pushed, waits for the owner); live site is still the 2026-12-15 Anekbit Labs version; admin portal clean-up, real PC install count, automatic store versions
metadata:
  type: project
updated: 2026-12-24
---

The owner asked on 2026-12-15 for two things. Both are done and pushed (website repo, ~22:40 IST, after the CamOS launch).

**Public website: REDESIGNED 2026-12-24, commit 5b60d9d, NOT pushed** (live site is still the 2026-12-15 one). Owner's request: look
like Apple (Liquid Glass, iOS/macOS), fewer pages, Support + Contact as one page, account inside the site, no refunds, a good privacy
page that reveals nothing internal. How it is built: `projects/gamepados/website/frontend/STYLEGUIDE.md`.
- **Pages:** `/`, `/gamepados`, `/camos`, `/support` (help, search, form at `#contact`), `/guides` + articles, `/privacy`, `/refunds`,
  `/account`, `/testers` (unlisted), 404. `/contact` and `/about` redirect (vercel.json) to `/support#contact` and `/#about`.
- **Shared parts** (head, bar, footer, account screens) live once in `partials/`, filled in by `scripts/partials.mjs`. GSAP is gone.
- **Account:** the bar's round button opens a panel on every page (`js/nav-auth.js` mounts `js/account.js`); plain link to `/account` on
  account, testers and guide articles. Home page has an account tile (`js/home-account.js`).
- **Switch:** `CAMOS_ON_PLAY` in `js/config.js` replaces the old `PLAY_PUBLIC`; true when CamOS is public on Play.
- **Ads** (AdSense) only on guide articles now; they used to be on home, GamepadOS and Support too. His decision is pending.
- **Trap found:** the build works out `light-dark()` colours where they are declared, so always-dark areas must list the colour tokens again.
  The dev server hides this; check the built site in light mode.
- Old files waiting for his yes to delete: `contact.html`, `about.html`, `css/liquid.css`, `css/motion.css`, `js/camos.js`,
  `css/account.css.bak-20260819-predark`, three `public/img/Uptodown-button-*`.
- Artwork sources: `projects/gamepados/marketing/site-2026-12/`. Logo: `projects/gamepados/marketing/anekbit-labs-logo/`.
- **The domain stays gamepad.space.** Write nothing about a domain change until revenue pays for one.
- Not tested yet: real Google sign-in and a real payment from the panel, and the redirects on Vercel itself.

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

- **Exclusive guides (2026-12-19):** plan `GUIDES_LIFETIME` (own app `guides`, Rs 19 once, Razorpay on the website, INR only; NOT included in Lifetime or the Pack, owner's choice). 8 exclusive slugs listed in `frontend/scripts/build-guides.mjs` EXCLUSIVE; public page = opening + unlock card; full text goes to `backend/exclusive-guides.json` (written by `npm run guides`, must be committed) and is served by `backend/exclusiveGuides.js` (`/api/guides/exclusive[/:slug]`). Setup/fix/account/privacy/CamOS guides stay free. Seed row created on next Railway boot.

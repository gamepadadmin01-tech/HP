---
name: project-anekbit-site-and-portal-redesign
description: 2026-12-15 Anekbit Labs studio site (page per app, after CamOS launch) + admin portal clean-up (done, website commits 95d8f74..e199eaa, unpushed at launch time); real PC install count; automatic store versions
metadata:
  type: project
updated: 2026-12-15
---

The owner asked on 2026-12-15 for two things.

**Public website** (`projects/gamepados/website/frontend`), **NOT STARTED**: the title becomes **Anekbit Labs**. The nav
keeps CamOS and gets a separate GamepadOS entry. The home page shows off the apps, and each app has its own page.
Downloads, guides, the account page and contact all stay. **The domain stays gamepad.space**: write nothing about a
domain change until revenue pays for a new one (the current domain gets good clicks).
- The home page is **players first**: a short studio intro, then a big card per app with its download button.
- Start **only after the CamOS launch** (2026-12-15 18:00 IST) has settled.
- Old links (`/#download` and the others) must keep working.

**Admin portal: DONE 2026-12-15** (website repo commits 95d8f74, 8fe1f30, 545cb38, 02f6eaa, e199eaa; held unpushed
through the 18:00 launch because a push restarts Railway):
- Night mode is black and white. Accent buttons use `--on-indigo` for their text.
- The bottom three buttons are now one icon row.
- The dino game sits under My queue.
- **Releases:** one live card per app, schedules last, cancelled/done folded under History.
- **Store versions:** read on their own from Google Play (androidpublisher tracks, via a throwaway edit) and Uptodown
  (listing `softwareVersion`, mapped to a code through the Releases table). The check runs every 6 h and on "↻ Check stores
  now". It only adds versions and **never kills one**. Code is in `storeSync.js`. A 403 means the Play service account
  needs "View app information".
- **Send email:** three steps. 1 Who: five use-case tiles (Everyone, Paying, Wrote in, Mailing list, Specific
  people). 2 Message: four starter texts. 3 Send. The detailed list and test accounts are folded.
- **App control:** a Play ad-network card next to one ad-health table. Notifications and banners sit side by side.
  The ads-off messages are folded.
- **Billing:** one card per plan on sale (GamepadOS, CamOS, Pack) with every currency inside, shown first.
- **Analytics:** one headline row, then Players, Growth, Website downloads and Support. Everything else is folded.
- Inbox, Testers and Database were left as they were.

**PC install count (real):** the old 77 counted downloads by Railway's relay address. The new `PcInstall` table
(`pcInstalls.js`) gets one row per PC from its own `/api/version` check. Only the user agents GamepadServer and OSapp
count. A PC is keyed by an address hash until it sends `X-Install-Id`, then by that ID; repeats never count. The history
was never stored, so the count starts at the first deploy. The ID is generated once per PC: HP commit e117842, shipping
in OSapp Server 2.4.0. Analytics shows total, active 7 / 30 days, and a split by version.

Related: [[project-website-and-backend]], [[project-server-switches]], [[project-pc-server]], [[feedback-check-query-cost]].

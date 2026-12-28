---
name: project-website-and-backend
description: "How the GamepadOS/CamOS website + backend is hosted and wired (Vercel site, Railway Express+Prisma backend, Supabase Postgres, Brevo mail, Namecheap DNS), the gotchas, the Railway bill, and the still-pending secret rotation"
metadata:
  type: project
  updated: 2026-12-27
---

**Repo:** `D:\AKHIL\HP\projects\gamepados\website` = GitHub gamepadadmin01-tech/gamepad (its own repo, see
[[feedback-git-push-who]]). Edit it in place — never clone to a temp dir.

**Hosting:**
- `frontend/` — Vite multi-page static site on **Vercel** at `gamepad.space` (Hobby: only commits authored by
  gamepadadmin01@gmail.com deploy). Build: `npm run build` in `frontend/`.
- `backend/` — Express 5 + Prisma on **Railway**, start command must be `node start.js`. Public hosts:
  `supportportal.gamepad.space` (API used by installed apps and PC servers — keep alive forever) and
  `admin.gamepad.space` (admin portal, renamed "Anekbit Labs · Support portal").
- DB: **Supabase Postgres** (ap-south-1 pooler). This PC blocks outbound 5432, so local `.env` uses port 6543 +
  `?pgbouncer=true`. Mail: **Brevo** HTTP API (Railway blocks SMTP); inbound mail → `/api/email/inbound?token=`.
- DNS at Namecheap. Build-time glue: `VITE_API_BASE` (frontend) and `FRONTEND_URL` (backend CORS).
- The admin portal is the single-file `admin.html` (roles owner/admin/agent; Inbox, App control, Releases, Testers,
  notifications editor). Server-driven app settings: [[project-server-switches]].

**Waiting in the repo since 2026-12-24, not pushed (his yes needed; a push goes live at once):** banner translations box `d289ed0`, PC server 2.4.1 `755a52e`,
play-time server `326254b` + `54961c3` + tests `f96ee83` ([[reference-playtime-clock]]), app file 2.2.0 code 86 (tag `app-v2.2.0-code86`). Until 24 Dec
`GamepadOS-2.2.0.apk` in `backend/downloads/` was code 77: activate 2.2.0 only when the portal row says build 86.

**Known weak spots (from the June/July audit; not re-checked):** `/downloads` is public and admin uploads land there;
no login rate limit/CSRF; `prisma db push` in prestart (no migrations); in-memory state assumes one instance.

**Railway bill:** Hobby = flat $5 while usage stays under $5 (backend ≈ $3/month). The Nov 2026 spike was a leftover
Railway **Agent** VM — if the bill rises, check Usage for VM lines first. Cheapest later move: serve APK/installer
downloads from GitHub Releases.

**Downloads on Cloudflare R2 (2026-12-12):** Railway egress was the bill's growing part (24.9 GB = $1.24 of $3.64; memory
$2.35, CPU $0.04). Public R2 bucket `gamepados-downloads` (free: 10 GB, zero egress) at
`https://pub-1a7a5f4b582b4972b5c3e73392ea9a60.r2.dev`; Railway var `DOWNLOAD_CDN_BASE` set to it → `/api/download/:asset`
(host `supportportal.gamepad.space`) answers 302 to R2 (verified for pc + app). `cdnDownload.js` redirects only if R2's
Content-Length equals the local file, so the file must be in BOTH places: **every release = commit to `backend/downloads/`
AND upload the same file to the R2 bucket root.** **One folder for these uploads (2026-12-27): `projects/gamepados/releases/R2-UPLOAD/`** (git-ignored; now CamOS-1.1.5.apk, GamepadOS-2.2.0.apk, GamepadServer-Setup-2.4.2.exe, all three on R2 since 2026-12-28). Files go in the bucket root, never in a bucket folder: the redirect looks only there. CamOS-1.1.5.apk is in `backend/downloads/` since 2026-12-28 (cd85eae). **A new file must go to BOTH places: R2 and `backend/downloads` (the portal lists only the second).** `backend/downloads` now holds only the live + previous build (app 2.1.3/2.1.2,
PC 2.3.0/2.2.9, CamOS 1.0.7; older ones in git history; website commit bb61fce). Deleting files never lowers egress; only
fewer downloads or R2 does.

**Railway plan facts (2026-12-12):** Hobby = $5/month flat INCLUDING $5 usage (+18% GST → $5.90); usage above $5 is added.
Last period (Oct 14–Nov 14) invoice $8.07 = usage ~$6.84; the backend alone was ~$2.9 (memory $2.1, egress $0.8), the rest
very likely the leftover Agent VM. This period usage $3.64 (projected $4.01) → pays $5.90. Memory: rss ~295 MB while JS heap
is only ~26 MB (native: Prisma engine + per-connection buffers + malloc arenas); 85 MB right after a restart.
Done: `MALLOC_ARENA_MAX=2` set on Railway (2026-12-12); pool cap `connection_limit=5` live (cac63ba). Memory result still
unknown: ask him to say "check memory" in the evening (baseline to beat: ~295 MB after hours; 108 MB 35 min after restart).
**Database plan (2026-12-12):** audit + design in `projects/gamepados/docs/DATABASE_PLAN_2026-12.md` (29 MB used, nothing
fake of note, 6 test-like users to check by hand). Step 1 done: `rls_auto_enable()` public execute revoked in Supabase
(advisor now 0 findings); website 37166c1 (live 06:16 UTC) adds `retention.js`, a daily clean-up that is in **dry-run until
the Setting row `retentionApply` = `on`** (logs `[retention] dry-run, would delete | ...`; counts on 12-12: 40 expired
sessions, 21 abandoned checkouts >30 d, 2,808 heartbeats >30 d, 12 layout tombstones >90 d) + 2 FK indexes. Next steps in
that doc: `app` column + `Device` table, blobs to R2, real migrations, rollups. Session tokens hashed (`h1:` sha256,
`sessionToken.js`, website 30db0e3: old plain rows keep working and upgrade on first use). **Daily backup built (website
193d08f, pushed + live 2026-12-12 08:05 UTC; FIRST REAL BACKUP OK 08:21 UTC: 31,300 rows, 35 tables, 1.9 MB, size verified on R2;
variables set by owner):** `backup.js` dumps every table to a PRIVATE R2 bucket `gamepados-backups`
(`daily/YYYY-MM-DD.ndjson.gz`, 30 days kept, one per IST day after 03:00; log line `[backup] ok ...`), needs `BACKUP_R2_ACCOUNT_ID/BUCKET/ACCESS_KEY_ID/SECRET_ACCESS_KEY`
(owner creates bucket + token; steps in `projects/gamepados/docs/DATABASE_BACKUP_AND_RESTORE.md`); owner-only
`GET /api/admin/backup`, `POST /api/admin/backup/run`; `restore-backup.js` restores into an empty DB. **ONE real database** (`gwxectcmjzisbggiffrd`). The test
project `gamepados-staging` was DELETED by the owner on 2026-12-13 (Supabase now lists only `gamepad`; Claude has no delete tool, so a new scratch project
for a restore test of a real R2 backup file would have to be created fresh and deleted after). Restore drill passed on it (35 tables, checksums match; old backup into a newer schema
works since the restore skips columns not in the backup). **2026-12-12: `app` column (default 'gamepados') applied to the REAL
DB** on Plan, Entitlement, Payment, Release, Download, AppSeen, AdOutcome, GuestFreeTap, PlaySession (SQL = Prisma's own diff,
rehearsed on staging first; all rows = gamepados; schema.prisma commit 5ff44be). `Device` table created 2026-12-12 (one row per install; 2,548 backfilled from AppSeen; filled by `recordSeen` in
appcontrol.js, website commit 5202ce8; table + read-only-role policy already in the live DB). DONE 2026-12-13 (website 65dc4aa, live): analytics.js reads
ever/new-per-day/trackingSince from Device; retention rule 7 deletes AppSeen older than 180 days. All 458 player session tokens are
now hashed ('h1:' + sha256) in the live DB (converted by one UPDATE; nobody signed out). Ticket pictures = 277 kB in 4 rows, so R2
move is NOT worth it until they pass ~50 MB.
DONE 2026-12-13 (website b9e6298, live): player email codes (verify/reset) stored hashed ('h1:'+sha256 of email+code, accountCodes.js; old plain 6-digit
codes still accepted until expiry); 5 wrong tries burn the code, 30/connection/15 min; player sign-in limit 8 per email / 20 per connection / 15 min
(in memory, one instance). Payment.raw no longer keeps buyer email/phone/UPI/card (grant.js withoutPersonal; 5 old Razorpay rows scrubbed). Found: the
verify/reset/sign-in endpoints had NO guess limit before. Skipped on purpose: playPurchaseAttempts/Failers blobs (39+13 kB, not worth it). Analytics slowdown 2026-12-13 (website 4f0406f): all 7 reads now ONE Promise.all + 30 s cache per range (see feedback-check-query-cost).
Query report 2026-12-13 (Supabase pg_stat_statements): DB time is mostly pooler overhead (DISCARD ALL 35%, pgbouncer get_auth 21% = connection churn, not our queries; nothing slow).
Fixed in website 140d92d: reconcile.js asked Razorpay about EVERY abandoned CREATED checkout every 5 min for ever (oldest 50 first, could starve a fresh stuck payment); now
newest first and back-off by age (<1 day every pass, <1 week hourly, older 6-hourly; pickOrdersToCheck). Not done, not needed yet: PlaySession (state,leaseExpiresAt) index
(table 3.7k rows, 30 s sweep ~0.3 ms), analytics Download ipHash group-by (grows with downloads). Left in the
plan: real prisma migrations (db push stays non-fatal) — only worth it when a destructive schema change is needed. GitHub push hangs when Git Credential Manager shows a 'Select an account' window: the owner clicks it.
Backups now cover 36 tables (auto-discovered). `retentionApply` = `on` since 2026-12-12. Rotation of secrets: owner parked it (2026-12-12). Rules for new apps: put them in the SAME `gamepad` service (a new service = its
own ~100–300 MB base); big files → R2; watch Supabase free limits (500 MB DB) and prune UsageLedger/Download/AdOutcome
before ~200 MB. Later options: Cloudflare in front for cached public GETs; newer Prisma (no Rust engine). Read logs with
`get-logs` filter `rss` / `egress` (the `[mem]` bracket filter returns nothing).

**Supabase egress (measured 2026-12-27):** 2.03 of 5 GB used 2-27 Dec (free plan, cycle starts on the 2nd), about 80 MB a day, 55-105. Official
number: dashboard > org > Usage. Biggest known parts per day: daily backup 22 MB, analytics page ~2 MB per open, release scheduler ~7.5 MB (read its list every
30 s), payment check ~4 MB, download counts ~2.5 MB. Committed locally 2026-12-27, live only after his push: scheduler reads only when due (or every 10 min), backup
sends values without column names (15.6 MB, file format and restore unchanged, all 38 tables compared identical), counts done by the database and only with the portal
open, analytics ranges share one read (2 min cache), app settings in one read. Expected 20-25 MB a day less; compare the daily bars after the push.
If it grows again: the backup grows with UsageLedger (5.6 MB of the 22).

**CamOS on the website (2026-12-14, website 3f9f4fd, pushed by Claude under the owner's "push until I say stop" grant; launch = 15 Dec 2026 6 PM IST):**
- **Releases:** `backend/releaseAssets.js` (`assetForFile`, `pickCamosFile`) makes CamOS a third release type 'camos'. Portal Releases shows a "CamOS Releases" table
  (file `CamOS-<a.b.c>.apk` in `backend/downloads/`, also on R2; Register & Activate = Go Live per type). `/api/download/camos` serves the live row, else the newest file;
  404 before launch unless `?early=<CAMOS_EARLY_KEY>`. **The website APK (Android 7+, live ads) is NOT built yet** — only test builds exist.
  Fixed a latent bug: `downloadCounts()` had no `camos` key, so `/api/admin/downloads` threw (500) since camos tracking was added.
- **Mail/tickets:** `ticketSchema.app` = gamepados|camos; CamOS tickets get tag `camos`, admin subject "New CamOS Support Ticket", customer mail signs "CamOS Support".
  Contact form has "Which app?" (`/contact?app=camos` preselects). No separate CamOS mailbox: all CamOS mail uses the same support address/inbound webhook.
- **Pages:** `frontend/camos.html` (countdown banner reusing `camos-banner.js`; download buttons use `data-camos-live`/`data-camos-pre`, shown/hidden at launch time; plans, FAQ),
  3 guides in `guides-src/` (category "CamOS": setup, troubleshooting, **how-camos-keeps-webcam-delay-low** — design choices only, NO measured ms, no competitor names),
  CamOS link in every nav + footer, `build-guides.mjs` has a CamOS category + CamOS footer/dlbar. Account page: "Your apps" card (GamepadOS/CamOS/Pack from `billing.apps`+`pack`).
- **No web purchase of CamOS Premium:** the DB has no `CAMOS_LIFETIME`/`PACK_LIFETIME` Plan rows (only THREE_DAY, QUARTERLY, LIFETIME), so CamOS plans are bought in the app via Google Play only; the pages say so. Adding web (Razorpay) plans is an owner decision.
- Co-owner permissions: recommendation given (make price/plan edits, lifetime grants, ticket deletion, broadcast mail owner-only); owner has not answered, nothing changed.

**Pending — secret rotation:** Railway had a security incident on 2026-10-21 (env vars possibly exposed). Variables to
roll (names only): DATABASE_URL/DIRECT_URL, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, BREVO_API_KEY, ADMIN_PASSWORD,
INBOUND_WEBHOOK_TOKEN, RELEASE_KEY, DOWNLOAD_SALT, SESSION_TICKET_ED25519_PRIVATE_KEY. Rotate in one quiet window:
change at source → update Railway → redeploy → check `/api/version` + a login. The ticket private key's public half is
baked into the PC server and app, so rotating it needs new releases. **No record that this was ever done** — ask him.
(The Oct 2026 HP deletion also exposed nothing new but lost `keys/` copies; see [[project-incident-hp-deleted-2026-10-28]].)

Related: [[project-website-2026-12-08-navbar-and-speed]], [[project-payments-and-plans]].

## Player check: installs against real play (2026-12-24)
- `projects/gamepados/tools/player-check.sql`: last 7 full days, read-only, 0.03 s on the live database (owner: must not disturb the server). Run it by hand, never from a page or a timer; the file explains each number.
- Traps: `PlaySession.lastBilledAt` does not move on a normal stop, so play time comes from `UsageLedger`; unlimited plans come from `PlaySession` instead. Until website 54961c3 is live the server cuts every unlimited session after 90 s: `length_unknown` in the result says how many players' play time is missing (add it to the 5-minute number for the upper end). A guest leaves no trace before the first ad. Play Store clicks and "installed but never opened" exist only in Play Console.
- **Nothing records whether a phone was really connected to a PC** (the app counts time whenever the controller is open), so "really played" is an estimate. Exact count, only offered so far: one yes/no "a phone was connected for 5+ minutes since the last start" on the update check the PC server already makes; no extra request, but it needs a line on the privacy page.

## Download counter (fixed 2026-12-15, website commit 8b2a6bf)
- Before: `req.ip` behind Railway was Railway's relay address, so the portal's "unique" downloads merged strangers (PC showed 77 all-time; Railway's http log showed ~408 real people in one week, Dec 8-15; Android APK ~70 that week). Rate limits keyed on req.ip were lumped the same way.
- Now: on Railway, req.ip = `X-Real-IP` (set by Railway's edge). New downloads from bots / link fetchers / non-browser agents are not counted; the PC server's own fetches (UA GamepadServer/OSapp) count as updates.
- Old rows (before 2026-12-15) stay as they were: they undercount and can't be recovered (Railway keeps http logs 7 days).

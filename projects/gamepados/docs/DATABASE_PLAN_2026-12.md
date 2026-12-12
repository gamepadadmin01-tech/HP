# Database audit + plan for many apps (2026-12-12)

Read-only audit of the live Supabase database (`gamepad`, 34 tables, **29 MB**, free plan = 500 MB), the Prisma schema
(`website/backend/prisma/schema.prisma`, 658 lines) and the backend (59 files, `server.js` 3,232 lines).
**Nothing was changed.** Every step below needs the owner's go-ahead; steps that delete rows say so.

## 1. What is healthy (keep it)

- One `User` table for every app = the "OS account". Right call. Admins are a separate table on purpose.
- Money is an integer in the minor unit; payments/entitlements have unique keys that make double-crediting impossible
  (`@@unique([source, externalRef])`, `[provider, providerRef]`, `WebhookEvent`). Do not touch these.
- Expiry is computed at read time (no cron); the ledger is append-only and `UsagePeriod` can be rebuilt from it.
- Device ids are stored as salted hashes, no raw IPs. Good privacy story.
- Supabase security advisor: RLS is fine. Only finding: `public.rls_auto_enable()` can be called by the public REST
  API (`anon`). Fix = `revoke execute on function public.rls_auto_enable() from anon, authenticated;` (harmless, one line).

## 2. Redundancy and dead weight found

| Finding | Evidence | Fix |
|---|---|---|
| `WebsiteLoginGrant` table is unused since 2026-09-30 | 0 rows, kept only so `db push` doesn't drop it | drop it deliberately (hand SQL) |
| `Ticket.reply` + `repliedAt` are the old "latest reply" copy | 20 tickets still carry it; full thread is in `TicketMessage` | confirm threads hold the same text, then drop both columns |
| `Ticket.tags` comma string | 0 tickets use tags | drop, or make a real array when needed |
| 40 abandoned Razorpay checkouts (`Payment` status CREATED, older than 2 days) | 40 of 78 payment rows (51%) are noise | delete CREATED rows older than 7 days, automatically |
| `Setting` row `playPurchaseAttempts` = 39 KB and `playPurchaseFailers` = 13 KB of JSON in ONE row, rewritten on every update | `Setting` is 20 rows but holds the two biggest blobs | move into real tables with a retention rule |
| `Setting` keys `broadcastTo:*` (temporary per-broadcast lists) | 2 leftovers | delete after the broadcast, or own table |
| 40 expired `UserSession` rows | no cleanup job | hourly `delete where expiresAt < now()` |
| `UsageLedger` heartbeats: 7,375 rows, 2,808 of them older than 30 days (the table is the fastest grower: 13k rows for 403 users) | each play minute adds a row | keep 30 days raw, delete older (daily totals already live in `UsagePeriod`) |
| `Layout` tombstones: 91 of 425 rows (21%) | needed only until every device has synced | purge tombstones older than 60 days |
| `SharedPad`: 29 of 66 codes never imported | harmless | purge unimported codes older than 90 days |
| `Download`: 813 rows older than 90 days; `AuditLog`: 470 older than 60 days | pure history | monthly rollup then delete raw |
| 6 unused indexes and 2 foreign keys without an index (Supabase advisor) | `Plan_active_sortOrder`, `PromoCode_active`, `SharedPad_createdAt`, `TicketImage_uploaderId_ticketId`, `TesterRequest_status_createdAt`, `Ticket_status_createdAt`; `AuditLog.adminId`, `AdminMobileApproval.deviceId` | drop the 6 only after traffic grows (they are tiny now); add the 2 FK indexes |
| The same helper written several times | `istDay` is defined in 3 files (`appcontrol.js`, `billing/routes.ads.js`, `adAutoSwitch.js`); `cleanEmail`/`lower` in 4 | one `lib/time.js` + `lib/text.js` |
| `schema.local.prisma` (SQLite twin) forces "no Json columns, no enums" on the real schema | comments throughout | retire the SQLite twin; use `jsonb` on Postgres |

## 3. Fake / test data found (counts only, no personal data listed here)

- **6 users with test-like emails** (3 gmail "te…", 1 `…@cloudtestlabaccounts.com` looks like a Google Play/Firebase test-lab robot, 2 others).
  None has an entitlement. Check each by hand before deleting (the owner's own test accounts may be among them).
- **18 users with no activity at all** (no session, layout, entitlement or play session) — signed up and left.
- **40 abandoned Razorpay "CREATED" payments** (see above): not fake, but they are 51% of the payment table.
- **Owner/tester accounts** are real and must stay (see `context/memory/reference-tester-accounts-list.md`).
- No seed/demo rows remain in `Plan`, `Release` or `Setting` beyond the real catalogue.
- Real data check: 403 users, 39 lifetime entitlements (28 Play, 4 Razorpay, 6 manual, 1 promo), 2,501 distinct devices seen.
- Nothing was deleted. The proposed clean-up is in section 6, behind a dry-run that lists every row first.

## 4. Why the current design will hurt with more apps

1. **Everything is GamepadOS-shaped.** `Plan.code` is `THREE_DAY|QUARTERLY|LIFETIME`, `Entitlement` has no app, `Download.asset` is
   `'pc'|'app'`, `Release.asset` is `'pc'|'app'`, `PlaySession`/`UsageLedger` are "play time". CamOS Premium is handled by a
   date check for testers, not by an entitlement. A third app would need new special cases in every file.
2. **No device table.** `deviceHash` is repeated in `AppSeen`, `AdOutcome`, `GuestFreeTap`; one install = one hash but nothing joins them.
3. **Unbounded tables** (heartbeats, downloads, app-seen, ad outcomes, audit) with no retention.
4. **Pictures and big JSON live in the database** (`TicketImage.data`, banner pictures, 39 KB settings row).
5. **No migrations.** `prisma db push` at startup; a destructive change is refused, so unused things stay forever.
6. **Session tokens are stored in plain text** as the primary key of `UserSession` / `AdminSession` (a database leak = every
   logged-in account). Store a hash instead (the website-login code already hashes grant codes).

## 5. Target design (boring on purpose)

One Postgres, one account system, shared tables with an `app` column. No microservices, no new database.

```
app            code PK ('gamepados','camos',...), name, active
account        = today's User (keep). + `lastSeenAt`, `country`
account_session  tokenHash PK (sha-256 of the token), accountId, expiresAt
device         id, deviceHash UNIQUE, app, channel, versionCode, firstSeen, lastSeen     <- replaces AppSeen + the deviceHash columns
release        id, app, platform ('android'|'windows'), channel, version, versionCode, filename, sha256, size, storageKey, isActive
plan           id, app, code, currency, priceMinor, ... (same price-never-edited rule)
entitlement    + app, + same unique keys   <- CamOS Premium / tester rewards become normal entitlements
payment        + app (same unique keys);  webhook_event (keep 90 days)
usage_period   accountId, app, periodStart, secondsUsed   (daily rollup, kept)
usage_event    raw heartbeats, partitioned by month, dropped after 30 days
session        (today's PlaySession) + app
event_daily    app, day, kind, key, count      <- rollup of downloads / opens / ad outcomes (raw rows dropped after 90 days)
ticket*        + app column; images -> R2 (store only the key); legacy reply columns gone
program_member (today's TesterRequest) + program, app
config         one row per (app, key) for small switches; big lists live in their own tables
```

Conventions: `timestamptz` for every time, `jsonb` for blobs (instead of JSON in String), uuid keys (later UUIDv7 if
insert speed ever matters), enums via CHECK constraints, `app` always the first column of a composite index.

## 6. Order of work (each step is small and reversible)

1. **Free wins now, no schema change:** revoke the `rls_auto_enable` grant; add the 2 missing FK indexes; a nightly clean-up job
   with a dry-run mode (expired sessions, stale CREATED payments, ledger heartbeats > 30 days, tombstones > 60 days).
2. **Hash the session tokens** (one release; log everyone out once, or accept both forms for 30 days).
3. **Add `app` columns** (default `'gamepados'`), then a `device` table filled from `AppSeen`. Purely additive.
4. **Move big blobs out:** ticket/banner pictures to R2, `playPurchaseAttempts/Failers` into a table.
5. **Switch to real migrations** (`prisma migrate`) and retire `schema.local.prisma`; `db push` stops being the deploy path.
6. **Rollups:** `event_daily` + retention for downloads / app-seen / ad outcomes / audit.
7. Only then rename/merge tables (`User`→`account` etc.). Renames are the riskiest step and give the least value: skip if not needed.

Rule for every step: backup first (Supabase point-in-time or `pg_dump` of the affected tables), run on a copy, additive
before destructive, one step per deploy, and read the payment tests (`npm test`) before pushing.

## 7. Scale outlook

At today's growth the database stays far below the free limit (29 MB of 500 MB). The first things that would grow it are the
heartbeat ledger (~7k rows per 400 users), `AppSeen` (one row per device per day) and `AdOutcome`. With the retention rules
above, 100k users stays in the low hundreds of MB. When that nears 400 MB, the move is the Supabase Pro plan, not a redesign.

## 8. Step 1 status (2026-12-12)

- **Done in production:** `revoke execute on function public.rls_auto_enable() from public, anon, authenticated` (Supabase migration
  `revoke_rls_auto_enable_public_execute`). The Supabase security advisor now reports **0 findings**. To undo: grant execute back.
- **Committed in the website repo, pushed only when the owner says so:** `retention.js` (+ test, wired into `server.js`), and the two
  missing foreign-key indexes in `schema.prisma` (created by `db push` on the next deploy; additive).
- **Retention starts in dry-run.** First run 10 min after a deploy, then daily, one log line `[retention] dry-run, would delete | ...`.
  Today it would count: 40 expired user sessions, 0 admin sessions, 0 phone approvals, 21 abandoned checkouts (> 30 days),
  2,808 raw heartbeats (> 30 days), 12 deleted-layout markers (> 90 days). To switch deleting on: set the `Setting` row
  `retentionApply` to `on` (there is no portal button yet). To switch off: any other value.

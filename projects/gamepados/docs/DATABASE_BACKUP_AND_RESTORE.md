# Database backup and restore (built 2026-12-12)

## What runs
Every day after 03:00 IST the backend (`website/backend/backup.js`) writes **one file with every row of every table** to a
**private** Cloudflare R2 bucket: `daily/YYYY-MM-DD.ndjson.gz` (about 1–3 MB today). It checks the file's size on R2 after
uploading, records the result in the Setting row `lastBackup`, and deletes daily files older than 30 days. Tables are
discovered automatically, so a table added later is included with no code change. The file also carries the commit it was made
from and the whole `schema.prisma`, so a restore never has to guess the table layout.

Until the four variables below exist on Railway, the job does nothing and logs `[backup] not configured` once.

## One-time setup (owner, about 5 minutes)
1. Cloudflare → R2 → **Create bucket** `gamepados-backups`. Leave **Public access OFF** (the downloads bucket is public: never use it).
2. R2 → **Manage API tokens** → Create token, permission **Object Read & Write**, limited to bucket `gamepados-backups`.
   Copy the Access Key ID and Secret Access Key, and your Account ID (the long id in the R2 page URL / sidebar).
3. Railway → service `gamepad` → Variables → add:
   `BACKUP_R2_ACCOUNT_ID`, `BACKUP_R2_BUCKET` (= `gamepados-backups`), `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`.
4. After the redeploy, tell Claude: it runs one backup by hand (`POST /api/admin/backup/run`), checks the file on R2, and
   restores it into the staging database to prove it.

## What is NOT inside the database backup (keep these safe separately)
- Railway variable VALUES (database password, Razorpay, Brevo, ADMIN_PASSWORD, ticket private key…): password manager.
- The release keystore and Google keys: `D:\AKHIL\HP\keys\` (no cloud backup yet: copy it to a pendrive).
- The files in the public R2 downloads bucket and `backend/downloads/` (rebuildable from the release archives).
- The code: GitHub (`gamepad` website repo, `HP` repo).

## Restore (database lost)
1. Create an empty Postgres (new Supabase project; free). Put its connection strings in `backend/.env` as DATABASE_URL (pooler
   6543, `?pgbouncer=true`) and DIRECT_URL (5432).
2. Download the newest file from R2 `gamepados-backups/daily/`.
3. `cd website/backend` → `npx prisma db push` (builds the empty tables from the current schema).
   If the code has changed a lot since the backup: `node restore-backup.js --print-schema <file> > old.prisma` and push that instead.
4. `node restore-backup.js <file>` — refuses to run unless every table is empty; loads parents before children; compares every
   table's row count with the backup's manifest and stops with an error if anything differs.
5. Point Railway's DATABASE_URL / DIRECT_URL at the new database, redeploy, check `/api/version`, sign in, open the portal.
6. Supabase turns row-level security on for new tables by itself; confirm with the Supabase security advisor.
Players keep their accounts and passwords (hashes are in the backup). Sessions in the backup keep working too.

## Proven on 2026-12-12 (staging project `gamepados-staging`, id `pnogmclsnrnlfvivpmfw`)
- Built all 35 tables from `schema.prisma`; filled them with test rows (picture bytes, accents, quotes, dates, FK chains).
- **Total loss drill:** dumped every table, emptied all 35, restored in foreign-key order: **checksums of all 35 tables match**.
- **Old backup into a newer schema:** added the `app` column + `Device` table (plan step 3), restored the old-format backup:
  a plain `select *` restore FAILED (NULL into the new NOT NULL column). `restore-backup.js` now fills only columns present in
  both the backup and the target, so new columns take their defaults. Re-run: all old columns match, `app` = `gamepados`.
- Safety rules still hold on the upgraded schema: a purchase token cannot be credited twice, one active plan per code+currency,
  one active play session per user. Device backfill from AppSeen is repeatable (no duplicates).
- Not yet proven: the real R2 upload (needs the bucket + token above) and the Node restore script against a real file
  (the staging database password is not available to Claude; the SQL it runs was proven by the drill).

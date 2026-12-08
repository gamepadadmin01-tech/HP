---
name: project-website-and-backend
description: "How the GamepadOS/CamOS website + backend is hosted and wired (Vercel site, Railway Express+Prisma backend, Supabase Postgres, Brevo mail, Namecheap DNS), the gotchas, the Railway bill, and the still-pending secret rotation"
metadata:
  type: project
  updated: 2026-12-08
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

**Known weak spots (from the June/July audit; not re-checked):** `/downloads` is public and admin uploads land there;
no login rate limit/CSRF; `prisma db push` in prestart (no migrations); in-memory state assumes one instance.

**Railway bill:** Hobby = flat $5 while usage stays under $5 (backend ≈ $3/month). The Nov 2026 spike was a leftover
Railway **Agent** VM — if the bill rises, check Usage for VM lines first. Cheapest later move: serve APK/installer
downloads from GitHub Releases.

**Pending — secret rotation:** Railway had a security incident on 2026-10-21 (env vars possibly exposed). Variables to
roll (names only): DATABASE_URL/DIRECT_URL, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, BREVO_API_KEY, ADMIN_PASSWORD,
INBOUND_WEBHOOK_TOKEN, RELEASE_KEY, DOWNLOAD_SALT, SESSION_TICKET_ED25519_PRIVATE_KEY. Rotate in one quiet window:
change at source → update Railway → redeploy → check `/api/version` + a login. The ticket private key's public half is
baked into the PC server and app, so rotating it needs new releases. **No record that this was ever done** — ask him.
(The Oct 2026 HP deletion also exposed nothing new but lost `keys/` copies; see [[project-incident-hp-deleted-2026-10-28]].)

Related: [[project-website-2026-12-08-navbar-and-speed]], [[project-payments-and-plans]].

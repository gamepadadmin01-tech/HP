---
name: railway-incident-rotate-secrets-2026-10
description: Railway security incident 2026-10-21 (env vars may be exposed); GamepadOS secrets to rotate once Hobby deploys work; Google sign-in rollout is waiting on it
metadata:
  node_type: memory
  type: project
  originSessionId: 3ada177d-1323-4c78-bae0-949a55908659
  modified: 2026-10-22T08:05:32.412Z
---

Railway had a platform outage that turned out to be a security incident (status.railway.com/incident/QH8L8B3E, started 2026-10-21). Railway says an unauthorized party may have accessed encrypted environment variables, some possibly decrypted, and tells everyone to roll all env vars stored in Railway. Builds/deploys were paused (Hobby/Free last to come back as of 2026-10-22 08:01 UTC). The running backend at supportportal.gamepad.space stayed up.

GamepadOS backend secrets that live in Railway variables (names only): `DATABASE_URL`/`DIRECT_URL` (Supabase password), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BREVO_API_KEY`, `ADMIN_PASSWORD`, `INBOUND_WEBHOOK_TOKEN`, `RELEASE_KEY`, `DOWNLOAD_SALT`, and `SESSION_TICKET_ED25519_PRIVATE_KEY`.

**Why:** rotating at the source (Supabase password, Razorpay keys) while Railway cannot redeploy breaks the live site, because the running container still holds the old value.

**How to apply:**
- Rotate only after Hobby builds are back, in one quiet window: change at the source, update the Railway variable, redeploy, then check `/api/version` and a login.
- The ticket private key is the odd one: its public half is baked into the PC server (`apps/pc-server-rs/src/ticket.rs`) and the app, so rotating it needs a new app and PC server release. It lets someone forge play tickets (free unlimited play), not read user data. Plan it separately.
- Until rotation is done, keep the new Google client secret in `keys/google-oauth.txt` and do not add `GOOGLE_CLIENT_ID/SECRET` to Railway, and hold the website push.
- Offered to write him a rotation checklist in `context/`; not yet written.

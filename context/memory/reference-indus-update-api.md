---
name: reference-indus-update-api
description: "Indus Appstore Update API: upload script tools/indus-upload.ps1 and where the key goes (Indus stays on an old version)"
metadata:
  type: reference
  updated: 2026-12-08
---

> Kept from the older note `reference_indus_update_api.md` (archive: `context/memory-archive/2026-12-08/context-memory/reference_indus_update_api.md`). Its dates and version numbers are from when it was written - check the code before relying on them.

Indus Appstore Update API (enabled 2026-07-17 on the developer dashboard; key is a lifetime "O-Bearer" token the user holds — never seen in chat, masked on the dashboard page).

- Base URL: `https://developer-api.indusappstore.com` (old `/apis/indus-developerdashboard-service` base is being deprecated)
- Auth header: `Authorization: O-Bearer <key>` on every request
- Key endpoints (package = `com.gamepad.client`):
  - `POST /devtools/apk/upgrade/{package}` — multipart `file` = APK (upgrade only; initial submission must use the dashboard)
  - `GET /devtools/app/versions/{package}` — uploaded APKs + `reviewState`
  - `GET /devtools/app/app-versions/{package}` — published version history
  - `GET /devtools/app/stats/{package}` — installs / updateCount / install24hrs / appRating
  - `POST /devtools/review/cancel/{package}` — body `{id}` from versions list
  - Errors: 403 bad key, 404 package not on store, 409 already in review, 433 wrong file format
- Helper script: `D:\AKHIL\HP\projects\gamepados\tools\indus-upload.ps1` — default action uploads `D:\AKHIL\HP\projects\gamepados\releases\store\<Version>\GamepadOS-<Version>-indusstore.apk` (default 1.3.21) via curl.exe multipart; `-Check` lists review states, `-Stats` shows installs. Reads key from `D:\AKHIL\HP\projects\gamepados\secrets\indus-api-key.txt` or `INDUS_API_KEY` env var.
- `D:\AKHIL\HP\projects\gamepados\secrets\` is outside all git repos; keep it that way.

Related: [[project-website-and-backend]] (store rollout status), GRX update chain in [[reference-wire-protocol]].

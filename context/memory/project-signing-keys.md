---
name: project-signing-keys
description: "Android release signing: the ORIGINAL keystore (recovered from a pendrive 2026-11-04) signs every build; where its copies are; SHA-1s; the unused spare key; Google sign-in Android OAuth clients (done)"
metadata:
  type: project
  updated: 2026-12-08
---

**Original key — in use for every release (GamepadOS, and CamOS reuses it):** alias `gamepad_key`, PKCS12, SHA-1
`70:88:DC:FE:59:6A:9D:EA:15:5C:22:FE:C7:D3:C7:D2:5B:20:61:EC`. It was believed lost in the 2026-10-28 deletion
([[project-incident-hp-deleted-2026-10-28]]) and recovered from his pendrive on 2026-11-04. It is the Play **upload key**
and signs the website + Uptodown APKs, so updates install over old versions.
Copies (never commit, upload or print): `apps/android-client/app/release.keystore` (git-ignored; passwords in the
git-ignored `local.properties`), `D:\AKHIL\HP\keys\old-release-key-recovered-2026-11-04\`,
`C:\Users\akhil\GamepadOS-signing-backup\ORIGINAL-key-recovered-from-pendrive\`, and the pendrive (E:, also holds
`keys.zip` with service secrets). CamOS signs via `../../../gamepados/apps/android-client/`.

**Spare key** (alias `gamepados`, SHA-1 B9:54:18:E2:…, made 2026-11-04 before the pendrive was found): unused;
`keys/android-signing-2026-11-04/` + `C:\Users\akhil\GamepadOS-signing-backup\`. Can be deleted only with his OK.

**Play App Signing key (GamepadOS only; CamOS has its own three, see [[project-camos-status]])** SHA-1 `ED:D8:2B:B0:33:1E:80:25:D4:4F:D7:D2:49:92:5E:39:C5:19:56:26`.

**Google sign-in:** Cloud project `gamepados-512310` (his third Google account) has the Web client plus two Android
OAuth clients for `com.gamepad.client` (the two SHA-1s above); consent screen in production. Works natively since
2026-11-08; "Don't share" is treated as cancel (2.1.1). Debug builds (`.dev`) can't use native Google sign-in.
Write-up: `projects/gamepados/docs/GOOGLE_SIGNIN_SETUP.md`.

Release archiving: CLAUDE.md rule 10 (`tools/archive-release.py`).

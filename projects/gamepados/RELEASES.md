# GamepadOS releases

Every real release (submitted to Google Play). Files: `releases/<folder>/` (on this PC, not in git).
Code: the git tag (in git). Made by `tools/archive-release.py`.

## PC server (OSapp Server)

Made by `apps/pc-server-rs/installer/build-installer.ps1`, archived by hand. Live = activated in the portal.

| Date | Version | Status | Folder | Tag |
|---|---|---|---|---|
| 2026-12-25 | 2.4.2 | **Live since 2026-12-28 14:16.** Takes the place of 2.4.1 | `2026-12-25_OSappServer-2.4.2` | `osapp-server-v2.4.2` |
| 2026-12-23 | 2.4.1 | Never activated - replaced by 2.4.2 (Wi-Fi lag, and faults of a full check: pairing key, QR, camera, update check) | `2026-12-23_OSappServer-2.4.1` | `osapp-server-v2.4.1` |
| 2026-12-20 | 2.4.0 | Never activated - replaced by 2.4.1 (2.4.0 writes log files on players' PCs) | `2026-12-20_OSappServer-2.4.0` | `osapp-server-v2.4.0-r2` |
| 2026-12-09 | 2.3.0 | Live (checked 2026-12-23) | `2026-12-09_OSappServer-2.3.0` | `osapp-server-v2.3.0` |

## GamepadOS app

CamOS releases are listed in `projects/camos/RELEASES.md` (CamOS has its own folder since 2026-12-06).

| Date | Version | Code | Status | Folder | App tag | Server tag |
|---|---|---|---|---|---|---|
| 2026-11-18 | 2.1.0 | 73 | Uploaded to Google Play 2026-11-19, replaced before review by 2.1.1 (74) | `2026-11-18_GamepadOS-2.1.0_code73` | `gamepados-v2.1.0-code73` | `app-v2.1.0-code73` |
| 2026-11-19 | 2.1.1 | 74 | Built; to be sent to Google Play (Production), replacing 2.1.0 (73) before review | `2026-11-19_GamepadOS-2.1.1_code74` | `gamepados-v2.1.1-code74` | `app-v2.1.1-code74` |
| 2026-12-07 | 2.1.2 | 75 | Built 2026-12-07, replaced by 2.1.3 | `2026-12-07_GamepadOS-2.1.2_code75` | `gamepados-v2.1.2-code75` | `app-v2.1.2-code75` |
| 2026-12-08 | 2.1.3 | 76 | Live (the version players have, checked 2026-12-24) | `2026-12-08_GamepadOS-2.1.3_code76` | `gamepados-v2.1.3-code76` | `app-v2.1.3-code76` |
| 2026-12-20 | 2.2.0 | 77 | Built 2026-12-20, never uploaded - replaced by code 78 | `2026-12-20_GamepadOS-2.2.0_code77` | `gamepados-v2.2.0-code77` | `app-v2.2.0-code77` |
| 2026-12-21 | 2.2.0 | 78 | Built 2026-12-21, never uploaded - replaced by code 79 | `2026-12-21_GamepadOS-2.2.0_code78` | `gamepados-v2.2.0-code78` | `app-v2.2.0-code78` |
| 2026-12-21 | 2.2.0 | 79 | Built 2026-12-21, never uploaded - replaced by code 80 | `2026-12-21_GamepadOS-2.2.0_code79` | `gamepados-v2.2.0-code79` | `app-v2.2.0-code79` |
| 2026-12-22 | 2.2.0 | 80 | Built 2026-12-22, never uploaded - replaced by code 81 | `2026-12-22_GamepadOS-2.2.0_code80` | `gamepados-v2.2.0-code80` | `app-v2.2.0-code80` |
| 2026-12-22 | 2.2.0 | 81 | Built 2026-12-22, never uploaded - replaced by code 85 | `2026-12-22_GamepadOS-2.2.0_code81` | `gamepados-v2.2.0-code81` | `app-v2.2.0-code81` |
| 2026-12-23 | 2.2.0 | 85 | Built 2026-12-23, never uploaded - replaced by code 86 | `2026-12-23_GamepadOS-2.2.0_code85` | `gamepados-v2.2.0-code85` | `app-v2.2.0-code85` |
| 2026-12-24 | 2.2.0 | 86 | Built 2026-12-24, never uploaded (crashes when the app is left with a controller open) - replaced by code 87 | `2026-12-24_GamepadOS-2.2.0_code86` | `gamepados-v2.2.0-code86` | `app-v2.2.0-code86` |
| 2026-12-25 | 2.2.0 | 87 | **Live since 2026-12-28**: website, Uptodown update and Google Play (public page checked). Its new store texts did not go live | `2026-12-25_GamepadOS-2.2.0_code87` | `gamepados-v2.2.0-code87` | `app-v2.2.0-code87` |
| 2026-12-30 | 2.2.1 | 88 | Live on the website since 2026-12-30. **Crashes on Samsung (like 2.2.0): never upload to Google Play** | `2026-12-30_GamepadOS-2.2.1_code88` | `gamepados-v2.2.1-code88` | `app-v2.2.1-code88` |
| 2026-12-31 | 2.2.2 | 89 | Built 2026-12-31, never uploaded - replaced by code 90 (keeps the fast touches on other phones) | `2026-12-31_GamepadOS-2.2.2_code89` | `gamepados-v2.2.2-code89` | `app-v2.2.2-code89` |
| 2026-12-31 | 2.2.2 | 90 | Built 2026-12-31, never uploaded - replaced by code 91 (tilt on a table fixed) | `2026-12-31_GamepadOS-2.2.2_code90` | `gamepados-v2.2.2-code90` | `app-v2.2.2-code90` |
| 2026-12-31 | 2.2.2 | 91 | Built 2026-12-31, never uploaded - replaced by code 92 (tilt bar, tablets, late ad, double payment sheet) | `2026-12-31_GamepadOS-2.2.2_code91` | `gamepados-v2.2.2-code91` | `app-v2.2.2-code91` |
| 2026-12-31 | 2.2.2 | 92 | Built 2026-12-31, never uploaded - replaced by code 93 (rating pop-up after 30 minutes) | `2026-12-31_GamepadOS-2.2.2_code92` | `gamepados-v2.2.2-code92` | `app-v2.2.2-code92` |
| 2026-12-31 | 2.2.2 | 93 | Built 2026-12-31, never uploaded - replaced by code 94 (empty brown screen after turning the phone behind the app) | `2026-12-31_GamepadOS-2.2.2_code93` | `gamepados-v2.2.2-code93` | `app-v2.2.2-code93` |
| 2026-12-31 | 2.2.2 | 94 | ready, not uploaded: waits for the owner's PC play test and his word 'works'. Replaces 93 | `2026-12-31_GamepadOS-2.2.2_code94` | `gamepados-v2.2.2-code94` | `app-v2.2.2-code94` |

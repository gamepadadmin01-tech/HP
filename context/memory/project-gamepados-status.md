---
name: project-gamepados-status
description: "Where GamepadOS stands on 2026-12-31: 2.2.0 code 87 on Google Play, 2.2.1 code 88 on the website (both crash on Samsung), 2.2.2 code 94 ready and not uploaded; codes 77-86 and 88-93 must never be uploaded; what each 2.x release contains; branch redesign-flat; never announce an end publicly"
metadata:
  type: project
  updated: 2026-12-31
---

**Source of truth for versions:** `projects/gamepados/RELEASES.md` (+ git tags `gamepados-v<v>-code<c>` in HP and
`app-v<v>-code<c>` in the website repo). Check it before stating a version. A release build = Gradle, then
`tools/check-release.py <v> <c>` (reads the finished files), then `tools/archive-release.py`. Work happens on branch **`redesign-flat`**;
GitHub `main` = latest released code (pushed as `redesign-flat:main`).

**Releases (as of 2026-12-25):**
| Version | Code | What's in it | Status |
|---|---|---|---|
| 2.1.0 | 73 | flat redesign + app in 20 languages ([[project-flat-redesign]], [[project-app-languages]]) | uploaded to Play 2026-11-19, replaced by 2.1.1 before review |
| 2.1.1 | 74 | 2.1.0 + Google "Don't share" stays in app, Wi-Fi optional in manifest, es-ES/pt-PT fixes | built 2026-11-19 "to be sent to Play (Production)" — upload/review result not recorded; ask him |
| 2.1.2 | 75 | Rate + Feedback buttons on the Play page, Settings spacing, slider dots | built 2026-12-07, not uploaded |
| 2.1.3 | 76 | tester program in the app ([[project-tester-program-2026-12]]), crash safety net, blank-screen fix, Play tab card + ad button side by side, vibration check + phone details in feedback ([[project-vibration-check-2026-12-08]]) | **live** (Play review from 2026-12-08; the active version in the portal, checked 2026-12-24). Play listing texts, 20-language release notes and screenshots: `projects/gamepados/releases/2.1.3/` (FINAL-1/2/3 files, play-upload-kit, SCREENSHOTS-TO-UPLOAD, website-and-uptodown; git-ignored, not backed up) |
| 2.2.0 | 87 | the 2.2.0 features (Pack in the app, Turbo, fine sticks), no built-in tester program, no gyro aim; one packet copy per change + immediate stick movement ([[project-wireless-latency-research]]); latency sweep ([[project-latency-sweep-2026-12-23]]). New against 85: tilt on phones with late sensor times, the free players' clock ([[reference-playtime-clock]]), second plan's price on Google Play, wheel mode turns ([[reference-wheel-mode]]). New against 86: the crash when the app was left with a controller open (mine, codes 85/86: a class field named `handler` hid Android's own; live 2.1.3 never had it), Turbo kept in shared layouts (server must be live first), Play note outside India, anti-dead zone in the settings backup, Back closes notifications / free time / "See why?", an incomplete server answer no longer crashes the Account page or signs players out, 143 translations, a PC with a new address is found after 0.7 s instead of 3.5 s | built, checked, archived 2026-12-25 (`releases/2026-12-25_GamepadOS-2.2.0_code87`), **live on the website since 2026-12-28 14:08** (phone test passed), public on Google Play since 28 Dec, Uptodown page still 2.1.3. Codes 77-86 were never uploaded: do not upload them |
| 2.2.1 | 88 | Make with AI button, no layout name on the pad | live on the website since 30 Dec 15:09, not on Google Play; crashes on Samsung |
| 2.2.2 | 94 | Samsung crash fix, empty-screen fix and the fixes in [[project-crash-samsung-touch-window]] | ready 31 Dec, waits for his test |

**History that still matters:** on 2026-10-01 he called 1.4.6 "final", and on 2026-10-23 he stopped active development
("maintenance mode", 1.4.10 last) — both were reversed; he has shipped 1.4.11 → 2.1.3 since and keeps asking for
features. So: build what he asks for, don't push big unasked features or rebrands, and **never say "last version",
"discontinued" or "no more updates"** anywhere public (app, site, listings, release notes, emails).

**Other stores:** Aptoide, Amazon, Indus, APKPure stay on old versions (no ads/billing there). Website APK and Uptodown
APK are built from the `direct` and `uptodown` flavours with each release.

Related: [[project-open-items]], [[project-pc-server]], [[project-camos-status]].

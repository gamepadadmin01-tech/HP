---
name: project-gamepados-status
description: "Where GamepadOS stands on 2026-12-23: latest build 2.2.0 (85), not yet uploaded, release planned for 2026-12-24; 2.1.3 (76) submitted to Google Play review 2026-12-08; what each 2.1.x release contains; branch redesign-flat; development is active again (the Oct 'maintenance mode' is over) but never announce an end publicly"
metadata:
  type: project
  updated: 2026-12-23
---

**Source of truth for versions:** `projects/gamepados/RELEASES.md` (+ git tags `gamepados-v<v>-code<c>` in HP and
`app-v<v>-code<c>` in the website repo). Check it before stating a version. Work happens on branch **`redesign-flat`**;
GitHub `main` = latest released code (pushed as `redesign-flat:main`).

**Releases (as of 2026-12-08):**
| Version | Code | What's in it | Status |
|---|---|---|---|
| 2.1.0 | 73 | flat redesign + app in 20 languages ([[project-flat-redesign]], [[project-app-languages]]) | uploaded to Play 2026-11-19, replaced by 2.1.1 before review |
| 2.1.1 | 74 | 2.1.0 + Google "Don't share" stays in app, Wi-Fi optional in manifest, es-ES/pt-PT fixes | built 2026-11-19 "to be sent to Play (Production)" — upload/review result not recorded; ask him |
| 2.1.2 | 75 | Rate + Feedback buttons on the Play page, Settings spacing, slider dots | built 2026-12-07, not uploaded |
| 2.1.3 | 76 | tester program in the app ([[project-tester-program-2026-12]]), crash safety net, blank-screen fix, Play tab card + ad button side by side, vibration check + phone details in feedback ([[project-vibration-check-2026-12-08]]) | built 2026-12-08, **submitted to Google Play review 2026-12-08** (owner); website APK is in the website repo (pushed), activation in the portal + Uptodown upload still to do. Play listing texts, 20-language release notes and screenshots: `projects/gamepados/releases/2.1.3/` (FINAL-1/2/3 files, play-upload-kit, SCREENSHOTS-TO-UPLOAD, website-and-uptodown; git-ignored, not backed up) |
| 2.2.0 | 85 | the 2.2.0 features (Pack in the app, Turbo, fine sticks), no built-in tester program, no gyro aim, one packet copy per change + immediate stick movement ([[project-wireless-latency-research]]), first controller open without the font stop, and the latency sweep ([[project-latency-sweep-2026-12-23]]): touches on their own thread, faster rumble, no stuck buttons when leaving the app | built + archived 2026-12-23 (`releases/2026-12-23_GamepadOS-2.2.0_code85`), waiting for his play test (test copy with Google scanner is on his phone), **not yet uploaded**; release planned for Thu 2026-12-24. Codes 77-84 were never uploaded: do not upload them |

**History that still matters:** on 2026-10-01 he called 1.4.6 "final", and on 2026-10-23 he stopped active development
("maintenance mode", 1.4.10 last) — both were reversed; he has shipped 1.4.11 → 2.1.3 since and keeps asking for
features. So: build what he asks for, don't push big unasked features or rebrands, and **never say "last version",
"discontinued" or "no more updates"** anywhere public (app, site, listings, release notes, emails).

**Other stores:** Aptoide, Amazon, Indus, APKPure stay on old versions (no ads/billing there). Website APK and Uptodown
APK are built from the `direct` and `uptodown` flavours with each release.

Related: [[project-open-items]], [[project-pc-server]], [[project-camos-status]].

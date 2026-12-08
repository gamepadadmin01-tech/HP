---
name: project-camos-status
description: "CamOS (phone-as-webcam, GamepadOS theme) on 2026-12-08: own folder projects/camos, 1.1.0 (live ads) + 1.1.1 (test ads, closed test) built for the owner to upload, security-camera mode built, Windows 11 only, shared UI/server/key with GamepadOS"
metadata:
  type: project
  updated: 2026-12-08
---

**What:** DroidCam-style app — the phone is a webcam for the PC ("CamOS Camera" virtual camera), in the GamepadOS
theme. Decided 2026-11-21 (the mouse & keyboard app was cancelled the same day). One shared Windows server
([[project-pc-server]]), one account ("OS account"), plans in [[project-payments-and-plans]].

**Folder (since 2026-12-06, HP 5ac5fda):** `projects/camos/` — `apps/android`, `releases/` + `test-builds/`
(git-ignored), `marketing/`, `docs/` (was docs/webcam), `RELEASES.md`, `README.md`. Shared parts stay in gamepados: UI
source `apps/controller-ui/src/camos` (`npm run build:camos` → copy `dist-camos/camos.html` to
`projects/camos/apps/android/app/src/main/assets/dist/index.html`), `pc-server-rs`, tools, website, signing key.
`tools/archive-release.py` is GamepadOS-only. A real `bundleRelease` from the new path wasn't tried at move time (1.1.x
were built after, so it works).

**Versions (`projects/camos/RELEASES.md`):** 1.0.0–1.0.4 never uploaded. **1.1.0 (110)** live AdMob ids — first Play
upload, by the owner. **1.1.1 (111)** Google test ads for the closed testing track only. Neither confirmed uploaded.
Closed test: testers get Premium free until 31 Dec ([[project-tester-program-2026-12]]).

**Features/decisions:**
- Raw camera by default ([[feedback-camos-raw-camera-default]]); 60 fps + heat manager ([[project-camos-60fps-and-heat]]).
- **Security camera** (approved 2026-12-03, built in 1.1.0 + OSapp Server 2.2.8): settings cleanup (≈5 pages,
  "Advanced"), professional PC panel, phone-only CCTV mode with motion clips + pre-roll; storage Phone (default) / PC /
  Automatic; phone storage full = the customer chooses "delete oldest" or "pause". Premium = motion recording + alerts
  (manual recording free). Keep the visible streaming notification. Not yet tested on a real weak phone (his Lenovo
  tab). Remote viewing over the internet is parked ([[project-ideas-parked]]).
- **Windows 11 only** (MFCreateVirtualCamera). Windows 10 deferred 2026-12-02 (plan: DirectShow filter + one smart
  installer); until then store/site/guides say "Windows 11".
- The CamOS UI bundle has not been rebuilt with the CrashGuard safety net yet.

Related: [[project-company-and-naming]], [[project-open-items]].

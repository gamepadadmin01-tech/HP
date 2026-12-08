---
name: camos-own-project-folder-later
description: DONE 2026-12-06 — CamOS now has projects/camos/ (app, releases, test-builds, marketing, docs, RELEASES.md); shared parts stayed in gamepados
metadata:
  node_type: memory
  type: project
  modified: 2026-12-06T14:30:00.000Z
---

Owner asked (2026-12-06) for `projects/camos/` like gamepados/flexsquares; done the same day (HP commit 5ac5fda).

Layout: `apps/android` (was apps/camos-android; signing paths now `../../../gamepados/apps/android-client/`),
`releases/` and `test-builds/` (git-ignored), `marketing/store-graphics-2026-12` + `marketing/closed-test-2026-12`,
`docs/` (was docs/webcam), `RELEASES.md` (CamOS table moved out of gamepados/RELEASES.md), `README.md`.
Root `.gitignore` un-ignores `/projects/camos/`; `projects/camos/.gitignore` is a copy of gamepados's.

Stays in gamepados (shared): CamOS UI source `apps/controller-ui/src/camos` (`npm run build:camos`, copy
`dist-camos/camos.html` to `projects/camos/apps/android/app/src/main/assets/dist/index.html`), OSapp Server
`pc-server-rs` and its releases, tools (JDK/Gradle), website, signing key.

**Why:** each product gets its own home. **How to apply:** new CamOS builds go to `projects/camos/releases/`;
`tools/archive-release.py` is GamepadOS-only and still writes to gamepados/releases. Old RELEASE.md files inside CamOS
release folders still say `apps/camos-android` (historical). Only `gradle help` was run after the move; a real
`bundleRelease` has not been tried from the new path. See [[camos-payments-2026-11-26]].

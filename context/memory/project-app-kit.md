---
name: project-app-kit
description: "The shared app kit (SDK) + app list, built 2026-12-22: find testers for ANY new app from a portal form; shared kill lock, banners, notes, Play rating + update. In CamOS code; GamepadOS adopts later on his word"
metadata:
  type: project
  updated: 2026-12-27
---

**Why:** he disliked the tester program being hard-wired into GamepadOS. A new app must need no new workflow or database
work: people who use his existing Play apps become its testers (new Play account rule: 12 testers x 14 days).

**How a new app gets testers:** portal → Apps & tests → Add an app (name, short id, package) → tick the invite, one line,
last day, which apps show it. Optional Google Group = people add themselves, no pasting into Play Console.

**Pieces**
- Server (website repo): `backend/appList.js` (one JSON list, Setting `appList`), `backend/appTests.js` (`/api/tests`,
  `/me`, `/join`, `/signin`, portal routes), new table `TestJoin` (a person per app). CamOS testers STAY in `TesterRequest`:
  installed GamepadOS versions still use `/api/testers/*`. `/api/app-config?app=<id>` is now per app: notes, banners, tests,
  kill (GamepadOS `appVersionControl`, others `appVersionControlApps`).
- Portal: "Apps & tests"; notifications and banners can be sent to any listed app.
- Website `/testers`: CamOS flow unchanged; `frontend/js/app-tests.js` adds a card for every other open test.
- Page kit: `apps/controller-ui/src/kit/` (README there = how to add it). Test `kit-dom.test.mjs`.
- Languages: `src/kit/i18n` + the missing-word check, both apps ([[project-app-languages]]).
- Android kit, Play build only: `apps/kit-android/PlayKit.kt` (window.PlayKitBridge).
- CamOS uses it all (`StoreKit.kt` per flavour, `kitInfo()`), except `useTesterAccess` (its older program does that).

**Default reward (told him, no objection):** free Premium in the new app until the test ends; no GamepadOS days.

**GamepadOS:** old tester screens removed in 2.2.0 code 81 (2026-12-22); the kit is not added there, so GamepadOS invites nobody to tests yet. `src/camos/useNotes.ts` is now unused (ask before deleting).

**Bug fixed 2026-12-22 (CamOS needs a new bundle to get it):** CamOS bundles `store/appConfig.ts` through CalmShell/PlanPanel, so
every CamOS start also asks app-config as GamepadOS "direct" with an installId, and is counted as a GamepadOS player.

Related: [[project-tester-program-2026-12]], [[project-server-switches]], [[project-camos-status]].

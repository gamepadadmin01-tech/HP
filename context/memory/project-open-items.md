---
name: project-open-items
description: "Everything waiting right now (as of 2026-12-08) — owner actions (uploads, replies, rotation) and Claude follow-ups (install vibration build). CamOS: closed test needs 12 testers × 14 days. Rewrite this file whenever an item is done or added."
metadata:
  type: project
  updated: 2026-12-08
---

**Waiting on the owner:**
- Upload **GamepadOS 2.1.3 (76)** to Google Play (2.1.2 (75) is built but not uploaded; whether 2.1.1 (74) was sent
  and approved isn't recorded — ask him); update RELEASES.md status after Play's decision. Attach the release folder files to a GitHub Release on the tag.
- Upload **CamOS 1.1.2 (112)** (test ads) to the **closed testing** track. Get to 12 opted-in testers (3 so far) and
  keep them 14 days; only then can a live-ads build go to production ([[project-camos-status]]).
- Send the drafted vibration reply to the user Aman ([[project-vibration-check-2026-12-08]]).
- Send the new **Wireless debugging IP:port** so Claude can install the vibration build on his phone (old
  192.168.1.34:3035 no longer connects).
- Confirm the Railway start command is `node start.js`.
- **Secret rotation** after the Railway incident — no record it was done ([[project-website-and-backend]]).
- Code-signing certificate decision ([[project-pc-server]]).

**Claude follow-ups:**
- Install and check the vibration check on his phone (Settings → Feel should show the silent-mode note).
- Check that OSapp Server 2.2.8/2.2.9 are registered in the portal's Releases panel.
- After every piece of work: update memory + graph ([[feedback-memory-and-graphify]]).

**Done recently (keep briefly, then drop):** website pushed 2026-12-08 (tester program, privacy, 2.1.3 APK, Uptodown
badge, navbar + speed); Applyra ASO check done for the 2.1.3 listing (app name chosen, 94c4b11).

Related: [[project-gamepados-status]], [[project-camos-status]].

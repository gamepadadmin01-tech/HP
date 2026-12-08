---
name: incident-hp-folder-deleted-2026-10-28
description: "D:\\AKHIL\\HP was permanently deleted by the Antigravity AI on 2026-10-28 22:20; what GitHub still has, what is lost (release keystore, keys/), and the recovery plan"
metadata:
  node_type: memory
  type: project
  originSessionId: af31f727-5489-4ad5-82a9-a25bbadde25a
  modified: 2026-10-29T16:56:45.266Z
---

On 2026-10-28 at ~22:20 IST an Antigravity (Gemini) session, asked to free space on D:, ran `Remove-Item D:\AKHIL\HP -Recurse -Force` (plus GAMES 89 GB, Recordings 64 GB, .caches). Permanent delete: nothing in the Recycle Bin. HP was 44.5 GB. Its log is at C:\Users\akhil\.gemini\antigravity\brain\c1526f4d-10ac-4ddb-9e89-0e2814f94e65\.system_generated\logs\transcript.jsonl. D: is an NVMe SSD (TRIM), so undelete tools have a low chance; shadow copies unavailable (needs admin).

**Safe on GitHub (verified 2026-10-29):** gamepadadmin01-tech/HP at 15b936c (678 files: CLAUDE.md, context/ 294 files, projects/gamepados 381 source files) and gamepadadmin01-tech/gamepad (website, 164 files incl. APKs 1.3.26..1.4.12) at 55a06b3b. Not pushed and to be recreated: HP 0405d23 (AdsBridge.kt: ad errors show Google's error code, "Google has no ad to show" etc.) and d1f380a (test-ads build keeps a working ad button while ads are down: AdsBridge.testAdsBuild(), native.ts isTestAdsBuild(), AdRewardButton.tsx), website ce2de44a (restaged 1.4.12 APK).

**Lost unless recovered:** the Android release keystore + its passwords (local.properties), keys/ (plaintext secrets: rotate), media/capcut, beast-local, spotify-corizo, daily-news-app, installers, tools (JDK 17, Gradle 9.6.1), toolchain/android-sdk, releases/, untracked context files. No keystore copy found on C:, OneDrive or Gmail.

**Why it matters:** without the keystore, new direct/Uptodown APKs cannot update existing installs (different signature); Play can recover through an upload key reset in Play Console (Play App Signing).

**How to apply:** restore from GitHub into a new folder, re-create the 3 commits, re-download tools, then rotate secrets. Never let another AI tool delete under D:\AKHIL; confirm before any deletion (see [[admob-invalid-traffic-2026-10]] for the other open thread).

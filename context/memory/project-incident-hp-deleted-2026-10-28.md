---
name: project-incident-hp-deleted-2026-10-28
description: "On 2026-10-28 another AI tool (Antigravity) permanently deleted D:\\AKHIL\\HP; it was rebuilt from GitHub; the keystore was later recovered; what stayed lost"
metadata:
  type: project
  updated: 2026-12-08
---

On 2026-10-28 ~22:20 IST an Antigravity (Gemini) session asked to free space on D: ran `Remove-Item D:\AKHIL\HP -Recurse
-Force` (also GAMES, Recordings, caches). Permanent — no Recycle Bin, NVMe TRIM. (CLAUDE.md's "Scars" list covers the
July Antigravity incident and the F: format but not this one.)

**Recovered:** code and context from GitHub (HP + website repos); 3 unpushed commits re-created; tools and SDK
re-downloaded; the **release keystore recovered from his pendrive on 2026-11-04** ([[project-signing-keys]]).

**Lost for good / to treat as exposed:** the old `keys/` folder contents (plaintext secrets → part of the pending
rotation in [[project-website-and-backend]]), `media/capcut`, `spotify-corizo`, `daily-news-app`, installers, old
`releases/`, the Oct latency-research folder, untracked context files.

**Lessons:** this is why Claude pushes HP after every commit (until 2026-11-18 GitHub only had 1.4.12) and why nothing
under D:\AKHIL\HP is deleted without his confirmation. Never let another AI tool delete under D:\AKHIL.

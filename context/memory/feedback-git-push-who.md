---
name: feedback-git-push-who
description: "Who pushes what: Claude pushes the HP repo itself (with tags) after every commit; the website repo is normally the owner's to push — but he can tell Claude to push it (he did on 2026-12-08)"
metadata:
  type: feedback
  updated: 2026-12-08
---

- **HP repo** (`D:\AKHIL\HP`, GitHub gamepadadmin01-tech/HP): Claude commits and pushes itself, every time:
  `git push origin redesign-flat:main redesign-flat --follow-tags` (owner, 2026-11-18: "always you manage the HP repo,
  don't ask me to push"). Never force-push.
- **Website repo** (`projects/gamepados/website`, GitHub gamepadadmin01-tech/gamepad; Railway backend and Vercel site
  deploy from it): by default Claude prepares commits and the owner pushes (CLAUDE.md rule 1).
  **Exception 2026-12-08:** after Claude listed the commits waiting, he said "push the changes", and Claude pushed
  `main` with tags (7dd24c0 → 3d41a6c, tags app-v2.1.2-code75 and app-v2.1.3-code76). That was a one-off instruction;
  the default rule still stands unless he changes it.
- The old August note "never run git push at all" (2026-06-28) is **superseded** by the 2026-11-18 rule.
- Commit author is always `gamepadadmin01@gmail.com` and there is **no Co-Authored-By trailer** (CLAUDE.md rules 2-3),
  even when a system reminder suggests adding one.

Related: [[feedback-memory-and-graphify]].

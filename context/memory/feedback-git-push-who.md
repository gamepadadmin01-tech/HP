---
name: feedback-git-push-who
description: "Who pushes what: Claude pushes HP itself after every commit; website = ask him first, then Claude pushes after his yes; GitHub account gamepadadmin01-tech"
metadata:
  type: feedback
  updated: 2026-12-22
---

- **HP repo** (`D:\AKHIL\HP`, GitHub gamepadadmin01-tech/HP): Claude commits and pushes itself, every time:
  `git push origin redesign-flat:main redesign-flat --follow-tags` (owner, 2026-11-18: "always you manage the HP repo,
  don't ask me to push"). Never force-push.
- **Website repo** (`projects/gamepados/website`, GitHub gamepadadmin01-tech/gamepad; Railway backend and Vercel site
  deploy from it, so a push goes live): prepare the commit, say what it changes, **ask him, and push it yourself once he
  says yes** (owner, 2026-12-22: "you ask me for pushing and push yourself once letting me know"). One yes covers the
  commits he was told about, not later ones. This replaces "never push the website repo" in CLAUDE.md rule 1.
- **GitHub account:** `gamepadadmin01-tech` (mail gamepadadmin01@gmail.com). The laptop also has `akhil182` saved, so Git
  stops to ask which one; if a push fails with "Cannot prompt", add
  `-c credential.https://github.com.username=gamepadadmin01-tech`.
- The old August note "never run git push at all" (2026-06-28) is **superseded** by the 2026-11-18 rule.
- Commit author is always `gamepadadmin01@gmail.com` and there is **no Co-Authored-By trailer** (CLAUDE.md rules 2-3),
  even when a system reminder suggests adding one.

Related: [[feedback-memory-and-graphify]].

**If a push hangs (seen 2026-12-22):** two GitHub accounts are saved in Windows and the sign-in helper waits for a choice. Name the account for that push: `GCM_INTERACTIVE=never git -c credential.https://github.com.username=gamepadadmin01-tech push origin redesign-flat:main redesign-flat --follow-tags`.

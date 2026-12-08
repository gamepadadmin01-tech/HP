---
name: feedback-claude-pushes-hp-repo
description: Claude pushes the HP repo itself (with tags); the owner pushes only the website repo (Railway deploys from it)
metadata:
  node_type: memory
  type: feedback
  originSessionId: d3df3443-14c6-4f3f-a9d7-74989f864024
  modified: 2026-11-18T17:17:16.041Z
---

Owner, 2026-11-18: "always you manage the HP repo, dont ask me to push, i will only handle the website repo".

**Why:** he does not want to handle HP pushes; until that day GitHub had only 1.4.12 (112 local commits unpushed).
**How to apply:** after committing in D:\AKHIL\HP, push: `git push origin redesign-flat:main redesign-flat
--follow-tags` (main on GitHub = latest released code; never force). Never push projects/gamepados/website — prepare
its commits and tell him which ones to push (Railway deploys the backend when he pushes). CLAUDE.md rule 1.
Related: [[feedback-archive-every-release]].

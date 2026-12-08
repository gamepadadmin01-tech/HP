---
name: feedback-challenge-own-code
description: "Akhil's architect rule: don't keep code just because it works or because Claude wrote it — measure; remove what adds nothing; failing honestly beats accepting dead weight"
metadata:
  type: feedback
  updated: 2026-12-08
---

Owner (2026-07-21): "whatever code you write always double check will this code really useful or burden, then try to
change or optimize it rather than just accepting it. If there is no alternative we accept. Failing is better than
accepting."

**How to apply:**
- Judge new code by measurement, not intuition. No measured benefit → remove it and note why, so nobody re-adds it.
- Count hidden costs (machine-wide settings, size, maintenance). Example: `timeBeginPeriod(1)` in the PC server showed no
  latency gain, so it was removed.
- Say plainly when an approach failed and prefer reverting it.
- Same lens for whole subsystems: if something contributes ~2%, question building more of it.
- Measured example from 2026-12-08: the website's "liquid glass" blur/refraction cost 3–9× GPU time for a barely visible
  effect, so it was switched off (see [[project-website-2026-12-08-navbar-and-speed]]).

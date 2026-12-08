---
name: feedback-no-reference-app-in-product
description: "Never name the competitor app used as the design reference inside GamepadOS/CamOS code, comments, tests, strings, store text or commit messages; write our own wording (copyright worry, 2026-11-08)"
metadata:
  type: feedback
  updated: 2026-12-08
---

The flat redesign (Nov 2026) took sizes, spacing and button placement from a competitor app (its screenshots are in
`projects/gamepados/docs/design-reference-2026-11`). Akhil: don't keep any information about it in our app — copyright
worry.

**How to apply:**
- In product code, comments, tests, strings, listings and commits, say "the flat redesign" or nothing. Internal memory
  and docs may keep the history (the protocol notes are in [[reference-remote-gamepad-protocol]]).
- When reusing a layout idea, write our own labels ("Create a layout", "Play time", "Your layouts").
- The PC server still has an internal mutex named after GamepadOS's own old project name ("RemoteGamepad…"). Renaming it
  safely needs two PC releases (the installer's AppMutex must list old + new). Not done — ask before touching.

Related: [[project-flat-redesign]].

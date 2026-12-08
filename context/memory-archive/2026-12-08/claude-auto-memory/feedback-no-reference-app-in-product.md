---
name: feedback-no-reference-app-in-product
description: "Never name or reference the app used as design reference inside GamepadOS code, strings or UI; keep wording our own (owner, 2026-11-08, copyright worry)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 4fcd7f55-0bf4-455d-bd8e-935db89de39f
  modified: 2026-11-08T09:42:07.580Z
---

The flat redesign (Nov 2026) took its text sizes, container style and button placement from a competitor app used as reference. Akhil: "dont keep any information about [it] in our APP as it may cause copyright issues."

**Why:** he worries about copyright/trade dress. Ideas, sizes and layouts are not protected, but exact wording, names and graphics are — and a comment naming the other app reads like copying.

**How to apply:**
- Never write the reference app's name in app code, comments, tests, strings or commit messages; say "the flat redesign" or nothing. Internal memory/docs may keep the history.
- When copying a layout idea, write our own labels. Already changed (2026-11-08): "New custom layout" → "Create a layout", "Time left" → "Play time", "Layouts" → "Your layouts".
- The PC server still has an internal mutex `RemoteGamepadServerSingleton` (from GamepadOS's OWN old project name "RemoteGamepad", invisible to users) — renaming it safely needs two PC releases (installer AppMutex must list old+new). Not done; ask before touching.
- Related: [[gamepados-flat-redesign-next-task]].

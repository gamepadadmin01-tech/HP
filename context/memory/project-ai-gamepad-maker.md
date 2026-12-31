---
name: project-ai-gamepad-maker
description: "AI makes a gamepad: public /mcp address on the server, live since 30 Dec 2026 (Portal 2.2.0); gives a share code for Import from code"
metadata:
  type: project
updated: 2026-12-30
---

- **Live 30 Dec 2026, 10:51, Portal 2.2.0** (website repo `5c04419`, tag `portal-v2.2.0`), after the owner's yes. Code written by Astra (Codex),
  checked by the GamepadOS chat, released from the website chat.
- Address `https://supportportal.gamepad.space/mcp`, POST, no sign-in. Tools: get_gamepad_rules, create_gamepad, get_gamepad. At most 1,000 new
  pads a day (Setting row `mcpDailyPads`), 120 requests a minute per address. Errors are logged as `mcp/...`.
- **No new app needed:** GamepadOS 2.2.0 (87) already has Create a layout > Import from code.
- Checked live: all tools, a real save (test pad "AI Racing Test", code 5YQW7C), reading it the way the app does, sharing gives the same code.
- He tested it on 30 Dec: "it works". On the GamepadOS page (`/gamepados#ai`) since Website 2.3.0, 30 Dec 11:45. No social posts about it yet.
- Claude's free plan allows one custom connector; ChatGPT has custom servers only on some plans.
- **Design rules live (Portal 2.2.1, 30 Dec):** nothing under BACK / GYRO / CALIBRATE, gaps, equal sizes and rows, thumb reach; four examples. Website 2.3.1 shows
  the new Racing example, code GVTCHE. App 2.2.1 (88) file is on the server, not activated yet.
- **Stricter "standard gamepad" rules (31 Dec, his wish), patch ready, not live:** order LB/RB etc., mirrored pairs, home in the middle, plain names, complete gamepad first, `notIncluded` in the answer: `projects/gamepados/docs/ai-gamepads/mcp-standard-gamepad-rules-2026-12-31.patch`, handed to the website chat; needs his yes to go live.
- Way back: files of `portal-v2.1.1` in a new commit (see `website/VERSIONS.md`).
- Loopi 1.8.0 waits on website branch `loopi-1.8.0`, which started before this release: merge `main` into it before releasing it.

See [[project-anekbit-store-plan]], [[project-loopi]].

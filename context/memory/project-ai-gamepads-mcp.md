---
name: project-ai-gamepads-mcp
description: "AI assistants (Claude, ChatGPT) can make a GamepadOS gamepad and give a share code: MCP server at supportportal.gamepad.space/mcp, live since 30 Dec 2026 (Portal 2.2.0), not announced; phone import and real Claude/ChatGPT connection still to test"
metadata:
  type: project
  updated: 2026-12-30
---

- **What:** a public MCP server, no sign-in, `https://supportportal.gamepad.space/mcp`. Tools: get_gamepad_rules, create_gamepad, get_gamepad. The AI saves a normal
  shared layout and gives a 6-character code; the player types it in Create a layout > Import from code. No app change was needed.
- **Why:** idea of a player (support ticket #515c94b4, 30 Dec). He was drafted a reply that promises an update when it is ready: tell that player after the phone test.
- **Built by** Astra 6.3 (Codex) from Claude's prompt, reviewed by Claude, released by the website chat with the owner's yes: Portal 2.2.0, commit 5c04419. Code: `website/backend/mcp.js`, `mcp.test.js`.
- **Limits:** 1000 new AI layouts a day (Setting row `mcpDailyPads`), 120 requests a minute per address.
- **Proven live:** tools answer, a layout was saved ("AI Racing Test", code 5YQW7C).
- **To test:** import 5YQW7C on his phone, then connect from the real Claude and ChatGPT. Nothing announced before that.
- Branch `loopi-1.8.0` in the website repo does not have this release: merge main into it before Loopi 1.8.0 goes out.
- **In the app:** button "Make with AI" beside "Create a layout" on Home, with its own pop-up (his choice, 30 Dec; first it was a row inside Create a layout): link + example to copy, code box; 20 languages; `LayoutDialog.tsx`, test
  `make-with-ai-dom.test.mjs`. In code 88 = 2.2.1, NOT released. Test copy: `projects/gamepados/test-builds/code88-20261230/…AI-BUTTON-TEST-DO-NOT-UPLOAD.apk` (website type, test ads). Copying on a real phone not tried yet.
- **Later idea, not agreed:** "type a game, get a layout" inside the app; each request would cost us money.

See [[project-website-and-backend]] and [[project-open-items]].

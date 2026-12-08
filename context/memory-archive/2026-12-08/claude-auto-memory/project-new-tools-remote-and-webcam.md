---
name: project-new-tools-remote-and-webcam
description: "Owner decided 2026-11-21 to build two new tools after GamepadOS: a mouse & keyboard remote app (first) and a phone-as-webcam app + PC server (second)"
metadata:
  node_type: memory
  type: project
  originSessionId: 098ca271-f21a-4600-9b2d-42a2f07d9a6f
  modified: 2026-11-21T06:38:08.351Z
---

Decided 2026-11-21 after demand research (Play installs: Monect PC Remote 10M+, Iriun Webcam 10M+, spacedesk 10M+;
GamepadOS 1K+). Owner's choices:
- **Separate Play apps, ONE shared Windows server** (the existing Gamepad Server, apps/pc-server-rs) serving GamepadOS,
  the remote app and the webcam app.
- **Mouse & keyboard app first** (reuses ~80% of GamepadOS: pairing, server, input path); webcam second.
- **Webcam: Windows 11 first** (built-in virtual camera API, no driver), Windows 10 later (DirectShow driver like OBS).
- **One account, one Lifetime (₹19 India / $0.50 world) unlocks all three apps.** Check Google Play's rules on
  cross-app entitlements before release (each app should still offer its own Play purchase).

**UPDATE 2026-11-21 (same day):** owner CANCELLED the mouse & keyboard app "for now". Build ONLY the webcam app
(DroidCam-style phone app + PC side), in the SAME THEME as GamepadOS. Webcam decisions above (Win11 first, one shared
server, one Lifetime) still stand.

**Why:** grow reach with cheap, proven categories that need no paid servers (LAN only), instead of new game tools.
**How to apply:** explain each step in plain words before coding (CLAUDE.md); ask behaviour questions first.
Second-monitor idea (spacedesk) parked: too heavy. Related: [[gamepados-next-update-app-languages]].

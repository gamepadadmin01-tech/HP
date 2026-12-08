---
name: project-ideas-parked
description: "Ideas and promises not being worked on right now: Indian-flag icon, AdMob+Unity reward split, 900° wheel mode (built, untested, promised to a customer), iOS/Mac port, mouse & keyboard app (cancelled), CamOS remote viewing, CamOS Windows 10"
metadata:
  type: project
  updated: 2026-12-08
---

- **Indian flag in the app icon** (said 2026-11-05 for "the next update", not started): thin tricolour accent on the G,
  no Ashoka Chakra; make 2–3 options for him to compare before touching any build; check it doesn't push away buyers
  abroad.
- **AdMob small reward + Unity big reward in the Play build** (2026-11-08, parked by him): needs per-network buttons,
  reward sizes in app-config, server crediting by network. Ask reward sizes first. ([[project-ads-setup]])
- **900°/720° wheel mode for truck/bus sims** — promised to a customer (support ticket #1959ade3, 2026-08-24). Built
  2026-08-26 (`MainActivity.unwrapRoll`, before the 1€ filter; never cap the turn count) but **never device-tested**;
  tell the reporter when it's live. Notes: `docs/research/WHEEL_MODE_900_DEGREE.md`.
- **iOS / Mac:** iOS client authored July 2026 (`apps/ios-client`, WKWebView + bridge shim), never compiled — needs his
  MacBook + Xcode. Mac server unresearched (ViGEm is Windows-only).
- **Mouse & keyboard remote app:** cancelled "for now" (2026-11-21). Second-monitor idea parked (too heavy).
- **CamOS remote viewing** (watch from a second phone over the internet; WebRTC + paid TURN fallback, Premium): parked
  2026-12-03.
- **CamOS on Windows 10:** deferred 2026-12-02 (DirectShow filter + one smart installer).
- **Code-signing certificate** for the PC server: a purchase decision ([[project-pc-server]]).

Related: [[project-open-items]].

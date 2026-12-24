---
name: project-ideas-parked
description: "Ideas and promises not being worked on right now: Indian-flag icon, AdMob+Unity reward split, iOS/Mac port, mouse & keyboard app (cancelled), CamOS remote viewing, CamOS Windows 10"
metadata:
  type: project
  updated: 2026-12-12
---

- **Indian flag in the app icon** (said 2026-11-05 for "the next update", not started): thin tricolour accent on the G,
  no Ashoka Chakra; make 2–3 options for him to compare before touching any build; check it doesn't push away buyers
  abroad.
- **AdMob small reward + Unity big reward in the Play build** (2026-11-08, parked by him): needs per-network buttons,
  reward sizes in app-config, server crediting by network. Ask reward sizes first. ([[project-ads-setup]])
- **iOS / Mac:** iOS client authored July 2026 (`apps/ios-client`, WKWebView + bridge shim), never compiled — needs his
  MacBook + Xcode. Mac server unresearched (ViGEm is Windows-only).
- **Mouse & keyboard remote app:** cancelled "for now" (2026-11-21). Second-monitor idea parked (too heavy).
- **CamOS remote viewing** (watch from a second phone over the internet; WebRTC + paid TURN fallback, Premium): parked
  2026-12-03.
- **CamOS on Windows 10:** deferred 2026-12-02 (DirectShow filter + one smart installer).
- **Code-signing certificate** for the PC server: a purchase decision ([[reference-code-signing-options]]).

**Already in the app — do not suggest as new (owner corrected Claude 2026-12-12):** Wheel mode (Settings switch +
lock-to-lock range; customer ticket #1959ade3 asked for it), macros/combo buttons, layout share/import codes, touchpad,
game rumble + test rumble, gyro racing + 3D modes + calibrate, right-stick sensitivity presets, 4 players, layout backup.
The on-controller latency badge was REMOVED on purpose 2026-10-01 (re-rendered the pad 5x/s) — don't re-propose it.
Before suggesting features, grep controller-ui (CalmSettings.tsx, App.tsx, i18n/strings.en.json) first.

Related: [[project-open-items]].

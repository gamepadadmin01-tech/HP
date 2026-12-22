---
name: reference-applyra-connector
description: "Applyra = the claude.ai ASO connector he added (Play/App Store keyword ranks, difficulty, competitors, listing score, metadata simulation); used for the 2.1.3 Play listing"
metadata:
  type: reference
  updated: 2026-12-22
---

Applyra (https://www.applyra.io/api/mcp) is connected as a claude.ai connector; its tools appear as
`mcp__a0dc1949-…__get_aso_health`, `check_metadata`, `inspect_keyword`, `list_competitors`, `simulate_metadata`, etc.
(load them with ToolSearch "applyra" / "aso"). Owner (2026-12-07): "it has everything about our app and what needs to be
improved for more installs and reach."

Used on 2026-12-07/08 for the 2.1.3 listing: English app name "GamepadOS: Wireless PC Gamepad" (score 58 vs 57),
full description with "phone" once, keywords wireless / USB gamepad / custom layouts. Tracking added in 7 markets (IN en-IN/hi-IN, BR, TR, RU, MX, ID). Title tests (US): Wireless PC Gamepad 58, PC Phone Controller 57, PC Game Controller 57, PC Gamepad & Gyro 55, USB Gamepad for PC 54, Gamepad for PC 50. Play caps screenshots at 8 per device type, so "8 of 18 slots" can only be filled with tablet images. Use it again for CamOS's listing
and after each release. Report findings in plain words.

Status check 2026-12-10 (app id 633871, US en-US; the 2.1.3 listing was already live in Applyra, update detected 2026-12-08):
visibility score 55 → 72 (Dec 9) → 74 (Dec 10); ASO health 64 (coverage 73, targeting 63, appeal 57, tier 1 Emerging).
Other markets: hi-IN 73, tr-TR 71, id-ID 71, ru-RU 68, es-419 63, pt-BR 62, en-IN 64. No ratings yet (score null) holds appeal down.
US ranks: "pc gamepad" 2, "usb gamepad" 2, "wireless game controller" 6, "gamepad manager" 7, "gamepad" 10, "wi-fi game controller" 17,
"android to pc controller" 20, "phone controller" 44, "cloud gaming controller" 59. Not ranked: "gyro steering" (difficulty 8, traffic 49 = easiest win),
"custom layout controller", "bluetooth controller". Short-description tests 2026-12-10 (live text "Low latency over Wi-Fi or USB cable, gyro steering, layout editor. No dongle." already has gyro steering, = 64, field score 100):
only one variant beat it: "…gyro steering, touchpad. No dongle." = 65 (editor, difficulty 91, dropped). Others 61-64: "Gyro steering and low latency over Wi-Fi or USB. Custom layouts, no dongle." 63;
"Gyro steering, touchpad, custom layouts. Low latency over Wi-Fi or USB cable." 64; "Gyro steering, USB cable, Wi-Fi, custom layouts. Low latency, no dongle." 64; leading with "Gyro steering gamepad…" 62-63 (repeats title words); "PC gamepad with gyro steering…" 61.
Check 2026-12-11: visibility 73 (holding; 52-58 before 2.1.3). US ranks: pc gamepad 2, usb gamepad 3, wireless game controller 7, gamepad manager 7, gamepad 10, wi-fi game controller 12, android to pc controller 19, phone controller 37, cloud gaming controller 54, low latency controller 88; gyro steering still unranked. Remote Gamepad leads most terms. Morning brief: projects/gamepados/docs/aso/applyra-brief-2026-12-12.md (suggests: first ratings, "gyro steering" early in description, untrack junk terms, add CamOS later).
Applyra rate-limits parallel calls: run simulate_metadata one at a time. Untracked 2026-12-12 (owner said yes, note added in Applyra): latency, pc, wifi setup, amazon luna setup, controller
battery, guest mode gaming, cloud direct wifi. 13 terms left on the US app.

Check 2026-12-21/22, all listing languages: report `projects/gamepados/docs/aso/play-languages-report-2026-12-22.md` (live = English + 19; Arabic not uploaded;
zh-TW live text has a stray "salaried"; change Korean name and short texts for BR, MX, RU, TR, PT, UA; keep the rest). Owner decides when it goes to the GamepadOS chat.
US ranks 2026-12-21: pc gamepad 2, wireless game controller 6, usb gamepad 7, gamepad 11, phone controller 57, gyro steering unranked.

Related: [[project-app-languages]], [[project-company-and-naming]].

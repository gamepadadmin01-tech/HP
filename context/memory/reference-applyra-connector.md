---
name: reference-applyra-connector
description: "Applyra = the ASO connector (Google Play search ranks, listing points, trial listings). 26 Dec 2026: names and short texts of the 2.2.0 listing tested and chosen, files ready, not live; how to use the tool cheaply, app ids, US ranks"
metadata:
  type: reference
  updated: 2026-12-30
---

Applyra (https://www.applyra.io/api/mcp) is a claude.ai connector; tools `mcp__a0dc1949-…__simulate_metadata`, `check_metadata`, `inspect_keyword`, `list_keywords` … (load with
ToolSearch). Owner (2026-12-07): "it has everything about our app and what needs to be improved for more installs and reach."

**Listing for 2.2.0 (26 Dec 2026): ready, NOT live.** About 175 trial listings in 21 markets, then 9 new app names (ko, pl, it, pt-PT, es-ES, es-419, fr, pt-BR, tr) and 14 new short
texts (those + ru, uk, hi, id, zh-TW). Points up in all 14, most in Korean 55 → 78, Polish 54 → 72, Italian 67 → 77. English, Japanese, German, Vietnamese, Thai, zh-CN stay.
Report with all texts and points: `projects/gamepados/docs/aso/listing-2.2.0-2026-12-26.md`. Built by `marketing/store-listing-2.0/update-2.2.0.py` (names and short texts at the top;
checks all limits); files to paste or import: `releases/2026-12-25_GamepadOS-2.2.0_code87/store-listing/`. They go live only together with app 2.2.0. No native speaker has read them.
After about two weeks live: compare ranks and points per language.

**AI feature, tested 30 Dec:** in the name 58 (-6), in the short text 63 (-1), in the full text 64 (same). So only the full text, with 2.2.1: `docs/aso/ai-feature-2.2.1-2026-12-30.md`. On 30 Dec none of the 2.2.0 texts was on the public page.

**App ids:** 633871 US en-US, 685348 en-IN, 685359 hi-IN, 685370 pt-BR, 685381 tr-TR, 685392 ru-RU, 685403 es-419 (MX), 685414 id-ID. Other languages can be tested without an id
(give country + lang); those points only compare inside one language.
**Cheap use:** never `list_applications` (huge answer); `simulate_metadata` one or two at a time (parallel calls are refused); `check_metadata` for lengths and forbidden words.
Do not track or untrack words, or change anything else in his account, without his yes (13 terms on the US app since 2026-12-12).

**US ranks 26 Dec:** pc gamepad 2, wireless game controller 5, usb gamepad 6, mobile gamepad 7, pc joystick 8, gamepad 8, virtual gamepad 11. "joystick" alone (searched 58 of 100): not in
the first 20. Points US 64 (coverage 73, targeting 63, appeal 56). Biggest gap is not words: the store page has no ratings.
What is known from tests: the English name "GamepadOS: Wireless PC Gamepad" is still the best; "gyro steering" is an easy word we do not rank for; Play takes 8 pictures per device type.

Older report: `docs/aso/play-languages-report-2026-12-22.md`. Related: [[project-app-languages]], [[project-company-and-naming]], [[project-store-pictures]].

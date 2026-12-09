---
name: reference-applyra-connector
description: "Applyra = the claude.ai ASO connector he added (Play/App Store keyword ranks, difficulty, competitors, listing score, metadata simulation); used for the 2.1.3 Play listing"
metadata:
  type: reference
  updated: 2026-12-09
---

Applyra (https://www.applyra.io/api/mcp) is connected as a claude.ai connector; its tools appear as
`mcp__a0dc1949-…__get_aso_health`, `check_metadata`, `inspect_keyword`, `list_competitors`, `simulate_metadata`, etc.
(load them with ToolSearch "applyra" / "aso"). Owner (2026-12-07): "it has everything about our app and what needs to be
improved for more installs and reach."

Used on 2026-12-07/08 for the 2.1.3 listing: English app name "GamepadOS: Wireless PC Gamepad" (score 58 vs 57),
full description with "phone" once, keywords wireless / USB gamepad / custom layouts. Tracking added in 7 markets (IN en-IN/hi-IN, BR, TR, RU, MX, ID). Title tests (US): Wireless PC Gamepad 58, PC Phone Controller 57, PC Game Controller 57, PC Gamepad & Gyro 55, USB Gamepad for PC 54, Gamepad for PC 50. Play caps screenshots at 8 per device type, so "8 of 18 slots" can only be filled with tablet images. Use it again for CamOS's listing
and after each release. Report findings in plain words.

Related: [[project-app-languages]], [[project-company-and-naming]].

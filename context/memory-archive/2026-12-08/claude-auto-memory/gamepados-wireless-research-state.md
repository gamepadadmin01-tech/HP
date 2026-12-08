---
name: gamepados-wireless-research-state
description: "Where the Wi-Fi latency research stands (2026-10-10): what is proven, the dev test build, and how to resume"
metadata:
  type: project
---

State of the wireless-latency research in `projects/gamepados/research/` (details: `15_results.md` R8–R14, `GATE_REPORT.md`, `RUNBOOK_phase1.md`).

- PC keep-awake uplink (50 datagrams/s) removes the ~100 ms delivery comb ONLY while the phone sends slowly (idle, 30 fps): confirmed 2×2 in mixed order (R12). With sticks/buttons active (~320 fps) it makes no measurable difference (R14).
- What remains under load: ~55 gaps ≥100 ms/min and ~70 ms delay variation, cause unknown.
- A debug-only test build of the app exists (`research/testbuild/GamepadOS-dev-testpattern.apk`, package `com.gamepad.client.dev`, installed on his phone): the PC can make it hold A and circle the stick via `GAMEPAD_TESTPATTERN_FILE`. Release builds do not contain this code.
- 2026-10-11/12 unattended session: with NO server running, ICMP to the phone over his hotspot already shows ~3.4 % of echoes >=100 ms (R15), so the residual tail is the radio link, not our code. Wi-Fi tuner (scan-off/streaming) ON vs OFF under load: no measurable difference over 17 arms (R16). His PC adapter is a Realtek RTL8852BE with Leisure Power Save = Auto (R17).
- Next steps need him: disable the adapter's Leisure Power Save and rerun the ICMP probe; try another hotspot band/channel or the router; USB debugging was off so no phone-side changes possible.
- Nothing is shipped or committed from this research; 2.1.5 is undecided.

**Why:** he asked to save progress and resume later; this saves re-deriving the state.
**How to apply:** start from RUNBOOK_phase1.md "STATUS 2026-10-10". Ask before CPU-heavy runs (see [[feedback-dont-load-his-laptop]]); related [[gamepados-final-update-1-4-6]].

---
name: project-wireless-latency-research
description: "What is known about GamepadOS input latency over Wi-Fi: the stack is already ~10-18 ms; L4S/MPTCP/LTE/FEC rejected; the remaining spikes come from the radio link, not our code; research paused since Oct 2026"
metadata:
  type: project
  updated: 2026-12-08
---

**Stack (Aug 2026):** phone UI in the WebView → C++ NDK UDP engine (`gamepad-engine.cpp`: 2 ms poll, send-on-change +
~30 Hz keep-alive, 3× spread duplication) → Rust server → ViGEm. Measured **10–18 ms** finger→game on tuned 5 GHz;
the native input path ("Phase 3") is 3.7× faster than the JS path. Details: `docs/research/WIFI_LATENCY_RESEARCH_2026-08-28.md`
and the archived memory `context/memory-archive/2026-12-08/context-memory/project_realtime_latency_stack.md`.

**Decided — don't research or build again:** L4S/ECN (keep TOS 0xB8, ECN bits 00), MPTCP, Wi-Fi + LTE dual path (only
as failover), Reed-Solomon/block FEC, raising `CHANGED_PACKET_REDUNDANCY`, ML. The real gap is **no field telemetry**.

**Oct 2026 findings (R8–R17):** a PC keep-awake uplink (50 datagrams/s) removes the ~100 ms delivery comb only while the
phone sends slowly; under load it changes nothing. ICMP over his hotspot with no server running already shows ~3.4 %
echoes ≥100 ms → the residual spikes are the radio link. His PC adapter: Realtek RTL8852BE, Leisure Power Save = Auto.
Next steps need him (disable Leisure Power Save, try another band/router). Nothing from that research was shipped.
The Oct research folder (`projects/gamepados/research/`) is **not on disk any more** (lost in the 2026-10-28 deletion or
never restored); a debug test-pattern APK (`com.gamepad.client.dev`) may still be on his phone.

**How to apply:** ask before CPU-heavy runs ([[feedback-laptop-care]]); measure before optimising
([[feedback-challenge-own-code]]).

Related: [[project-pc-server]], [[reference-wire-protocol]].

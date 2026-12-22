---
name: project-wireless-latency-research
description: "What is known about GamepadOS input latency over Wi-Fi: the stack is already ~10-18 ms; L4S/MPTCP/LTE/FEC rejected; the remaining spikes come from the radio link, not our code; research paused since Oct 2026"
metadata:
  type: project
  updated: 2026-12-13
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

**2026-12-13 — "stalls in F1 25 over Wi-Fi, fine on LAN cable" (owner report; investigation, nothing fixed yet):**
- Ruled out by measurement: the 2.3.0 ARP "introduce" rounds (`announce.rs`, ~250 lookups per round) do NOT disturb the PC's
  Wi-Fi — router ping every 0.1 s stayed median 2 ms, no spike >63 ms, with rounds running (`GAMEPAD_ANNOUNCE=1 pc-server-rs
  --dry-run --no-gui --no-ws --no-qr` runs only that module). ~250 tiny frames per round is also too little airtime to matter.
- Not regressions: phone's Wi-Fi low-latency lock + multicast lock (since before Aug); C++ send loop / server receive loop
  unchanged since Oct (1.4.8: 8 ms active keep-alive while anything is held = ~125 pps each way).
- His PC adapter now: Realtek RTL8852BE, Leisure Power Save **Low**, **Multi-Channel Concurrent Enabled**, Roaming Middle, 5 GHz
  ch 36, signal 90 %, SSID "SAINIVAS BSNL". MCC time-slices the radio between channels when a second Wi-Fi link exists.
- The server's own 5 s stats lines in `%LOCALAPPDATA%\GamepadServer\server.log` (gaps>50/100/250 ms, longest, stale) are the
  only field data; the log held only the 2026-12-09 test sessions (a 460 s Wi-Fi run: bursts of >100 ms gaps every ~15 s, one
  burst of 38 gaps + 2 stale at ~80 s, then calm). F1 25 sessions are not in it.
- Next: ask him which input feels slow (buttons vs gyro wheel), roughly how often, which app/server version; then a recorded
  F1 session. Candidate A/B (needs admin on his PC): MCC off, Leisure Power Save off, Windows power plan "maximum performance".

- **Recordings (2026-12-13, `recorder.rs` in OSapp Server, log `%LOCALAPPDATA%\GamepadServer\connection-record.log`):** 4 h F1 run:
  PC Wi-Fi link constant 89 % / 866 Mbps; ~5 % of seconds had a 60 ms+ hiccup (mostly 60-99 ms); **23 freezes of ~520 ms**
  (a pile of 32 frames arriving together, phone's own send gaps small = frames HELD on the way, ~1 per 10 min); 374 hiccups where
  the phone itself paused 60-240 ms. Final 1 h run with a router-ping probe (PC card <-> router, 10/s): 3 freezes of ~520 ms,
  router replies NORMAL at all 3 -> the hold is on the phone's side of the link (phone radio scan / power management) or the
  phone-to-router hop, not the PC card. PC card itself: 7 slow (>=100 ms) of 37 082 probes, no match with the freezes.
  Next: phone-side Wi-Fi event log + check the app's low-latency Wi-Fi lock is really held (needs the POCO on USB); phone
  settings to test (Wi-Fi scanning / smart network switch / battery saver off). Nothing shipped for it yet.
- **Waiting on the owner (2026-12-13 evening):** test APK `test-builds/GamepadOS-2.1.3-code76-2.2.0-phone-recorder-TEST.apk` is installed on
  his POCO (DAIFEYGEKB89V4QG; phone and PC clocks agree within 1 s). `ConnectionLog.kt` writes
  `/sdcard/Android/data/com.gamepad.client/files/connection-log.txt` (ACK-SILENCE >=120 ms, Wi-Fi scan/rssi/state events, thermal, battery saver,
  wifi-lock state, minute lines). Still to do: (1) he connects once with the cable in so I confirm the file exists, (2) he unplugs and plays F1
  over Wi-Fi 30-45 min (PC test server `GamepadServer-2.3.0-recorder2-TEST.exe` records router pings + stalls), (3) I `adb pull` the phone file and
  line it up by time with the PC `connection-record.log`. Then fix the cause on the phone side (scan / power save / lock not effective).
- **Swarm research 2026-12-13 (7 read-only agents):** (1) PC receive thread blocked is RULED OUT (newest frame in each 32-pile is itself ~500 ms old; piles are
  16/32/64 = hold length / the phone's heartbeat spacing). (2) Phone engine has no 500 ms timer; frames are held AFTER send(). (3) Big events happen ONLY while the
  phone sends slowly (30-60 frames/s: idle 33 ms, or 16 ms while the game rumbles); 0 events in 81 min at ~110/s (8 ms active heartbeat) - P~6e-6. (4) The 60-150 ms
  hiccups sit on a rigid 14.32 s grid (= 140 x 102.4 ms beacon TU), the big ones are ~5 beacons (512 ms): a Wi-Fi radio dozing between sparse frames and waking in
  beacon steps (PC card Leisure power save is the prime suspect; my 10/s router ping may have kept it awake - 3 events/h with ping vs ~6/h without). Other findings:
  since 2.2.0 gyro/touch can send 360-600 pkts/s (3x redundancy per 12-bit change) - cap it; ADPF reported after every send; recorder writes files on the recv thread
  (move to a thread); announce ARP flood 2.3.0 not matching. TEST BUILD `test-builds/GamepadOS-2.1.3-code76-2.2.0-steady-heartbeat-TEST.apk`: heartbeat always 8 ms
  (STEADY_HEARTBEAT_NS in gamepad-engine.cpp). Next: install (phone must be plugged in), he plays one F1 Wi-Fi session, I compare big-event count with the PC log.
  If it fixes it: ship 8-10 ms heartbeat while streaming + cap analog redundancy; also try PC power plan "wireless adapter max performance"/driver power save off.
**How to apply:** ask before CPU-heavy runs ([[feedback-laptop-care]]); measure before optimising
([[feedback-challenge-own-code]]).

Related: [[project-pc-server]], [[reference-wire-protocol]].

**2026-12-21 — steady 8 ms heartbeat tested in a real game (phone steady8ms APK + PC test exe, PC connection-record.log):**
it did NOT stop the stalls. Router Wi-Fi 14:32-14:58: the PC got only ~45-50 of the ~125 frames/s, 152 stall-seconds in 26 min
(max 547 ms; PC's own pings to the router also spiked 100-150 ms). Phone hotspot 2.4 GHz: stalls nearly every second, 300/368
on 102.4 ms beacon steps (max 1 s). Hotspot 5 GHz: first minute clean, then 245-315 ms bursts, 51 stall-seconds. USB tether:
0 stalls in 35 min, ≤24 ms. Verdict (PC session + app session): the radio link and the PC's Realtek RTL8852BE, not our code.
Phone log (connection-log.txt) was OFF for this run: it needs the file `files/connection-log.on`, created on his phone 2026-12-21.
Open: PC saw two live sessions at once in hotspot/tether segments (rates 214-520/s); the engine sends on ONE socket, so check
whether a stale hotspot session plus the tether session both stayed active. Test server didn't log its stdout lines (PC session).

**2026-12-21 evening — the automatic LINK TEST exists (no F1 needed):** phone test APK `-PlinkTest=1` (cpp/linktest.h; start by
pushing `files/linktest.cmd` = "<slot s> <rounds> <variants>") + PC `GamepadServer-LINKTEST-DO-NOT-UPLOAD.exe` (linktest.rs,
needs link_test.on; pads never written; report %LOCALAPPDATA%\GamepadServer\link-test-*.txt). Phone result: files/linktest-<id>.txt.
Owner only pairs/connects; keep screen awake with `adb shell input keyevent 59` every 3 min (HyperOS blocks settings writes).
Run 1 (home 5 GHz, clean air, PC tuning on, pings ≤6 ms), 3×90 s per variant: loss ~0 for all. adaptive: 177 fps, gaps>100: 2,
tap p95 27.8 ms. steady8: 211 fps, gaps>100: 0 (longest 88 ms). adaptive-red1 (1 copy/change): 95 fps (half), 0 lost, tap
p95 24.6 / worst 34 ms (best), piles of 5-15 frames 15 vs 3381 → the 3× copies only clump in the air on a good link.
Still to test: a bad link (2.4 GHz hotspot), where copies may matter.
Run 2 (phone hotspot 5 GHz): 0 lost everywhere; 100-250 ms holds 9 (3 copies) / 4 (2 copies) / 0 (1 copy); worst tap 190/119/12 ms.
Run 3 (hotspot 2.4 GHz): ~1 hold/s of ~100 ms on beacon steps for ALL variants (radio power-save; PC pings stall too);
lost 0/6/0; tap p95 59/72/61 ms. **Verdict (app + PC sessions, 2026-12-21): ship CHANGED_PACKET_REDUNDANCY = 1** — copies never
rescued a frame on any network, cause piles/holds on 5 GHz, halve traffic. 2.4 GHz needs the band changed, not the send policy.

**2026-12-22 — stick delay fixed, ships in 2.2.0 code 80.** Android held finger MOVES for the next screen refresh (touch-down and
gyro were never affected; the old timer only measured touch-down, so nobody saw it). `NativeInputEngine.kt` now calls
`requestUnbufferedDispatch` and caps move sends at 4 ms (`MOVE_MIN_GAP_NS`, a late flush sends the last position). Same phone, same APK,
stick circles: position age avg 4.9 -> 1.3 ms, p95 10 -> 2-3 ms; updates ~115 -> ~230/s; one >60 ms gap in each ~40 s mode, home 5 GHz.
Not yet confirmed in a real game. Re-measure any time: `setprop log.tag.GPMMove DEBUG` (logs "move age" under tag GPM);
`setprop log.tag.GPBuffered DEBUG` = old behaviour; lift the finger after switching; set both to INFO when done.
Next idea, unmeasured: the PC sends fewer ACKs (they share the air); do it with the PC server session and the link test.
A new LINKTEST build needs an explicit 3-copy variant: "adaptive" now equals 1 copy.

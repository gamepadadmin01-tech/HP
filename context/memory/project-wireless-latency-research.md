---
name: project-wireless-latency-research
description: "GamepadOS over Wi-Fi: where the remaining pauses come from (home router goes silent 60-95 ms every 14.34 s, PC Wi-Fi card asleep after the laptop wakes, 2.4 GHz holds), what was fixed in our code, what never to research again, and the tools to measure it"
metadata:
  type: project
  updated: 2026-12-23
---

**In short:** the app's own delay is a few ms ([[project-latency-sweep-2026-12-23]]). The pauses that are left come from the radio link, not our code.
Nothing more to change in the app for them.

**Where the pauses come from (each one measured)**
1. **His home router goes silent for 60-95 ms every 14.34 s** (= 140 beacons of 102.4 ms). Proven 2026-12-23 20:06 with no phone connected and no
   server running: 9 of 9 slow router answers on the beat (strength 0.99). The same beat is in his recordings: 13 Dec (0.70-0.80), 21 Dec link test at
   home (0.78). On the phone's hotspot (5 GHz, same PC and phone) it is absent: 7 pauses in 17 min instead of ~70. Background scan off + streaming
   mode on the PC do not remove it. This is the old item "pauses of ~0.1 s over Wi-Fi while nothing is pressed". Router: BSNL fibre box with Realtek
   software (login page /admin/login.asp), 5 GHz channel 36, one access point. To try, only he can log in: fixed channel instead of Auto, and any
   "auto channel" / "band steering" / "neighbour scan" switch off; then run the tool below again.
2. **PC Wi-Fi card in power saving after the laptop wakes from sleep.** 22 Dec 20:27-20:32: updates arrived only in 102.4 ms steps and about 2 of 3 never
   arrived, while the PC's own pings were perfect. Cured by the reconnect at 20:32:34. The server's Wi-Fi tuning was on and did not help. PC-side idea:
   notice this pattern (arrivals on 102.4 ms steps + missing frames) and say "switch the PC's Wi-Fi off and on".
3. **22 Dec 20:38-22:00: 2-3 pauses of ~0.2 s, one second apart, every ~122 s**, also without a phone. PC or router; cause unknown; not seen on 23 Dec.
   Not the server's "introduce" rounds (measured: one round = 246 lookups in 12.7 s, slowest router answer 52 ms).
4. **2.4 GHz:** holds of ~100 ms about once a second for every way of sending. Use 5 GHz or USB tethering (0 pauses in 35 min).
5. ~0.5 s freezes (13 Dec, about 1 per 10 min, only while the phone sends slowly): frames held after the phone sent them, router answers normal.

**Fixed in our code:** 1 copy per change instead of 3 (code 80; the copies never rescued a frame on any network and caused piles), finger moves sent at
once (code 80), touches on their own thread + send at once (code 84/85), old tilt never repeated (12 Dec).

**Decided, don't research or build again:** faster idle keep-alive (steady 8 ms: tap delay no better, 0 vs 2 pauses in 4.5 min, did not stop the
stalls in a real game), more copies, L4S/ECN (keep TOS 0xB8, ECN bits 00), MPTCP, Wi-Fi + mobile dual path, FEC, ML, PC keep-awake uplink.
Deliberate: 8 ms keep-alive while something is held, 33 ms idle, 30 ms minimum press, 20 ms hold on the PC.

**Tools**
- `projects/gamepados/tools/wifi-beat.py <seconds> <router>`: finds a regular silence in the link itself; no admin, changes nothing. 240 s is enough.
- PC recorder (test server only): `%LOCALAPPDATA%\GamepadServer\connection-record.log`. Its label "PHONE stopped sending" also shows when frames were
  LOST on the way: look at arrivals on 102.4 ms steps before blaming the phone.
- Link test: phone APK `-PlinkTest=1` + PC `GamepadServer-LINKTEST` (needs link_test.on); start by pushing `files/linktest.cmd`; reports
  `link-test-*.txt`. Its taps are almost all during driving, so tap numbers say nothing about "after idle". Never start it without a LINKTEST server.
  "adaptive" now equals 1 copy.
- Phone log: `connection-log.on` in the app's external files folder (exists on his phone since 21 Dec) -> `connection-log.txt`. Players have none.
- Stick timing: `setprop log.tag.GPMMove DEBUG`, old behaviour `GPBuffered`; old touch path `GPTouchMain`. Set to INFO when done.

**Link test results (21 Dec, home 5 GHz, 270 s each):** adaptive 3 copies p95 27.8 ms / 2 pauses >100; steady 8 ms p95 29.2 / 0; adaptive 1 copy
(ships) p95 24.6 / 2. Hotspot 5 GHz, 1 copy: 0 pauses, worst tap 12 ms.

**Open:** fewer ACKs from the PC (they share the air), with the PC session and the link test, when he starts the test server.

**How to apply:** ask before CPU-heavy runs ([[feedback-laptop-care]]); measure before optimising ([[feedback-challenge-own-code]]).
Related: [[project-pc-server]], [[reference-wire-protocol]].

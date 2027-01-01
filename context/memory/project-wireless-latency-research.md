---
name: project-wireless-latency-research
description: "GamepadOS over Wi-Fi: main cause of \"laggy at the start, good, laggy again\" was our own PC server calling 61 addresses at once (2.3.0-2.4.1, repaired in 2.4.2); where the remaining pauses come from (home router silent 60-95 ms every 14.34 s; the phone's own Wi-Fi search every 122 s while it is the hotspot; 2.4 GHz holds), the 5 minutes stuck on broadcast of 22 Dec, what was fixed in our code, what never to research again, and the tools to measure it"
metadata:
  type: project
  updated: 2026-12-28
---

**In short:** the app's own delay is a few ms ([[project-latency-sweep-2026-12-23]]). Our PC server disturbed the Wi-Fi until 2.4.1 (point 0, repaired in 2.4.2). The pauses that are
left after that come from the radio link, not our code.

**Where the pauses come from (each one measured)**
0. **Our PC server, 2.3.0 to 2.4.1 (found 2026-12-25):** `announce.rs` asked 61 addresses "who is there?" at the same instant, once a second for 12 s, then paused 10 s (60 s with a
   phone connected). The router repeats every call to all devices and holds everything else meanwhile: right after a burst 5.6 % of its answers took over 20 ms, without 0.2-0.4 %. Fits
   his words "laggy at the start, then very good, then laggy again". Repaired in 2.4.2: one call at a time, silent for 15 s when a phone connects, one a second during play (measured:
   no more slow answers). All players with 2.3.0 have the bursts until 2.4.2 is live. Not yet proven with his phone: December recordings show no ~70 s beat in long pauses, so
   it may not be the whole story. Phone side in code 87: a PC that never answered is searched by broadcast after 0.7 s instead of 3.5 s.
   Excluded the same day: battery saving, the PC card sleeping between packets, Windows' network search once a minute, refused gamepad writes. The test pages stutter by themselves
   (hardwaretester.com blocks itself for up to 0.2 s in its first 8 s; webcammictest.com fades its numbers 150 ms). The PC card searches for networks about every 30 min (cause unknown).
1. **His home router goes silent for 60-95 ms every 14.34 s** (= 140 beacons of 102.4 ms). Proven 2026-12-23 20:06 with no phone connected and no
   server running: 9 of 9 slow router answers on the beat (strength 0.99). The same beat is in his recordings: 13 Dec (0.70-0.80), 21 Dec link test at
   home (0.78). On the phone's hotspot (5 GHz, same PC and phone) it is absent: 7 pauses in 17 min instead of ~70. Background scan off + streaming
   mode on the PC do not remove it. This is the old item "pauses of ~0.1 s over Wi-Fi while nothing is pressed". Router: BSNL fibre box with Realtek
   software (login page /admin/login.asp), 5 GHz channel 36, one access point. To try, only he can log in: fixed channel instead of Auto, and any
   "auto channel" / "band steering" / "neighbour scan" switch off; then run the tool below again.
2. **Every 122-123 s, 2-4 pauses of 0.1-0.2 s one second apart: very likely the PHONE searching for Wi-Fi networks.** First seen on his phone's hotspot,
   only while he used the phone (21 Dec 18:41-20:02, 22 Dec 20:38-20:58 and 21:25-22:00); gone while the phone
   lay unused (21:01-21:23). **On 28 Dec also on home Wi-Fi** (13:35:27, 13:37:30, 13:39:33, 13:41:36, 13:43:38; the phone itself sent nothing for 100-157 ms, the router
   answered the PC within 50 ms), so it is not only a hotspot matter: a point for the app chat. The server's Wi-Fi tuning went off and on in between without any difference, so not the PC, and not
   the server's "introduce" rounds. To test on purpose: phone's Wi-Fi switch OFF while its hotspot is on. If that cures it, it is a tip for players.
3. **22 Dec 20:27-20:32 at home: the phone was stuck on broadcast** (not a pause, a failed connection; this was his "unable to connect"). Windows had
   just RESTARTED (20:23:43-20:24:34, no wake from sleep); same PC address, network Private, no firewall change. For 5 minutes only the phone's
   broadcast copies reached the PC (arrivals on 102.4 ms steps, 2 of 3 lost) while the router answered 598 of 598 pings within 39 ms. The phone leaves
   broadcast at the first answer it hears, so direct traffic between phone and PC failed in BOTH directions, and the PC window still counted the phone
   as connected. It ended when the PC changed networks. Cause can't be proven any more, probably the router's forwarding after the PC's restart. Our PC
   code answers broadcast packets correctly (checked). Cure: Wi-Fi off and on. The phone's own `connection-log.txt` (read 24 Dec) agrees: 20:27:34-20:32:14 it sent
   113-215 packets a second with a perfect Wi-Fi signal and got not one answer; on the hotspot it worked at once.
4. **2.4 GHz:** holds of ~100 ms about once a second for every way of sending. Use 5 GHz or USB tethering (0 pauses in 35 min).
5. ~0.5 s freezes (13 Dec, about 1 per 10 min, only while the phone sends slowly): frames held after the phone sent them, router answers normal.

6. **His PC hands over incoming UDP in bundles every ~25.6 ms, at times (1 Jan 2027, proven at home Wi-Fi).** It flips between fast (trip ~4 ms) and slow (~14 ms typical, 24-26 ms p95) by itself, for seconds to
   a minute, on either landscape side: this is "lag, I turn the phone and it is gone". In slow moments UDP between PC and ROUTER takes 24.7 ms (p95 31), the phone's own UDP to the router stays 5 ms (p95 9), pings
   PC-phone stay 5 ms, so pings never show it. Same for every kind of UDP (priority mark or not, 20-200 bytes, no checksum, a sender outside our app). His F1 play of 31 Dec had the same 22-24 ms steps in the virtual
   pad with the real server, so our streaming mode does not prevent it. Card: Realtek RTL8852BE, driver 6001.15.123.354 (13 Oct 2025), Windows UDP Receive Offload on, Leisure Power Save Low. Cause inside the PC NOT known yet.
   He insists it appears only on TURNING the phone from camera left to right. Not proven either way: the automatic test turned the picture (ROTATE), not the phone. In his F1 recording it began on the LEFT 3 s after play
   started and did not change at the turn. Lead: fast for the first seconds, slow once the stream runs steadily. Handed to the PC server chat on 1 Jan with both points; solved only when he feels it himself in F1.
   **Same PC and card WITHOUT bundles on the phone's 5 GHz hotspot (link tests of 21 Dec, read again 1 Jan): 99 % of arrivals single, taps p95 9 ms; at home 47-71 % single, p95 25-28 ms.** So the card can do it: suspect the
   home router's leg to this PC, or the pair router + this card. To repeat on the hotspot before any PC setting is changed. At home 71-87 % of the 5 s blocks are slow on every long day in the kept logs (15, 20, 28 Dec, 1 Jan).
   PC chat's first fix, server 2.4.3 TEST (one ACK per 100 ms instead of one per frame): with its own senders good, **with the real app still slow in 10 of 11 blocks** (1 Jan 10:35, `who-holds-the-packets/real-app.py`), with and without
   vibration. Results sent back; next ideas: no ACK at all, Wi-Fi tuning off, then Windows settings with his yes.
   To try, one at a time, each needs his yes: UDP Receive Offload off (`netsh int udp set global uro=disabled`, admin, back with `enabled`), another driver, Leisure Power Save off. Other players' PCs: not known.
   **Shown with the real server too (found 1 Jan in the log of his play on 28 Dec, server 2.4.2, streaming mode on):** in 42 of 58 active 5-second blocks the server woke only 42-47 times a second and found 4-7
   packets waiting; in the good blocks 100-170 times with 1-1.5. The sign to look for in server.log: `batches drained: avg` of 2.5 or more while `ok=` rises by 100+ a second.
   Handed to the PC server chat on 1 Jan. **Measured 1 Jan ~10:00 without phone and server:** in slow seconds UDP 24 ms, ping at the same pace 3.6, UDP inside the PC 0.1 (`pc-lanes.py`); rare without a phone stream
   (2-4 s a minute or none). Socket options do not escape it: six kinds of socket were released together (`pc-sockets.py`). So only UDP is held, inside the PC, for all programs.
   **NOT SOLVED. One trigger found 1 Jan ~10:15: our server's answer (ACK) to EVERY frame**, but with the real app 2.4.3 is still slow (app chat, 1 Jan: 10 of 11 blocks, 2.7-4.8 waiting; ~10 answers a second). Never release 2.4.3 as the lag fix. `reply-pace.py`, paces alternated in one run, phone at ~170/s by shell tools, two runs in other orders: gap between arrivals typical
   22-23 ms with every frame answered, 18 at 30 ms, 10-11 at 45-60 ms, 9 at 100 ms, 8-9 with no answers. Changed in server **2.4.3** (`ACK_EVERY` 100 ms; rumble repeats paced to the phone's pulse, 45-90 ms; start, stronger
   hit and stop at once; UDP only, USB debugging unchanged). Which part of the PC holds the frames is NOT known (Lenovo FBNetFilter, IDMWFP, Realtek driver, URO were only suspects) and nothing on his PC was changed.
   Open: his F1 play with the 2.4.3 test copy, turning the phone left/right (`play-log.py rotations.txt`, rotation from logcat), then the release. Other players' PCs: not measured. Steady game rumble still causes some bundling.
   Our Wi-Fi tuning is not the cause: with the app awake on the phone, 100 ms answers gave 23 ms without tuning, 8-9 with streaming mode (one run, two rounds).
   **WHERE (pktmon, 1 Jan 11:32, `inside-pc.ps1` + `inside-pc.py`): the bundles are already there when the Realtek driver (rtwlane601.sys) hands the packets to Windows; from there to tcpip at most 0.15 ms.**
   So Lenovo's filter, IDM and URO are NOT the cause: don't try them. Left: card, its driver, or the router's sending to this PC. Later runs the same day: streaming mode on/off no difference; pings every 4-10 ms next to the
   stream don't prevent it; answering every frame or every 100 ms was sometimes different (10:15, 11:34), sometimes not (11:32, 11:41). The slow state drifts by itself, so ACK pacing is at most a small help.
   **Same PC, card, phone, app 2.2.2 and server 2.4.3 on the phone's 5 GHz hotspot (ch 149), 1 Jan 11:55: 0 of 13 blocks slow, 1.09 waiting, longest gap 19 ms** (`sides-run.py 4 24`, phone by USB cable, camera left only;
   at home that morning 10 of 11 slow). Like the link tests of 21 Dec (home 71 % single arrivals, hotspot 99 %). So: home router -> this PC, or the pair router + card. PCIe power setting: not touched, on hold.
   **His own play on the hotspot, 12:05-12:08, phone really turned: LEFT 0 of 13 slow, RIGHT 0 of 12** (left had pauses of 133 and 247 ms; whether he felt lag: not answered).
   Recorder now built into the 2.4.3 test copy (sha f2e93f34950c): PLAY lines with lateness, pad changes, network and PC load. **Most earlier tests ran without the game; PC load during F1 is a possible second cause.**
   **His 30-minute F1 play on the hotspot, 1 Jan 12:28-12:59, server 2.4.3: 0 of 355 stretches slow, late typical 1.6 / p95 3.3 ms, PC 33 % busy.** A few single pauses up to 0.54 s. Whether he felt lag: asked.
   Open: the same at home, read with `play-report.py`; PC on a cable to the router.
   Weak point of `reply-pace.py`: the shell sender has no clock, so its arrival gaps can also come from the phone; the router's UDP time is the cleaner number.
   Tools: `tools/phone-tests/who-holds-the-packets`.

**Fixed in our code:** 1 copy per change instead of 3 (code 80; the copies never rescued a frame on any network and caused piles), finger moves sent at
once (code 80), touches on their own thread + send at once (code 84/85), old tilt never repeated (12 Dec).

**Decided, don't research or build again:** faster idle keep-alive (steady 8 ms: tap delay no better, 0 vs 2 pauses in 4.5 min, did not stop the
stalls in a real game), more copies, L4S/ECN (keep TOS 0xB8, ECN bits 00), MPTCP, Wi-Fi + mobile dual path, FEC, ML, PC keep-awake uplink.
Deliberate: 8 ms keep-alive while something is held, 33 ms idle, 30 ms minimum press, 20 ms hold on the PC.

**Tools**
- `projects/gamepados/tools/wifi-calls.py [seconds] [router]`: counts the PC's "who is there?" calls at once and the router's answer times; reads only.
- `projects/gamepados/tools/wifi-beat.py <seconds> <router>`: finds a regular silence in the link itself; no admin, changes nothing. 240 s is enough.
- PC recorder (test server only): `%LOCALAPPDATA%\GamepadServer\test-logs\connection-record.log`. Its label "PHONE stopped sending" also shows when frames were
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

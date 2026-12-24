---
name: project-gyro-and-latency-plan
description: "Plan for the versions after 2.2.0 (owner asked 2026-12-22): one timing algorithm for lag (gyro lag removal first, then hiccup bridging, band advice) and then a gyro shooting / gyro games mode with mouse aim. Tilt fix coded as a test build 2026-12-23, not yet measured or felt; fewer-ACK link test waiting for him to open the test server"
metadata:
  type: project
  updated: 2026-12-24
---

**His request (2026-12-22):** find what in the app causes lag, plan a specialised algorithm for coming versions, then an "app extension"
for gyro shooting and gyro games.

**Where delay comes from (known, with how it is known)**
- Finger moves held for the next screen refresh: fixed in code 80 (measured 4.9 -> 1.3 ms).
- **Tilt smoothing (NEW, simulated from the shipped filter at 200 Hz, not measured on the phone):** `OneEuroFilter` 2.8/0.5/3.5 in
  MainActivity. Normal tilt (45 deg lock): 13 ms behind at 5 deg/s, 6 ms at 20, 2 ms at 90. Wheel mode with 450 deg each way: 34 ms at
  5 deg/s, 20 ms at 20, 10 ms at 90. The slower the turn the bigger the lag, worst in wheel mode.
- Gyro and finger sends are not paced together: gyro sends on each changed 200 Hz sample, moves are capped at 4 ms (code reading).
- Nothing checks for old packets waiting inside the phone's Wi-Fi queue (code reading; benefit unknown).
- Radio holds of ~100 ms (2.4 GHz) and rare ~500 ms: the link, not our code. USB tether had 0 stalls in 35 min.

**Stuck to one side / a whole turn out:** solved in code 86, see [[reference-wheel-mode]] (bug fix, not a change of feel; "keep the gyro aside for now" still holds for the feel).

**Status 2026-12-23 (he said go):** step 1 is coded: `GyroFilter.kt` (filter + `TiltRate`), only active with gradle `-PtiltTest=1` (BuildConfig.TILT_TEST), so 2.2.0 is unchanged; make it the default for 2.2.1 after he feels it. Newest test APK with tilt + link test together: `test-builds/code83-20261223/` (`*LINKTEST-TILTTEST*`; on his phone since 2026-12-23), older `test-builds/tilt-20261223/`, 48/48 unit tests. In that build, files in the app's external files folder: `tilt.rec` = record samples to tilt-*.csv, `tilt.old` = old smoothing for comparing. Real lag/jitter on his phone NOT measured yet. Link test APK for code 82: `test-builds/linktest-20261223/` (the code-80 one cannot install over 82).

**App clean-up in code 83 (2026-12-23, he asked to remove gyro aim and anything that adds lag).** Timed on his POCO's touch thread
(30 calls each): asking for a vibration 1.3 ms typical / 5 ms worst, and it ran inside the press BEFORE the packet was built (and under the
input lock); the USB-tether check 2.5 / 4 ms every 1.5 s; display rotation 0.05 ms but on every ~200 Hz sample. Now: vibration on its own
thread ("haptics"), USB check on its own ("usb-watch"), rotation read 20x a second, touch-age statistics only with GPMMove on. Checked and
left alone: C++ send thread (wakes on input at once), encryption, page timers while playing, ConnectionLog (off unless a file exists).
Candidate for 2.2.1: the C++ send thread wakes every 2 ms even when idle (battery/heat, not lag).

**Steps, each measured with the link test before the next**
1. Gyro lag: feed the real gyroscope turn rate into the filter (predict by rate x dt, then correct). Same simulation: lag ~0 at every
   constant speed, still-hand jitter 0.0118 -> 0.0131 deg. Changes only the smoothing, not the idle gate or indicator
   ([[feedback-gyro-user-mandates]]).
2. One pacer for gyro + fingers; newest state only; hold a send while the phone's queue is backed up (experiment, keep only if it measures).
3. PC: during a short hole (first ~50 ms) carry a moving stick/tilt on gently, then hold. Never guess buttons. Off unless tests win.
4. Tell the player when they are on 2.4 GHz or a weak link, and suggest 5 GHz or USB tethering.
5. Fewer ACKs from the PC, if the waiting link test shows it helps.

**Gyro shooting / gyro games:** gyro aim (turn = right stick) was REMOVED before release (owner, 2026-12-23; last code with it: HP af589f7). If the mode is
built, start with turn = MOUSE movement, because a stick only sets a turning speed, while a mouse moves the aim by the angle turned. Needs a new packet and
mouse output in OSapp Server; some games ignore or ban software mouse input, or drop the pad prompts when both are used: test per game.
Claude's suggestion: a mode inside GamepadOS, not a separate app. Ask him: inside or separate, and which games first.
(The mouse & keyboard remote app was cancelled 2026-11-21; this is gyro aim only.)

Related: [[project-wireless-latency-research]], [[project-pc-server]], [[project-ideas-parked]].

---
name: project-latency-sweep-2026-12-23
description: "GamepadOS latency sweep (owner: lowest latency on every path): phone side DONE and measured (2.2.0 code 85), before/after numbers, what was tried, what only his play test can show, the six PC-side fixes sent to the PC server chat, how to measure again."
metadata:
  type: project
  updated: 2026-12-23
---

**Asked:** find and fix every "slow work at the wrong moment", on every path. **State 2026-12-23: the phone side is finished, measured and in 2.2.0 code 85 (`ad433c1`); the PC side was handed to the PC server chat (its own server version, does not block the phone release).**

**Cause:** the thread that receives fingers also draws the page and sleeps while the graphics thread works (up to 55 ms).

**What is in the app now:**
- `TouchWindow.kt`: while a controller is open, an empty see-through window made by the "touch" thread takes the fingers. It comes up 0.7 s after the pad opens (earlier cost the opening animation a frame). The old layer stays underneath as fallback.
- That thread sends its packet itself (`sendFrameLocked` under `txMutex`; it only TRIES the lock), stays on the fast cores (only on phones with 3 or more), and has an Android 12+ performance hint. `baseline-prof.txt` makes Android prepare our code at install.
- The button's own vibration starts after the packet is out. Game rumble goes straight from the send thread to the motor (`RumbleMath.kt`); the page used to fetch it every 33 ms.
- Real old bug, proven on code 84 and fixed: leaving the app (HOME, a call) while holding a button left it **pressed on the PC**.
- USB debugging sends a change at once; Wi-Fi <-> cable waits 0.7 s so the PC keeps the same player; no ad network start while a controller is open.
- **Off switch:** app-config `touchWindow: false` (the server sends it since 31 Dec 2026, Samsung crash) gives the old way back; `setprop log.tag.GPTouchMain DEBUG` on one phone, to compare.

**Measured on his POCO, test touch -> packet out, ms (typical / 95 of 100 / worst), code 84 -> 85:**
| | press | let-go |
|---|---|---|
| single taps | 5.3 / 9.6 / 14.0 -> 4.2 / 9.1 / 11.2 | 5.1 / 8.4 / 79 -> 3.4 / 6.9 / 9.3 |
| quick taps | 4.7 / 9.5 / 17.7 -> 3.7 / 7.5 / 14.5 | 3.9 / 10.8 / 20.8 -> 3.1 / 6.5 / 9.0 |
| first press after a pause | 12.9 / - / 18.6 -> 5.9 / - / 8.6 | 58.7 / - / 71.7 -> 3.9 / - / 11.5 |
| while a stick circles | 2.5 / 7.4 / 11.1 -> 2.1 / 5.9 / 7.4 | 2.3 / 4.5 / 7.6 -> 1.5 / 3.8 / 7.0 |

Game rumble over UDP, PC asks -> motor starts: 27 / 46 / 50 -> 9 / 14 / 46. The motor runs on ~100 ms after the PC says stop (the last pulse ends; same as before, on purpose).
Older/cheaper phones, imitated: no fast cores but the hint = as good; neither = typical 3.0 (was 2.6), slow end 6.2 (was 10.0), worst 10 (was 57): still better.
No extra processor use during play. Opening animation as smooth as before.

**Checked:** every button, three fingers, cancel, HOME and BACK while holding, GYRO/CALIBRATE, notification shade, a finger held while the window comes up, PC silent 9 s and back, encrypted sending (5,919 packets under load, none missing/repeated/out of order; done with a side-by-side test app, `-PthemeTest=cool`, so his pairing stayed untouched).
**Only his play test can show:** real PC server + game, real Wi-Fi off/on, cable in/out, turning the phone round.

**Tried, no gain, don't repeat:** thread priority -19 for touches; hint targets 0.6 / 1.0 ms; sending outside the lock (could put an old frame after a new one).
**PC side:** all six checked and confirmed by the PC server chat 2026-12-23, plus one more (Wi-Fi -> USB debugging also makes Player 2). Not built, waiting for his yes; design in [[project-pc-server]]. **Do not change the clock in the UDP packets** (CLOCK_MONOTONIC): the next server uses it to know a phone that changed networks. Keep the 0.7 s wait for older servers.
**Ask him:** touchpad smoothing 30 -> ~10 ms when speeding up; instant press highlight (both feel changes, 2.2.1).
**Later idea:** in USB-debugging mode the pad still uses the slower page touches (the native path is off there).

**Measure again:** `projects/gamepados/test-builds/latency-20261223/tools/` (fakepc = stand-in PC running ON the phone, presses nothing; `open.sh`, `run1.sh`, `tr.sh` + `out2.py`, `rumble.py`, `jank.sh`, `enc.py`), APKs beside it. Never with a real PC server connected.

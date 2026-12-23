---
name: project-latency-sweep-2026-12-23
description: "GamepadOS latency sweep (owner: lowest latency on every path): cause (touches wait behind page drawing), what is built in the phone app, before numbers, how to measure, what the PC server chat gets."
metadata:
  type: project
  updated: 2026-12-23
---

**Asked:** find and fix every "slow work at the wrong moment", on every path. **State 2026-12-23 14:00: the phone side is written, reviewed, unit-tested and committed (`92dcec1`), but NOT yet measured or behaviour-tested on the phone.**

**Release planned for Thu 2026-12-24 (owner).** Safe rule: if the touch window is not proven by tonight, 2.2.0 ships with the old way (page default `touchWindow: false`) and the window waits for 2.2.1.

**Proven cause:** the thread that receives fingers also draws the page and sleeps while the graphics thread works (up to 55 ms).

**Built (all in 92dcec1):**
- `TouchWindow.kt`: while a controller is open, an empty see-through window made by the "touch" thread takes the fingers. The old layer stays underneath as fallback. Off switches: app-config `touchWindow: false` (server does not send it yet), `setprop log.tag.GPTouchMain DEBUG` (compare switch).
- Real old bug fixed: buttons held when Android takes the touches away (pause, cancel) stayed pressed on the PC.
- Game rumble goes straight from the send thread to the motor (`RumbleMath.kt`); the page used to fetch it every 33 ms. All vibration on the haptics thread.
- Finger moves keep their own pace; USB-debug sends changes at once; Wi-Fi <-> cable waits 0.7 s so the PC keeps the same player; cable address from memory; no ad network start while a controller is open.
- Left out on purpose: gyro thread priority (gyro parked), sending from the touch thread itself.

**Before (code 84, his POCO, touch -> packet leaves the app, typical / 95 of 100 / worst ms):** single press 5.3 / 9.6 / 14.0, let-go 5.1 / 8.4 / 79;
quick taps 4.7 / 9.5 / 17.7, let-go 3.9 / 10.8 / 20.8; press while a stick moves 2.5 / 7.4 / 11.1; first press after a 5 s pause 12.9 / - / 18.6, let-go 58.7 / - / 71.7.

**Ask him after the fixes:** touchpad smoothing 30 ms -> ~10 ms when speeding up; instant press highlight.
**PC server chat:** he gave the go (2026-12-23); send only after the phone tests, because a PC server running during test touches would press real buttons. Six items: adapter scan off the receive thread, rumble over USB debugging woken by the driver, receive priority in ws.rs, recorder file writes off-thread, unplug within 0.5 s makes player 2, two-phone tether switch.

**Measure:** tools in `projects/gamepados/test-builds/latency-20261223/tools/` (fakepc runs ON the phone, presses nothing; run1.sh <label> <0|1|2 rumble> <taps|two> <n>). "Before" APK beside it. Never with a real PC server connected.
**At the end:** versionCode 85, tests, scanner copy back on his phone, remove /data/local/tmp/lat_* and adb forward 9333, website push still needs his yes.

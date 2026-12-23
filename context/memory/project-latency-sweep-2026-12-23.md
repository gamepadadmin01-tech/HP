---
name: project-latency-sweep-2026-12-23
description: "GamepadOS latency sweep (owner: lowest latency on every path): before numbers, the proven cause (touches wait behind page drawing), the design to build, the ordered fix list, how to measure. Paused 2026-12-23, continue from here."
metadata:
  type: project
  updated: 2026-12-23
---

**Asked:** find and fix every "slow work at the wrong moment" like the font freeze, on every path. Nothing of it is built yet; only the dark-mode clean-up is.

**Release planned for Thu 2026-12-24 (owner), so everything is built and tested today.** Safe rule: if the new touch window is not proven by tonight, 2.2.0 ships with the old way switched on and the window waits for 2.2.1.

**Before (code 84, his POCO, touch -> packet leaves the app, typical / 95 of 100 / worst ms):** single press 5.3 / 9.6 / 14.0, let-go 5.1 / 8.4 / 79;
quick taps 4.7 / 9.5 / 17.7, let-go 3.9 / 10.8 / 20.8; press while a stick moves 2.5 / 7.4 / 11.1; first press after a 5 s pause 12.9 / - / 18.6, let-go 58.7 / - / 71.7.

**Proven cause:** the thread that receives fingers also draws the page and sleeps while the graphics thread works (up to 55 ms).

**1. Main fix: touches on their own thread.** An empty see-through window (TYPE_APPLICATION_PANEL, not focusable, fitInsetsTypes 0, no LAYOUT_IN_SCREEN) added from a HandlerThread "touch";
root FrameLayout = page proxy under the touch layer (keeps today's decline / split rules); declined touches are copied to webView.dispatchTouchEvent on the UI thread; requestTransparentRegion so it costs the screen nothing.
The old in-activity overlay stays VISIBLE under it as the fallback. Window exists only while controller open + resumed: remove it SYNCHRONOUSLY in onPause (Android < 11 calls stop from the wrong thread) and never quit the thread first;
on close wait for the last finger to lift. All timers (move, turbo, gyro watchdog, touchpad ticker) move to the touch thread; geometry read under the lock; one pending visual post at a time. Compare switch `log.tag.GPTouchMain`.
**2. Then, each verified real:** rumble + triggerHaptic + playHapticWaveform on the haptics thread with its own token (postAtTime, minSdk 24); rumble pushed from C++ instead of the 33 ms page poll (same scaling and pulse length);
`getUsbBroadcastAddress` from a cached field; no ad preload while a controller is open; finger moves use their own `lastMoveNs`; visuals pushed at once on press / let-go; USB-debug worker sends button changes at once;
transport switch waits ~600 ms so the PC keeps the same player number; test edge swipes (do they cancel held buttons?).
**3. Ask him first:** touchpad smoothing 30 ms -> ~10 ms on the way up, instant press highlight. Gyro stays parked. Don't set appCategory game.
**4. PC server session gets (DON'T SEND YET: tell the owner first and wait for his go; he turns on Opus 5.6 max + ultracode in that chat first, 2026-12-23. Best after the phone tests, so no PC server runs while test touches are sent):** adapter scan off the receive thread (main.rs:1019, up to 13 ms every 5 s), raise receive priority in ws.rs, recorder file writes off-thread, two-phone tether switch keeps the slot (session.rs 326 / 336), USB-debug rumble woken by the driver.

**Measure:** tools in `projects/gamepados/test-builds/latency-20261223/tools/` (fakepc runs ON the phone, presses nothing; run1.sh <label> <0|1|2 rumble> <taps|two> <n>). "Before" APK beside it. Never with a real PC server connected.
**At the end:** versionCode 85, tests, scanner copy back on his phone, remove /data/local/tmp/lat_* and adb forward 9333, website push still needs his yes.

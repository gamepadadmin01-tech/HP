# Tests on a real phone without a person (made 31 Dec 2026 for 2.2.2)

Phone: unlocked, on the charger, `adb` connected, GamepadOS on Home, screen kept awake (`svc power stayon true`, afterwards `false`).
The tap positions are for the POCO X6 Pro (2712 x 1220) and the built-in Standard Controller. **No PC server may run.** Never tap "Watch an ad" in a
real build. Run from this folder.

- `soak.py` 5 minutes: every button, sticks, triggers, Home, shade, recents, Back, open again; crashes and memory.
- `keys.py` finger to packet: connect the app by hand to this PC's address with an invented key (e.g. a1b2c3d4) while `standin.py 60` runs, go Home, then run it.
  It lists what every control sends and mutes the PC for 8 seconds in between. It stops when the controller is not on screen.
- `sides.py`, `storm.py` need Wheel mode on (ROTATE): touch delay on both landscape sides; 41 quick turns and a fresh start.
- Check before every tap that GamepadOS is in front: on 31 Dec stray taps opened another app of the owner.

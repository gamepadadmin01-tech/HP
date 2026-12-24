---
name: reference-wheel-mode
description: "Tilt steering and 'the gyro is stuck to one side': the two causes (old tilt kept after leaving the app, fixed 12 Dec; whole turns counted wrong in wheel mode, fixed 24 Dec), the rule that counts turns, the simulator, and why normal tilt cannot get stuck by an update"
metadata:
  type: reference
  updated: 2026-12-24
---

**Two different faults looked the same to players ("gyro stuck to one side"):**
1. **Old tilt kept** when the app left the screen (pop-up, call, Home): the PC held the last tilt. In every version up to the live 2.1.3; fixed in 2.2.0:
   neutral on pause, a tilt older than 250 ms never steers, a watchdog when the sensor falls silent.
2. **Wheel mode a whole turn out** (Settings > wheel, several turns): the sensor gives an angle, not which TURN it is in. After ROTATE, reopening, a pop-up
   or picking the phone up from a table the wheel stood at one side with the phone straight. Simulated: 24 % of such moments in 2.1.3, 2.8 % in code 86.

**The rule (code 86; `WheelTravel` in `GyroAngle.kt`, same in `controller-ui/src/app/wheelTravel.ts`, one shared table of tests):** whole turns count only
after the phone was within 45 degrees of straight. Counting starts anew after CALIBRATE, tilt off, controller opened, 1 s without readings, and when the
phone's `rollFrame` goes up (screen turned round, sensor was off, picked up from a table = `PutDown`: within 5 degrees of flat for half a second).
Not at once when flat: a player who holds the phone almost flat dips there in a corner and would steer to the other side (a reviewer found that in my
first version). Left on purpose: held exactly one whole turn round during a pause = counts as straight.

**After an update:** settings and the saved middle (`gp_gyro_zero`) are read the same way by 2.1.3 and 2.2.0 (12 saved states compared). A saved middle
above 180 degrees (2.1.3 could write one) is ignored = middle 0, as 2.1.3 did at every start; new ones are saved without whole turns. Normal tilt is an
angle, never a count, so it cannot be a turn out. The app is killed by an update: PC neutral after 0.5-1.5 s, at once over USB debugging.

**Never reproduced:** the tester's crash + stuck gyro of 11 Dec. Possible: a "not a number" sensor reading (guarded in code 86); a "Cannot round NaN value"
crash in Play Console would prove it.

**Tools:** `projects/gamepados/tools/wheel-sim.mjs` (10 s), `controller-ui/wheel-travel.test.mjs`, `wheel-page.test.mjs`, `WheelTravelTest.kt`, `PutDownTest.kt`.
Related: [[feedback-gyro-user-mandates]], [[project-gyro-and-latency-plan]].

---
name: feedback-gyro-user-mandates
description: "Owner-mandated gyro behaviour on the controller screen: the idle gate (tilt rests when the phone lies flat and still for 1 s) and the gyro indicator design (top edge, no glow, behind buttons); don't change them"
metadata:
  type: feedback
  updated: 2026-12-24
---

Both set in July 2026. The controller screen has been left alone since (the flat redesign did not touch it).

**Gyro idle gate (his wish 2026-07-22; how it works today, read in the code 2026-12-24):** the tilt rests when the phone
**lies flat and still for 1 s** (`MainActivity.gyroRestingFlat`: within 20 degrees of horizontal, screen up or down, and no
reading moved more than 0.006), both on the native path and on the page; "Idle" is shown, and a setting can switch it off. The
older gate "no touch for 1 s" is gone. Why it exists: a phone laid down with gyro on pegged the left stick, and with the Xbox
Game Bar open that walked the PC volume to 100%.
**On a table or the floor (his complaint 31 Dec 2026, fixed in 2.2.2 code 91 + 92: rests at once when opened there, bar empty, `TableRest`):** every tap woke the tilt, and lying flat the angle is chance, so the stick stood fully
to one side, often in one landscape side only; same in 2.1.3. Now: within 5 degrees of flat for 1 s = rest, taps or not, until lifted past 8 degrees.
Known weak spot, same in every version: 0.006 per reading (200 a second) is far more than a hand's tremor, so by the numbers a
phone HELD within 20 degrees of flat (lap, or overhead in bed) and steered slowly also rests after 1 s. Not measured on a phone.
For 2.2.1: record it, then lower the limit; his yes first.

**Gyro indicator (2026-07-05, refined 07-19):** pinned at the very top edge above the GYRO toggle; racing bar edge to
edge, thin; **no glow/boxShadow anywhere**; its own `zIndex:0` layer under the buttons, `pointer-events:none`; invisible
at rest (no track, border or line), only the live `scaleX` fills show while tilting. A prior agent once re-centred it
and lost a whole session. Never move it to the centre or into the HUD layer.

Related: [[feedback-app-motion-rules]], [[reference-controller-ui-widgets]].

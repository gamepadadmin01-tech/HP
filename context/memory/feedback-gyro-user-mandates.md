---
name: feedback-gyro-user-mandates
description: "Owner-mandated gyro behaviour on the controller screen: the idle gate (gyro off after 1 s of no touch, gyro never counts as activity) and the gyro indicator design (top edge, no glow, behind buttons); don't change them"
metadata:
  type: feedback
  updated: 2026-12-08
---

Both set in July 2026. The controller screen has been left alone since (the flat redesign did not touch it).

**Gyro idle gate (2026-07-22):** gyro feeds the pad only while the player is touching a control. After **1 s** with no
touch, gyro output rests; any button/stick/trigger/finger-down wakes it on the next frame. **Gyro motion itself never
counts as activity.** Why: a phone set down flat with gyro on pegged the left stick, and with the Xbox Game Bar open
(H button) that walked the PC volume to 100%. The server only relays bytes, so the fix is in the phone, in BOTH paths:
`NativeInputEngine.kt` (`lastTouchMs`, `gyroIdleMs=1000`) and the JS fallback in `App.tsx` `sendTelemetry`. Accepted
trade-off: gyro-only steering with zero touch for >1 s idles.

**Gyro indicator (2026-07-05, refined 07-19):** pinned at the very top edge above the GYRO toggle; racing bar edge to
edge, thin; **no glow/boxShadow anywhere**; its own `zIndex:0` layer under the buttons, `pointer-events:none`; invisible
at rest (no track, border or line), only the live `scaleX` fills show while tilting. A prior agent once re-centred it
and lost a whole session. Never move it to the centre or into the HUD layer.

Related: [[feedback-app-motion-rules]], [[reference-controller-ui-widgets]].

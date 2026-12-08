---
name: feedback-camos-raw-camera-default
description: "CamOS streams the RAW camera by default — no filters, stabilisation crop, face-priority focus, call tuning or forced noise reduction unless the user turns them on (owner, 2026-12-01)"
metadata:
  type: feedback
  updated: 2026-12-08
---

Owner (2026-12-01): "make sure you don't give any filter in default, we should provide the raw camera." Off by default:
looks, smoothing, low light, blur, auto-framing, electronic stabilisation, face priority ("Light my face"), the phone's
video-call stream tuning; noise reduction is left to the camera. Each stays a switch in Settings.

**Why:** in a real KYC video call the verifier asked 2–3 times "is your camera blurred?" — face priority kept focus on
his face while he held up an ID card, and call tuning/stabilisation softened detail.

**How to apply:** never turn a picture-changing feature on by default; new quality features ship off. Quality may only
drop automatically under the user's own "Coolest" heat rule ([[project-camos-60fps-and-heat]]).

---
name: feedback-camos-raw-camera-default
description: "CamOS must stream the RAW camera by default — no filters, stabilisation crop, face-priority focus, call tuning or forced noise reduction unless the user turns them on"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 043651f6-1abc-432b-8a0c-4c06bf4b0b97
  modified: 2026-12-01T09:38:28.256Z
---

CamOS defaults = the raw camera (owner, 2026-12-01: "make sure you dont give any filter in default, we should provide the raw camera"). Off by default: looks, smoothing, low light, blur, auto-framing, electronic stabilisation, face priority ("Light my face"), the phone's video-call stream tuning; noise reduction left to the camera. Each stays a switch in Settings.

**Why:** in a real KYC video call (720p, Wi-Fi) the verifier asked 2-3 times "is your camera blurred?" — face priority held focus on his face while he showed an ID card, and call tuning / stabilisation soften detail.
**How to apply:** never turn a picture-altering feature on by default; new quality features ship off. Related: [[camos-heat-manager-2026-11-29]].

---
name: camos-60fps-direct-mode
description: "CamOS 60 fps on the owner's Xiaomi = Premium \"direct mode\" (camera → video chip); how it was verified over adb; what's untested"
metadata:
  node_type: memory
  type: project
  originSessionId: 64e04cd2-3152-4441-b61d-d0dfabbe018d
  modified: 2026-11-23T08:52:36.914Z
---

On the owner's phone (Xiaomi 2311DRK48I, MediaTek) the camera gives apps max 30 fps in normal mode; 60 only via
Android high-speed mode (1080p 120/240, batches of 4/8), which feeds a preview/picture-engine surface just 30.
CamOS 0.5.2+ "direct mode" feeds the camera straight into the video chip (keeps 60 of 120), PC turns it upright
(pc-server-rs camera/turn.rs, hello flags bits 2-3). Owner decided 2026-11-23: **60 fps = Premium** on such phones
(free has the watermark, which needs the picture engine). MediaTek hfpsMode tried: accepted but still 30 → TRY_MTK60 off.

Verified 2026-11-23 overnight over adb (owner gave phone control): 2700 frames/45 s at 16.7 ms on "CamOS Camera"
via `ffmpeg -f dshow -video_size 1920x1080 -framerate 59.99` (exactly 60 or 59.9999 is refused by the DirectShow
bridge). UDP spare pieces (KIND_PARITY) tested only with the fake phone; real-phone Wi-Fi untested because the
phone's campus SSID (IIITS_Student_EXT) can't reach the PC's (IIITS_Student).

Later 2026-11-23: owner said "be honest" → real 60 for every plan where the camera can (free plan in direct mode
gets a PC-stamped watermark + 720p fit). Background blur + auto-framing (Premium) built in 0.6.5–0.6.7 with
MediaPipe Tasks (ML Kit bundled was +20 MB/ABI; plain TFLite can't run the selfie model's custom op). When driving
the phone over adb, check `dumpsys telephony.registry mCallState=0` and CamOS in front before every tap — a swipe
once answered an incoming call.

**Why:** the owner kept seeing "30 fps" despite choosing 60; every guess before measuring was wrong.
**How to apply:** measure first (camos.log "phone camera:" lines, `dumpsys media.camera`, ffmpeg capture); in Git
Bash use `MSYS_NO_PATHCONV=1` only for adb /sdcard paths (it breaks `cmd //c build_apk.bat`). See
projects/gamepados/docs/handoffs/2026-11-23-camos-overnight.md. Related: [[gamepados-wireless-research-state]].

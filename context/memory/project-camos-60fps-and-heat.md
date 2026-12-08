---
name: project-camos-60fps-and-heat
description: "CamOS 60 fps on his POCO X6 Pro (Xiaomi 2311DRK48I, MediaTek) needs 'direct mode' (120 fps high-speed camera → video chip); this heats the phone, so the Heat Manager exists — quality only drops if the user picks 'Coolest'"
metadata:
  type: project
  updated: 2026-12-08
---

**60 fps (2026-11-23, verified over adb):** his phone gives apps max 30 fps normally; 60 only through Android high-speed
mode (1080p at 120, batches). CamOS "direct mode" feeds the camera straight into the video chip (keeps 60 of 120) and
the PC turns the picture upright (`pc-server-rs` camera/turn.rs). Owner: "be honest" → real 60 on every plan where the
camera can; the free plan in direct mode gets a PC-stamped watermark + 720p fit. Verified 2700 frames/45 s at 16.7 ms
via `ffmpeg -f dshow -framerate 59.99` (exactly 60 is refused by the DirectShow bridge). Later (e7ca186): full bitrate
for the 1080p the phone really sends; PC shrinks to 480p/720p by averaging pixels (OSapp Server 2.2.9).
Background blur + auto-framing (Premium) use MediaPipe Tasks.

**Heat Manager (2026-11-29):** long 1080p60 Wi-Fi streams overheat the phone (camera at 120 fps, thermal headroom
1.05). Owner's rule: lowering fps/bitrate costs quality, so quality drops **only if the user picks it**. Rule picker on
the main page: Keep quality (default) / Balanced (camera follows the fps the PC app takes) / Coolest; phone-only
savings (preview half speed → dim → hide), minutes-until-throttle estimate, ADPF hints, sustained mode, 60 Hz screen.
Write-up: `projects/camos/docs/HEAT-MANAGER-2026-11-29.md`.

**How to apply:** measure first (camos.log "phone camera:" lines, `dumpsys media.camera`, ffmpeg capture) — every guess
before measuring was wrong. When driving his phone over adb, check `dumpsys telephony.registry` mCallState=0 and CamOS in
front before each tap (a swipe once answered a call). In Git Bash use `MSYS_NO_PATHCONV=1` only for adb /sdcard paths.

Related: [[project-camos-status]], [[feedback-camos-raw-camera-default]].

---
name: camos-heat-manager-2026-11-29
description: "CamOS overheating — cause (60 fps = 120 fps high-speed camera on his POCO X6 Pro), owner's rule (never drop quality unless user picks it), Heat Manager design + what is untested"
metadata:
  node_type: memory
  type: project
  originSessionId: 64e04cd2-3152-4441-b61d-d0dfabbe018d
  modified: 2026-11-29T11:55:51.778Z
---

Owner 2026-11-29: phone overheats on long 1080p Wi-Fi streams; users must customise everything; lowering fps/bitrate "simply costs quality" — so quality may only drop if the USER picks it. He approved the Heat Manager plan and wants the rule picker **on the main page**.

Built (CamOS 0.6.11-test + Gamepad Server test installer): Keep quality (default) / Balanced / Coolest; phone-only savings (preview half speed → dim → hide until tapped); minutes-until-throttle prediction; ADPF hints; sustained mode; 60 Hz screen; Balanced = camera follows the fps the PC app takes (vcam reports over `\\.\pipe\CamOSApps`). Full write-up: projects/gamepados/docs/webcam/HEAT-MANAGER-2026-11-29.md.

**Why:** his log showed 1080p60 on Wi-Fi/UDP with 0.006 % loss (Wi-Fi fine) but the camera at 120 fps (only way to 60 on this phone) and headroom 1.05 (already throttling).
**How to apply:** never add automatic quality drops outside "Coolest"; test on the phone over the cable (temps, which fps Zoom/Meet/Teams pick). Related: [[camos-60fps-direct-mode]], [[feedback-dont-load-his-laptop]].

---
name: deliverables-4k60
description: Every video delivered for GamepadOS users must be 4K at 60 fps with smooth motion graphics (said 2026-10-19)
metadata:
  node_type: memory
  type: feedback
  originSessionId: 499176e6-3b38-44b0-921d-7e337d7b96d7
  modified: 2026-10-19T12:16:49.597Z
---

All finished videos for users (reels, shorts, promos) must be **4K, 60 fps, with smooth motion graphics**.
Vertical 9:16 = 2160x3840 @ 60; landscape 16:9 = 3840x2160 @ 60. He asked for this explicitly on 2026-10-19.

**Why:** he wants the output to look premium next to look-alike competitor apps; 30 fps / 1080p masters read as cheap.

**How to apply:**
- Render motion graphics natively at 4K (Blender resolution 200% of 1080 layouts, HTML at device scale 2), at 60 fps with motion blur.
  4K is 4x the pixels, so roughly 4x the render time — estimate it and tell him before starting
  ([[feedback-dont-load-his-laptop]]).
- Real footage is recorded at 1080p60 (his display is 1920x1080, RTX 3050 laptop can't hold 4K60 in games), so it
  is graded ([[cinematic-grade skill]]) and upscaled to 4K in post. Never drop or duplicate frames to hit 60.
- Platform copies (Instagram re-encodes to 1080 wide) may be made from the 4K60 master, but the master is always 4K60.
- OBS recordings land in `D:\AKHIL\Recordings\OBS` (1080p60 HEVC, set up 2026-10-19).
- Keep motion readable, not metronomic: [[motion-edits-readable-not-metronomic]].

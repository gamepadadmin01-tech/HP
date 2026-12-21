---
name: project-anekbit-studio-video-editing
description: Owner wants Claude to edit FicTic-style promo videos end to end (raw clips in, post-ready video out), improving every video; plan agreed 2026-12-21, waiting on his shape/music/logo answers
metadata:
  type: project
updated: 2026-12-21
---

**Goal (owner, 2026-12-20/21):** pro-level, FicTic-style edits on a low budget, improving with every video. First video: about
Anekbit Labs (GamepadOS + CamOS). He films raw clips and gives notes; **Claude does ALL the editing and delivers a clean, complete,
post-ready video** ("it may take so much time but i want the clean complete video for posting online"). No manual polish by him.
He has about a week for the first one.

**Why:** solo dev, no editor budget; Pro plan limits, so cost matters (an early $60–600 API estimate scared him).

**How to apply:**
- Edit with code, not by clicking: Python + ffmpeg "edit engine" (beat detection with librosa, speed ramps, eased zoom/whip/shake,
  flashes, glow text, RIFE slow-mo, segmentation cutouts, Real-ESRGAN upscale). Rendering runs on his laptop (RTX 3050 6 GB, 16 GB RAM,
  i5-12450HX) and costs no Claude usage. Install tools on D: (C: has only ~21 GB free). Ask before heavy installs/renders ([[feedback-laptop-care]]).
- Agents: none by default; at most one helper while building the engine, and only after asking. He asked "how many agents" — keep it lean.
- Planned home: `projects/anekbit-studio/` = engine/, playbook.md (rules learned from his notes), presets/, references/ (measured
  rhythm of pro edits, no reused footage), scorecard.csv (rounds, usage, his score, retention), videos/<date-name>/ git-ignored.
  Later a custom `/anekbit-edit` skill so each video starts cheap.
- Style conflict to respect: [[feedback-video-deliverables]] says 4K60 masters and readable one-action motion — proposal: FicTic energy
  in transitions/drops, but text and app screens held ~0.6 s. Not yet confirmed by him.
- Use only his footage and music he has rights to (brand account). Never name reference apps ([[feedback-no-reference-app-in-product]]).
- DaVinci Resolve 21 is at `D:\AKHIL\DAVINCI\Resolve.exe` (Start-menu shortcut broken, `C:\ProgramData\Blackmagic Design` missing — may
  need reinstall). Not needed for the engine.
- YouTube skills installed 2026-12-15 in `~/.claude/skills/yt-*` (titles, thumbs, shorts, retention, …).

**Waiting on him:** shape (vertical Reel/Short vs 16:9, length ~20–30 s), 2–3 licensed tracks with a hard drop, which Anekbit Labs logo is
current. Then Day 1: create the folder, script + storyboard + shot list.

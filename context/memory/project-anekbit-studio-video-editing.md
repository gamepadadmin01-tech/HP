---
name: project-anekbit-studio-video-editing
description: Claude edits FicTic-style promos end to end for the owner; video 01 (Anekbit Labs + CamOS + GamepadOS, upload 2026-12-27) has a first draft; tools, assets on E:, licences and lessons
metadata:
  type: project
updated: 2026-12-24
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
- **DaVinci (2026-12-22):** the copy at `D:\AKHIL\DAVINCI` is a CRACKED Studio (TEAM R2R DVREMU window on launch, then it exits). Never use,
  repair or automate it. If he wants DaVinci: official free edition from blackmagicdesign.com, he downloads/registers himself; then the
  Lua bridge in `E:\Anekbit-Studio\skills-src\davinci-resolve-ai-bridge-mcp` can drive Free 21.1+ (Windows untested by its author).
- Already on the laptop (an earlier Claude set them up; NOT in the Start menu or registry, so plain searches miss them):
  Blender 5.2.2 LTS portable at `D:\AKHIL\tools\blender-5.2.2-windows-x64\blender.exe` (headless `-b --python` works, OptiX sees the
  RTX 3050); RIFE + Real-ESRGAN (ncnn-vulkan) at `D:\AKHIL\tools\ai-video\`; Poly Haven catalogue + a few assets at
  `D:\AKHIL\tools\downloads\polyhaven\` (521 models, 862 textures, 997 HDRIs, all CC0). Owner's idea 2026-12-21: build a 3D gaming room
  in Blender by script and reuse it in the edits. Poly Haven lacks gaming chair, PC tower, keyboard/mouse, headset, phone, LED strips —
  model those procedurally or take CC0/CC-BY items from BlenderKit/Sketchfab (credit CC-BY).
- YouTube skills installed 2026-12-15 in `~/.claude/skills/yt-*` (titles, thumbs, shorts, retention, …).

- **Test room v1 built 2026-12-21:** `projects/anekbit-studio/blender/gaming_room.py` builds the whole room by script (desk, monitor, PC with glass + RGB fans, keyboard, mouse, phone on a stand showing the GamepadOS controller, procedural gaming chair, ANEKBIT LABS neon, orange cove + violet bias LEDs, Poly Haven shelf/plant/lamp/books/gamepad, AgX Punchy). 1080p still at 160 samples renders in ~30 s on the RTX 3050 (OptiX); 960x540 preview at 24 samples in ~9 s. `projects/anekbit-studio/` is whitelisted in HP .gitignore; its own .gitignore drops renders/, videos/, *.blend. Known v1 flaws: chair cut off at the right edge, PC fans hidden behind glass reflections, monitor shows the controller app (no game footage yet), gamepad on the shelf out of frame. Gotcha: bmesh create_grid writes UVs only if a UV layer exists first.

- **Room v2 (2026-12-21, owner: "seems fake, need a real rig, minimal details original"):** `blender/props.py` adds a full TKL mechanical keyboard (87 tapered keycaps, OEM row heights/tilts, glowing legends, RGB switches that glow between caps), a shaped mouse, thin-bezel monitor + V stand, sagging bezier cables, stitched desk mat, ceramic mug; `pbr(..., smudge=)` varies roughness with noise (fingerprints). Fake chair removed (USE_CHAIR=False) until a real model. Shots: `-- out samples WxH wide|close`; close = 50 mm f/2.8. 1080p wide 160 spp + close 200 spp = ~2 min total. Close-up keyboard looks photoreal; still weak: mouse reads as a dome, PC case is a plain box (fans hidden), book row tiny, monitor shows the app not a game.

- **Studio drive (owner 2026-12-21: keep all Blender work + every online download on the HOME PERSONAL drive):** `E:\Anekbit-Studio\` on the WD Elements 1.4 TB **USB** HDD (no backup; unplugged = paths break). Holds blender/ (portable 5.2.2, copied from D:\AKHIL\tools — D: copy left until he OKs deleting), assets/polyhaven, assets/blenderkit (BlenderKit Global Files Directory), addons/blenderkit-v3.21.13.zip, renders/, scenes/ (gaming_room.blend), videos/. Scripts stay in HP git (`projects/anekbit-studio/blender/`, E_STUDIO constant) so they are backed up. BlenderKit: account made; not in Blender Get Extensions — install the zip via Get Extensions ⌄ → Install from Disk. Free picks (royalty-free, no big logos): Gaming Computer Case, Gaming Mouse, Senzer SG500 headset, Office chair black.

- **Assets on E: (2026-12-21, owner: "download all assets and tools, your wish"):** `projects/anekbit-studio/tools/asset_get.py` downloads free BlenderKit models by pinned id (free BlenderKit models download WITHOUT login via /api/v1/downloads/<file>/?scene_uuid=<any>) + curated Poly Haven (8 HDRIs, 20 textures, ~20 models, 2K) to E:\Anekbit-Studio\assets; every item logged in assets/CREDITS.csv. BlenderKit search relevance is poor (gave a barber chair, a whole building, a LeBron figure, a Pokemon pot) — always pin ids, never take the top hit; rejects parked in assets/blenderkit/_rejected. Tools on E: tools/ai-video (RIFE, ESRGAN) + tools/venv (librosa, opencv, moviepy, rembg). Room v3 uses real models: bk:pc_case, bk:mouse, bk:headset_stand, bk:chair_office (import_model("bk:<key>")).

- **Room v4 (2026-12-21, owner: use ready-made free characters, don't spend credits; GamepadOS on phone, F1 on PC):** player = BlenderKit "Luke" (realistic, already holding a phone; standing back-to-camera in the wide shot so no face shows); his phone screen material PhoneLight is replaced by home.png fitted to its UV rect (PHONE_FLIP: UVs run upside down). Gaming chair = bk:chair_gaming. New shot 'ots' (over the shoulder: phone sharp, monitor blurred). Monitor shows game.png (our own synthwave racing art) until he sends F1 footage — D:\AKHIL\Recordings (the F1 25 OBS takes) no longer exists. Marshmello helmet refused (his trademark); owner dropped the custom-mascot idea. gaming_room.py is LF now (git CRLF working copy broke multi-line anchors — normalise first).

- **Video 01, upload Sunday 2026-12-27** (Anekbit Labs, then CamOS, then GamepadOS news; YouTube video, Short, Reel; website loops go to the
  website session). Draft 1 reviewed 2026-12-22: he liked the plan, the people and the beat sync; **the drawn phone looked bad**, he wants
  ultra-realistic, 4K, nothing to criticise, one white woman + one white man as models. Version 2's
  notes: the woman's smile looked AI, too many cuts, vertical felt broken; keep the laughing gamer, several people for CamOS, hint at
  low latency, say more apps are coming. **Version 3 (current)** = one unbroken camera move, one phone through one day:
  `edits/01-intro/v3/`, `blender/day.py`, `blender/render_day.sh`; previews finished 2026-12-22 (`v3-preview-tall/wide.mp4`). **Owner 2026-12-22: go
  with this version, drawn car game included; no gameplay recording for video 01.** He is examining it and will send changes.
  **For later gameplay videos: Speed Dreams, not F1** (EA forbids its footage for other brands): on E:, controller works, start with
  `E:\Anekbit-Studio\games\PLAY-RACE.bat`; settings, credits and what is untested: `plans/video-01-gameplay-speed-dreams.md`.
  Media and outputs on `E:\Anekbit-Studio\videos\2026-12-27-anekbit-intro\`. Titles, posts, promotion: `plans/video-01-posts.md`.
  4K = ~20 s a frame, so finals need one night: ask first. Shorts play at 1080p at most.
- **Promotion is managed in the video chat; website changes in another session** (owner, 2026-12-22). Songs he sends: only usable if he made,
  bought or licensed them; altering a commercial song does not help (YouTube + Meta rules).

- **Editing skills (owner 2026-12-22: "not just sliding right and left like AI generated"; install skills, use E:):** rules in
  `projects/anekbit-studio/playbook.md` (read it before editing). Skills `video-shotcraft` (150 shot demos, Remotion, free for a
  company of up to 3) and `color-grade` are junctions in ~/.claude/skills to `E:\Anekbit-Studio\skills-src\` (unplugged = missing).
  Render samples: `node scripts/render-demos.mjs --out <dir> --only <Name> --bundle E:/Anekbit-Studio/tools/shot-bundle` in its
  workbench/. Windows fix already applied: junctions in workbench/public replaced by real folders (symlink EPERM). video-editor-skills
  is CC BY-NC, not installed. CC0 sounds in assets/sfx (Freesound rate-limits: one request at a time).

**Night guard on since 2026-12-22 22:49 (owner asked):** `blender/render_guard.ps1`, log `renders/01-intro-v3/guard.log`: E: gone or all frames done -> shuts the laptop down (5 min warning, `shutdown /a` cancels); on finish it also puts sleep + power mode back. After a restart the guard is NOT running. Speed is now 22 s a frame.
**Crash 2026-12-22 23:02 (code 0xC0000006 = Windows could not read the program from E:), restarted by itself.** Likely the 20-minute disk sleep; now off while plugged in (guard puts back 20: `powercfg /change disk-timeout-ac 20`). `render_night.ps1` now runs Blender from the same copy on the NVMe (`D:\AKHIL\tools\blender-5.2.2-windows-x64`, do not delete); the room models and pictures are still read from E:.
**Also off for the render (owner asked): sleep + hibernate while plugged in, both were 30 min.** Put back after: `powercfg /change standby-timeout-ac 30` and `hibernate-timeout-ac 30`.
**Laptop setting changed 2026-12-22 for the render:** Windows power mode (plugged in) from Best power efficiency to Best performance; tell him / put back after: `powercfg /overlaysetactive 961cc777-2547-4f9d-8174-7d86181b8a7a`.
**Where he watches videos (owner 2026-12-22):** copy every video for him to `E:\Anekbit-Studio\FINAL VIDEOS\<NN name>\` with plain names (PREVIEW - / FINAL - , Tall / Wide); desktop shortcut "Anekbit Videos". Never send him to the `out` working folders.
**WIDE 4K60 VIDEO DONE 2026-12-23 17:12:** `E:\Anekbit-Studio\FINAL VIDEOS\01 Anekbit intro (Sunday 27 Dec)\FINAL - Wide 4K 60 - YouTube and Instagram.mp4` (3840x2160, 60 fps, 2,326 frames, 38.8 s, ~508 MB, -14.1 LUFS, BT.709 limited range; ending = gamepad.space). Copy: `renders/01-intro-v3/final/w-ready.mp4`; frames in `take60/w`. **He watched it 2026-12-23: "it is good", no changes.** How it was made: `render.mjs --scene v3/scene3.html --fmt w --scale 2 --fps 60 --shots <abs path>/take60 --sfps 60 --ext png --from/--to` in 3 parts (~8.5 min, needs ~4 GB free RAM), join + mix3.wav at +2 dB, then convert full-range BT.601 -> BT.709 limited (Chrome's jpegs are BT.601 full; the previews were not converted). If CamOS is public by Sunday, only the last part needs re-making with `--end play`. The guard then shut the laptop down as he asked. Speed was 18-23 s a frame; Blender stopped once at 11:15 (code 1, cause unknown, maybe low memory) and restarted itself. Desktop shortcut "Render Progress" (`blender/render_progress.ps1`) shows %, time left, and restarts it if it stopped; needs the E: disk (it was unplugged at 22:35 with 69 frames done). Two Blenders at once gain nothing (5.7 of 6 GB). `use_auto_tile = False` added to day.py, speed not measured yet. Original order: (owner: wide, 4K 60 fps, same file for YouTube + Instagram horizontal): `blender/render_night.ps1` runs apart
  from Claude and waits for games to close. Frames -> `projects/anekbit-studio/renders/01-intro-v3/take60/w` (NVMe, git-ignored), log `take60-w.log`, 2,328 frames,
  13-15 h. To continue after a stop: run it again with the line in its header, without -Start. NEXT: add words with `render.mjs` (--scene v3/scene3.html --fmt w
  --scale 2 --fps 60 --sfps 60; its shots folder must point at take60), join `mix3.wav` +2 dB, check, save as FINAL in `E:\Anekbit-Studio\FINAL VIDEOS\01 ...`.
**TALL VIDEO DONE 2026-12-24 02:07:** `E:\Anekbit-Studio\FINAL VIDEOS\01 Anekbit intro (Sunday 27 Dec)\FINAL - Tall - Shorts and Reels.mp4` (1080x1920, 60 fps, 2,326 frames, 38.8 s, 211 MB, -14.1 LUFS, peak -1.2 dBFS, BT.709; ending = gamepad.space). Checked: no freezes, black only at the start, the 3.6 s cut and the last 0.1 s, 16-picture sheet looks right. He has not watched it yet. Copy `renders/01-intro-v3/final/v-ready.mp4`, frames `take60/v`. Made by `blender/night_tall.ps1` (one-time Windows task, 4.3 s a frame, 2 h 50 + 7 min words/sound). The 21:30 start slipped to 23:10 because the laptop fell asleep again seconds after the task woke it.
**COVERS APPROVED 2026-12-24 (all five), and the YouTube title "Your Phone Is a Webcam and a Game Controller"; description + Short/Reel texts in `plans/video-01-posts.md` wait for his OK (CamOS needs Windows 11: always say so):** `FINAL VIDEOS\01 ...\Covers`: 3 YouTube thumbnails 3840x2160 (A webcam, B controller, C gamer), 2 tall Reels/Shorts covers 2160x3840 (A, B; words and phone inside the 3:4 profile crop). Pictures: `blender/cover.py` (day.py room, closer camera, ~35 s each); words: `edits/01-intro/covers/covers.mjs`.
**Waiting on him:** any changes to version 3 (he started the render without naming any);  whether CamOS is public on Google Play by Sunday.

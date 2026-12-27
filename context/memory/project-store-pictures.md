---
name: project-store-pictures
description: "New Google Play pictures for GamepadOS 2.2.0: he makes them himself in ChatGPT Astra from one prompt (finished pictures: real app screens attached, headline by Astra), so no Claude credits are needed. Where prompts and app screens are, the fallback with green screens"
metadata:
  type: project
  updated: 2026-12-27
---

**Why:** he finds the live pictures boring, and they are out of date. 26 Dec 2026: "give me prompt that can generate 8 images", then "i didnot asked for pictures just prompt for chatgpt no credits with US".
So: the prompt is the deliverable, ChatGPT does the work, Claude does nothing more unless he asks.

**DONE 27 Dec:** he made all 8 + 8 (zips in `projects/gamepados/phtotos/`), checked: 4K, right shapes, real app screens. Upload set with `alt-texts.txt`: `store-images/3-UPLOAD/` in the release folder (phone 6 is a copy with square patches in the sand smoothed). Not on Play yet.

**What he has:** `projects/gamepados/releases/2026-12-25_GamepadOS-2.2.0_code87/store-images/`: `phone-prompt.txt`, `tablet-prompt.txt` (source in git: `marketing/store-graphics/play-2026-12/prompt-*.txt`),
`1-attach-in-Astra/phone` (A-D) and `/tablet` (A-E) = the real 2.2.0 screens to attach, `2-from-Astra/` to save into. Not tried in Astra by Claude: picture 1 is the test.

**The set** (phone: 1 wide, 2-8 tall; tablet: all wide, no words): 1 "Your phone, your PC {gamepad}" stone dragon climbs out of the monitor · 2 "Tilt to {steer}" · 3 "Less {lag}, more play" ·
4 "Four phones. One {PC}." · 5 "Build your own {layout}" · 6 "Feel the {game}" rings in orange sand (tablet: giant tablet in dunes) · 7 "Wi-Fi or {USB}" · 8 "No extra {hardware}".

**If he asks for help afterwards:** ChatGPT files may be too small (tablet pictures need 1,080 px on the short side, 1080x1920 is advised for phones): enlarge them with PIL. If Astra keeps drawing the app
screen wrong, he asks it for a flat green (#00FF00) screen and `put_screens_in.py` lays the real one in; `finish.mjs` also sets a headline (tested on test scenes). The older all-green prompts are in
`prompts.mjs` + `make-guide.mjs`, page in `store-images/other-way-green-screens/`. `alt` texts are in `prompts.mjs`.

**Google's advice that we knowingly do not follow:** no pictures of devices (only advice; the live set shows one too; ours has no brand).
Related: [[reference-applyra-connector]], [[project-flat-redesign]], [[feedback-effort-vs-credits]].

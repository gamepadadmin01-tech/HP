# Video 01: Anekbit Labs intro, CamOS, GamepadOS (upload Sunday 2026-12-27)

One edit, one beat grid, several shapes. Code: `edits/01-intro/` (scene.js = every shot, sound.py = music + sounds, render.mjs = export).
Media, drafts and finals: `E:\Anekbit-Studio\videos\2026-12-27-anekbit-intro\`.

## Versions
| Where | Shape | Notes |
|---|---|---|
| YouTube Shorts, Instagram Reel | 1080x1920 | Shorts play at 1080p at most; words and logos stay inside x 65-888, y 288-1248 |
| YouTube video | 3840x2160, 60 fps | words left, phone right |
| Website | silent loop files only | the website session puts them in |

## Version 2 (after the owner's review of draft 1)
Code: `scene2.js` + `scene2.html` (edit), `../../blender/phone_studio.py` (every phone, logo and desk shot), `../../blender/render_shots.sh` (renders them),
`../../tools/cutout.py` (person cut-out). Shots on E: `shots30/` (720p, 30 fps preview).
Beat 0 phone cameras "This is a webcam." | 2.5 the woman, live | 4 controller phone | 6 gamer and game | 8 DROP Anekbit logo | 14 CamOS icon |
18.5 desk: focus moves from the phone's lens to the monitor | 24 full screen, 27 blur switch | 31 1080p 60 | 34 security camera | 38 CamOS turns into the controller |
42 new look | 48 play / 52 tilt | 56 languages | 62 "Free to start." | 65 both icons.
People: woman = Mixkit 4898, gamer = Mixkit 51602 + 51612. Real app screens on a real-size unbranded Android phone (BlenderKit, royalty free, its made-up logo covered).
4K costs about 20 s a frame on this laptop: ask before the long render. Posts and promotion: `video-01-posts.md`.

## Truth checks (2026-12-22)
- CamOS 1.1.4 is public on gamepad.space. Google Play: not public. The ending says gamepad.space. `--end play` only if it is public on Sunday.
- GamepadOS 2.1.3 is live on Google Play (updated 8 Dec): new look and 20 languages are in it. No 2.2.0-only feature is claimed.
- Blur is labelled Premium; 1080p 60 is labelled "on phones that support it". The racing game is our own drawing.

## Sources
- People: Mixkit clips, Stock Video Free License (each page checked by `tools/stock_get.py`, log `E:\...\assets\stock\CREDITS.csv`).
- Music: "Cat Walk" by Arulo, Mixkit. Sounds: Freesound CC0. App screens: `tools/capture_screens.mjs` (current builds).

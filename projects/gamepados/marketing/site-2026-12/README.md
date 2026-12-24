# Website pictures (redesign of 2026-12-24)

Everything here is drawn by our own code: no stock photos, nobody's face, no outside art.

| File | What it makes |
|---|---|
| `drive.html` | the little driving game on the PC screen; `render(t)` draws one frame, `steer(t)` is where the wheel is |
| `call.html` | the video call on the CamOS screen |
| `wallpaper.py` | the flowing colour wallpapers behind the devices |
| `build.mjs` | records `drive.html` and `call.html` in Chrome |
| `media.py` | cuts and shrinks everything into `website/frontend/public/media/` |

Remake: `python wallpaper.py`, `node build.mjs`, `python media.py`.
The phone screens come from `../store-graphics/play-2026-11/raw-poco/` and `projects/camos/marketing/store-graphics-2026-12/raw/`.
`js/devices.js` on the website uses the same `steer(t)` as `drive.html`, so the phone tilts exactly as the car steers.

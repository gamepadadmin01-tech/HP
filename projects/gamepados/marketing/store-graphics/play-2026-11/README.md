# Play Store graphics — GamepadOS 2.0 (2026-11-17)

Made from the **real 2.0 Google Play build** (`controller-ui/dist-play/index.html`) with a fake phone (no live data,
no prices). Replaces the 1.4.6 set in `../play-2026-10/` (old look, 4 screenshots used).

## Upload — Play Console → Grow users → Store presence → Main store listing → Graphics

| Slot | File (in `out/en/`) |
|---|---|
| Feature graphic | `feature-graphic-1024x500.png` |
| Phone screenshots, **in this order** | `01-controller` · `02-home` · `03-connect` · `04-racing` · `05-editor` · `06-settings` · `07-why` · `08-plans` |
| 7-inch tablet screenshots | the 8 in `out/en-tablet/` (3840x2160, 16:9 as Play Help asks for tablets; made 2026-12-08 from the real app at tablet size) |
| 10-inch tablet screenshots | the same 8 in `out/en-tablet/` |
| App icon | unchanged (`../play-icon-512.png`) |

The first screenshot is the one most people see without swiping, so the controller comes first.

## Remake
- `node shoot.mjs` — the bare app screens into `raw/` (needs `npm run build:all` first so `dist-play` is current)
- `node compose.mjs` — adds the headlines from `captions.en.json` → `out/en/`
- `node feature.mjs` — the feature graphic
- Tablet: `TABLET=1 RAW_DIR=raw-tablet SCALE=2 node shoot.mjs`, then `node compose-tablet.mjs` → `out/en-tablet/`.
  `shoot.mjs` marks the 2.1.3 tester invitation as already seen (`gp_tester_prompted_v1`) so it does not cover the screens.

For 2.1 (translated app): shoot each language into `raw-<lang>/`, add `captions.<lang>.json`, run `node compose.mjs <lang>`.

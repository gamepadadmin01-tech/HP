---
name: project-website-2026-12-08-navbar-and-speed
description: "Website lag on low-end PCs was the 'liquid glass' blur/refraction (not Vercel/Railway); fixed 2026-12-08 with flat tinted panels + a new floating pill navbar; Uptodown badge added; all pushed"
metadata:
  type: project
  updated: 2026-12-08
---

**Owner's report (2026-12-08):** animations lag on several PCs, including his; asked whether Vercel/Railway cause it;
navbar "not that good looking".

**Cause:** hosting only delivers files; it cannot make scrolling stutter. Every `[data-liquid]` card/chip/button used
`backdrop-filter` blur + saturate plus an SVG displacement map, and a pointer-driven shine repainted on every move — the
GPU redrew it all each scroll frame. Bad on Intel UHD graphics.

**Fix (website commit 3d41a6c, pushed 2026-12-08):**
- Blur kept only on the navbar, the bottom download bar and the CamOS banner (`.glass-blur`). Cards, pills, ghost
  buttons, fields, callouts use `--panel: rgba(36,28,26,.62)` / `--panel-2` (no blur).
- `js/liquid.js`: refraction, bezel and specular effects run only with `?glass=lab` in the URL (`GLASS_LAB`).
- Measured (Chrome trace, 4 s scroll, 1920×1200 ×1.25): GPU ms Home 1309 → 471, Guides 2462 → 270 (dropped frames
  56 → 0), Support 1711 → 273.
- **Navbar:** floating rounded pill (`.nav` transparent holder, `.nav-inner` = the pill, more opaque when scrolled),
  soft pill links with active state, orange Download pill, outlined Sign in. Phone (≤860 px): solid `#1f1613` menu
  panel anchored under the bar (absolute, not fixed — a fixed child of a blurred parent misplaces).

**Also that day:** "Get it on Uptodown" badge beside Early Release in the hero card and the Download section (213026d,
links `https://gamepados.en.uptodown.com/android`, white pill `.utd-badge`).

Backups of the pre-change files: `context/recovery/website-*.before-smooth-glass-2026-12-08`.

Related: [[project-website-and-backend]], [[reference-liquid-glass-refraction]].

---
name: gamepados-popup-motion-rules-2026-11-01
description: "How every in-app pop-up/sheet/toast must open and close (shared motion.ts presets, exits quicker than entrances, no backdrop blur) and what was fixed on 2026-11-01"
metadata:
  node_type: memory
  type: project
  originSessionId: c4b4e104-150f-4b04-a2b0-af0bb67f7898
  modified: 2026-11-03T14:52:11.785Z
---

Rule for ALL overlays in `apps/controller-ui` (set 2026-11-01 when Akhil asked for smooth open/close everywhere):

- Use the presets in `src/app/motion.ts`: backdrop = `backdropIn` + `FADE`; card = `cardIn` + `SPRING`; bottom sheet = `sheetIn` + `SPRING`; toast = `toastIn` + `SPRING_SNAP`. Their `exit` already carries `EXIT` (0.14 s, ease-in) / `EXIT_SHEET` (0.2 s): leaving is always quicker than arriving.
- Every pop-up must stay mounted long enough to animate out: wrap in `AnimatePresence` (NOT `{open && ...}` alone, NOT a `display: none` toggle, NOT `if (!open) return null`).
- No `backdrop-blur` / `backdropFilter` on scrims (it re-blurs every frame while the opacity animates). Use a darker plain scrim.
- No bouncy springs on pop-ups; one-off custom spring numbers are what made the app feel stitched together.
- Reduce-motion is already global (`MotionConfig reducedMotion="user"` in main.tsx).
- Measured by `controller-ui/overlay-motion.test.mjs`: backdrop in ~116 ms, card in ~157 ms (no overshoot), closing gone ~149 ms, sheet out ~213 ms.

Fixed 2026-11-01: Share dialog (had no animation at all), feedback sheet (a `display` toggle cancelled both directions), `AppControl` Sheet (no exit, 14px blur), preset editor (blur, no presence), USB toast, orientation curtain (bouncy spring), layout-editor panels (four different spring settings, blur), lockout and toast. Removed the dead bouncy `DialogShell`.

Editor "+" popup (2026-11-03): a container that grows out of the "+" (`popupIn` + `SPRING`, scale 0.88 -> 1, origin derived from `PLUS_OFFSET`), tiles stagger in with `tileIn` (first 12 only), "+" rotates 45 deg into an x, closes with the quicker `EXIT`. **Anything that is fading out must stop taking taps** (`pointerEvents: "none"` in its exit), or a quick second tap acts on a popup that is already leaving (it added two buttons). Guarded by `add-popup.test.mjs`. The reference app (Remote Gamepad) is plain: ~0.1 s fades, no stagger; its touch dots in screen recordings are the recorder's, and recordings under-show smoothness. Akhil wants his own "grow out of where I tapped" feel kept short.

Related: [[gamepados-unity-ads-2026-10-30]].

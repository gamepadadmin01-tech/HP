---
name: project-app-languages
description: "GamepadOS is translated: app in English + 19 languages since 2.1.0 (Arabic listing only, app stays English there); 'Change language' in Settings; PC server follows the phone's language; how strings/listings are produced"
metadata:
  type: project
  updated: 2026-12-27
---

Goal set 2026-11-18 ("languages in our app, Google Play majority languages only"); **shipped in 2.1.0 (73)**.

- **App:** English + 19 languages — zh-CN, ja-JP, pt-BR, es-419, id, hi-IN, es-ES, pt-PT, zh-TW, ru-RU, tr-TR, vi, ko-KR,
  th, de-DE, fr-FR, pl-PL, it-IT, uk. **Not Arabic** (right-to-left; its Play listing keeps the "English for now" line).
  **Shared part since 2026-12-27** (reaches players only with the next bundles, not in 2.2.0 or CamOS 1.1.5):
  `controller-ui/src/kit/i18n` = engine, `LanguageList`, 159 common entries x 19; `src/app/i18n/locales` = GamepadOS's own 380.
  Never the same entry in both. How to add an app: "Languages" in `src/kit/README.md`. Chinese uses full-width punctuation.
- **Missing-word check:** `node i18n-source-scan.test.mjs` (both apps, or `--app=camos --missing=<file>`); every UI build
  runs it first and stops on a sentence without its 19 translations. It also reads the messages of CamOS's Kotlin side.
- **CamOS is still English only:** 430 texts to translate x 19. Its Language page and the build stop are ready and switch on
  by themselves once `src/camos/i18n/locales` is filled. Then also: texts joined with " · " or with a word inside
  ("Main · 720p · Mirrored", "Recording · 0:42 · on your PC") need `t()` in the code, the PC's name `data-no-translate`,
  and a look at 360 px. Android's own notification in CamOS stays English (no `res/values-xx`).
- "Change language" lives in Settings (Automatic = phone language, or pick one). India stays English unless the phone is
  Hindi. Never mirror the controller screen.
- **PC server** shows the phone's language (sent in the "GPN" name frame padding); before a phone connects it uses
  Windows' language. No bundled CJK/Thai/Devanagari fonts — the phone uses Android's fonts, the server loads Windows'.
- **Play listing:** English + 20 languages in `projects/gamepados/marketing/store-listing-2.0/` (`make_translations.py`);
  release notes per language under 500 characters using the app's own button names; translated store screenshots via
  `captions.<lang>.json` (+ tablet 3840×2160 pipeline, 7780edd).

Related: [[project-gamepados-status]], [[project-app-kit]], [[project-camos-status]].

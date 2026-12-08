---
name: project-app-languages
description: "GamepadOS is translated: app in English + 19 languages since 2.1.0 (Arabic listing only, app stays English there); 'Change language' in Settings; PC server follows the phone's language; how strings/listings are produced"
metadata:
  type: project
  updated: 2026-12-08
---

Goal set 2026-11-18 ("languages in our app, Google Play majority languages only"); **shipped in 2.1.0 (73)**.

- **App:** English + 19 languages — zh-CN, ja-JP, pt-BR, es-419, id, hi-IN, es-ES, pt-PT, zh-TW, ru-RU, tr-TR, vi, ko-KR,
  th, de-DE, fr-FR, pl-PL, it-IT, uk. **Not Arabic** (right-to-left; its Play listing keeps the "English for now" line).
  Strings: `controller-ui` `strings.en.json` + one file per locale; every new string must be added to all 19 (scripts in
  the session scratchpad are throwaway — the JSON files are the source). Chinese uses full-width punctuation.
- "Change language" lives in Settings (Automatic = phone language, or pick one). India stays English unless the phone is
  Hindi. Never mirror the controller screen.
- **PC server** shows the phone's language (sent in the "GPN" name frame padding); before a phone connects it uses
  Windows' language. No bundled CJK/Thai/Devanagari fonts — the phone uses Android's fonts, the server loads Windows'.
- **Play listing:** English + 20 languages in `projects/gamepados/marketing/store-listing-2.0/` (`make_translations.py`);
  release notes per language under 500 characters using the app's own button names; translated store screenshots via
  `captions.<lang>.json` (+ tablet 3840×2160 pipeline, 7780edd).

Related: [[project-gamepados-status]].

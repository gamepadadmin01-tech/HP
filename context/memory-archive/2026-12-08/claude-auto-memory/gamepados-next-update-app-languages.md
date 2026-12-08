---
name: gamepados-next-update-app-languages
description: "The goal of the next GamepadOS update (2.1, set 2026-11-18): translate the app itself into the Play listing's languages"
metadata:
  node_type: memory
  type: project
  originSessionId: d3df3443-14c6-4f3f-a9d7-74989f864024
  modified: 2026-11-18T06:20:28.094Z
---

Owner, 2026-11-18: "our goal in next update is adding the languages to our app and google play majority using languages only."

State on that date: the Play listing is already in English + 20 languages (zh-CN, ja-JP, pt-BR, es-419, id, hi-IN,
es-ES, pt-PT, zh-TW, ru-RU, tr-TR, vi, ar, ko-KR, th, de-DE, fr-FR, pl-PL, it-IT, uk), texts in
`projects/gamepados/marketing/store-listing-2.0/` (built by `make_translations.py`). Every translated listing says
"the app is in English for now, your language is coming" — remove that line from all 20 once the app ships translated.
Listings name buttons in English ("See why?", "Lifetime") because the app is English; switch to the app's translated
words when 2.1 ships.

**Why:** listing in a language but app in English risks 1-star "no <language>" reviews; earlier he said countries like
China/Japan read only their own language, while Indian gamers use English (India stays English by default; Hindi only
if the phone is set to Hindi). He earlier asked for a "change language" option (he said in the Plans section).
**How to apply:** store screenshots per language via `captions.<lang>.json` + `raw-<lang>/` (see
`store-graphics/play-2026-11/README.md`); Arabic is right-to-left; never mirror the controller screen.
Related: [[gamepados-final-update-1-4-6]], [[feedback-explain-in-plain-english]].

**Decisions 2026-11-18:** app in the listing languages EXCEPT Arabic (19 + English; the Arabic listing keeps its
"English for now" line). "Change language" lives in Settings (Automatic = phone language, or pick one).
The PC server is translated too, following the PHONE's language: send the language inside the existing NAME frame
(`apps/pc-server-rs/src/player.rs`, "GPN" v1, 48 bytes, every 5 s, handled after input) — put it in the zero padding
after the name so old servers still read the name. Before any phone connects the server uses Windows' language (or
the last phone language it saw). Size plan: no bundled CJK/Thai/Devanagari fonts (phone uses Android's fonts; the
server loads Windows' fonts at runtime — eframe's default fonts lack those scripts).

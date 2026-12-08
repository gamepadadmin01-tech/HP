# Play listing update for 2.1.3: where everything is (2026-12-08)

Drafts only. Nothing was changed in Play Console. Applyra check: ASO health 55 now, 58 with the new English short description.

The finished texts live in `projects/gamepados/marketing/store-listing-2.0/`:

| What | File |
|---|---|
| English listing (default en-IN): name, short, full | `en-US.md` |
| The 19 translated listings | `zh-CN.md zh-TW.md ja-JP.md ko-KR.md hi-IN.md id.md es-ES.md es-419.md pt-BR.md pt-PT.md fr-FR.md de-DE.md it-IT.md ru-RU.md uk.md pl-PL.md tr-TR.md vi.md th.md` |
| All 19 in one file for Play's "Import translations" | `play-translations-2.1.3.txt` |
| "What's new" for 2.1.3, 20 languages (<= 500 chars each) | `release-notes-2.1.3.txt` |
| The script that made the changes (and checks Play's limits) | `update-2.1.3.cjs` |

What changed in the listing text:
1. "Gamepad Server" is now "OSapp Server" (the PC program's real name).
2. New short description (English: "Low latency over Wi-Fi or USB cable, gyro steering, layout editor. No dongle."). The 19 translations keep each language's own word for gamepad or controller and add gyro and the layout editor.
3. Two new blocks before "Free to start": "20 languages" and "Become a tester". The button name in each language is copied from the app's own translation so the words match.
4. App name (English): "GamepadOS: Wireless PC Gamepad" (Applyra 58 against 57 for the old "GamepadOS: PC Phone Controller"; "GamepadOS: Gamepad for PC" scored 50). The old name stays an option.

Tester block: remove it on 31 December (the CamOS offer ends), and again if slots are full.
Translations are drafts: ask a native speaker to look before upload. The app names in the translated listings still start with "Gamepad:" (the 2.0 names); the live English name is "GamepadOS: PC Phone Controller".

Tablet and phone screenshots: see `marketing/store-graphics/play-2026-11/README.md`.
Texts for the notification and the order of steps: `release-2.1.3-draft-texts.md`.

---
name: project-vibration-check-2026-12-08
description: "Why users report 'vibration not working' (the phone blocks it, not the app) and the fix in 2.1.3: Settings > Feel explains the cause with a button, and every feedback ticket carries phone details"
metadata:
  type: project
  updated: 2026-12-10
---

**Trigger:** support ticket from a user (Aman Moktan, 2026-12-08): "Vibration not working on my device." Akhil asked why
users say this and to build logic for this case. Reply to the user was drafted (signed "— GamepadOS"); **the owner sends
it**.

**Cause:** our vibrations carry no special label, so Android treats them as general ("unknown") vibration. **Battery
saver** blocks those outright; the phone's vibration switch / media-vibration level 0 mutes them; **silent mode** and
**Do Not Disturb** block them on some brands (Xiaomi etc.). The app is not broken and gets no error.

**Owner chose (AskUserQuestion):** "Vibration check in Settings" + "Phone details in feedback" (not a label change).

**Built (HP f1ffa5e, in 2.1.3):**
- `MainActivity.vibrationStatus()` → JSON (hasVibrator, batterySaver, ringer, dnd, vibrationSwitch, mediaVibration,
  touchFeedback); `openPhoneSettings("battery"|"sound")`; bridge `getVibrationStatusJson`, `openPhoneSettings`.
- `controller-ui/src/app/store/vibrationCheck.ts`: one problem shown, strongest first: no motor > battery saver >
  vibration off > silent > DND. `VibrationCheck` in `CalmSettings.tsx` (top of Feel, only when App vibration or Game
  rumble is on), re-checks every 4 s and when the app comes back.
- `feedback.ts` `withPhoneDetails()`: every "Submit feedback" message ends with "— Phone details —" (device, Android,
  app version/code, language, vibration summary, random install id), kept under 5000 characters.
- 7 new strings in English + 19 languages; test `vibration-check-dom.test.mjs` (6 checks).

**Not yet seen on a real phone** — his phone dropped off wireless adb; needs the new Wireless debugging IP:port. On his
phone (silent mode) the Feel page should show the silent note.

Related: [[project-gamepados-status]], [[project-open-items]].

**Short taps on simple motors (2026-12-10, for 2.1.4):** mother's vivo I2219 (Android 16, OriginOS 6, GamepadOS 2.1.3):
game rumble felt, button taps not. `dumpsys vibrator_manager`: motor has NO amplitude control and NO primitives
(capabilities ON_CALLBACK only); all settings normal; our taps all "finished" (press 15+30+15 ms, release 9 ms) but too
short to spin the motor up — vivo's own taps are 50-65 ms. First fix (commit abd4652: the phone's own CLICK/TICK/
HEAVY_CLICK) played ~50 ms but felt "negligible" on her phone, and vivo's TICK fallback ran 165-216 ms. **Current code
(uncommitted as of 2026-12-10, test APK `test-builds/GamepadOS-2.1.3-code76-simple-motor-taps-TEST.apk` installed on her
phone):** on such motors the slider sets the tap LENGTH, 30 ms (point 1) to 100 ms (point 10), ~77 ms at point 7; ticks
half; the let-go tap is back (owner wants two taps, press + let-go, like his phone) at half length, delayed until the press
tap ends + 40 ms (a new vibration cuts the playing one). Waiting on the owner's feel verdict before committing for 2.1.4.
Owner's own phone for comparison: POCO X6 Pro 5G (Xiaomi 2311DRK48I, Android 16, adb DAIFEYGEKB89V4QG) = AMPLITUDE_CONTROL
+ many prebaked effects, no primitives → type 1 (strength-controlled taps), untouched by this fix. The app already picks
the style by motor ability, not phone model. Windows `adb pair` (wireless) failed with "protocol fault" on his POCO; use a cable.

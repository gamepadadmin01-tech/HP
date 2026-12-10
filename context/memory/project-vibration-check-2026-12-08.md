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

**Short taps on simple motors (2026-12-10, for 2.1.4):** mother's vivo I2219 (Android 16, OriginOS 6): game rumble felt,
button taps not. `dumpsys vibrator_manager`: capabilities ON_CALLBACK only, supportedEffects = [], no primitives; settings
normal; our 9-15 ms taps "finished" but a spinning-weight (ERM) motor needs ~20-50 ms just to reach speed (TI SLOA207)
and coasts after power stops. Tried first (abd4652): the phone's own CLICK, ~50 ms, felt "negligible"; vivo's TICK
fallback was a 165-216 ms buzz.
**Current logic (MainActivity `Motor` enum + `playHapticEvent`, owner asked for research-based logic):** the motor kind is
read ONCE (lazy): AMPLITUDE (hasAmplitudeControl, checked first, as before) → unchanged 9/14/16 ms taps at the slider
strength; PRIMITIVES (CLICK+TICK, API 30) → unchanged; ONOFF (API 26+, neither) → the slider sets the LENGTH: press
40-100 ms (80 at point 7), "tick"/uiToggle and the let-go tap 60% of that, min 40 ms; the let-go tap waits for the tap
before it to end + 50 ms (tapHandler); any new tap drops a waiting let-go; onDestroy clears it. LEGACY (Android 7) →
unchanged. **Gotcha:** "tick" is ALSO the PRESS haptic of the D-pad and View/Home/Menu (App.tsx STD_BTN_HAPTIC <= 30 →
tier "tick"), so ticks must never be rate-limited or skipped (an early draft did and would have dropped D-pad taps).
Checked: lint NewApi clean for this code (the one left, RenderProcessGoneDetail.didCrash, is old and harmless).
Test copy `test-builds/GamepadOS-2.1.3-code76-simple-motor-taps-TEST.apk`: on his POCO (final), on the vivo only an
earlier draft. Waiting on the feel test; backup `context/recovery/MainActivity.kt.before-motor-profiles-2026-12-10`.
Owner's phone: POCO X6 Pro 5G (Xiaomi 2311DRK48I, Android 16, adb DAIFEYGEKB89V4QG, GamepadOS 2.1.2 sideloaded) =
AMPLITUDE_CONTROL + many prebaked effects, no primitives. Windows `adb pair` (wireless) failed with "protocol fault" on
it; use a cable. Possible next step if a phone guesses wrong: a "Tap style: Auto / Crisp / Strong" choice in Settings →
Feel (not built; owner not asked yet).

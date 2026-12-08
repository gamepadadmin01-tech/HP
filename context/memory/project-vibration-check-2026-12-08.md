---
name: project-vibration-check-2026-12-08
description: "Why users report 'vibration not working' (the phone blocks it, not the app) and the fix in 2.1.3: Settings > Feel explains the cause with a button, and every feedback ticket carries phone details"
metadata:
  type: project
  updated: 2026-12-08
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

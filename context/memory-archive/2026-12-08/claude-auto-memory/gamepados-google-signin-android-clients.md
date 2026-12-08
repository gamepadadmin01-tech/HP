---
name: gamepados-google-signin-android-clients
description: "Why Google sign-in goes to the browser (2026-11-08): Cloud project gamepados-512310 has only the Web OAuth client, no Android clients; the two SHA-1s to register"
metadata:
  node_type: memory
  type: project
  originSessionId: f2cc66f0-40fc-4245-a9ac-8892ce06f6a6
  modified: 2026-11-08T10:50:10.445Z
---

Akhil wants Google sign-in fully inside the app (tap G → Android account list → signed in), no browser.

**Found 2026-11-08:** the app code already tries Android's Credential Manager first (`AdsBridge.googleSignInNative`) and falls back to the browser on any non-cancel error. The native picker fails after the account is chosen because the Google Cloud project holding the Web client (`560255321477-n74e…`, reported at `/api/account/google/config`) — project **`gamepados-512310`**, under the THIRD Google account in his Chrome (`authuser=2`) — has **no Android OAuth clients**. (akhilpitchuka@'s project `gamepados` holds only the Play billing service account; gamepadservices@ has never used Cloud.)

**DONE 2026-11-08:** Akhil created both Android clients (verified exact) and published the consent screen (was Testing with 0 test users, so NO ONE could sign in with Google) → now In production. Works in app 1.4.11 (65)+.

**The fix was:** create two Android OAuth clients in `gamepados-512310`, package `com.gamepad.client`:
- SHA-1 `70:88:DC:FE:59:6A:9D:EA:15:5C:22:FE:C7:D3:C7:D2:5B:20:61:EC` (original key = Play upload key; website + Uptodown)
- SHA-1 `ED:D8:2B:B0:33:1E:80:25:D4:4F:D7:D2:49:92:5E:39:C5:19:56:26` (Play App Signing key, Play Console → App integrity)
No app/server change needed after that. Written up in `projects/gamepados/docs/GOOGLE_SIGNIN_SETUP.md`. Related: [[gamepados-release-signing-2026-11-04]].

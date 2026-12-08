---
name: gamepados-release-signing-2026-11-04
description: "Original Android release keystore RECOVERED from a pendrive on 2026-11-04 (a spare new key exists but is unused); where every copy is, 1.4.14 release state and what Akhil still must do"
metadata:
  node_type: memory
  type: project
  originSessionId: c4b4e104-150f-4b04-a2b0-af0bb67f7898
  modified: 2026-11-04T07:54:52.033Z
---

The release keystore was believed lost in [[incident-hp-folder-deleted-2026-10-28]] but Akhil had copied it to a pendrive (E:, "keys for fun" ~Aug 2026). On 2026-11-04 it was recovered: `E:\GamepadOS\projects\gamepados\apps\android-client\app\release.keystore` (identical to the one in `E:\android-client.zip`), alias `gamepad_key`, PKCS12, cert SHA-1 `70:88:DC:FE:59:6A:9D:EA:15:5C:22:FE:C7:D3:C7:D2:5B:20:61:EC`, SHA-256 `5B:55:37:C6:…`. It is the exact signer of the 1.4.8 and 1.4.12 APKs, so updates over existing installs work, Uptodown accepts it, and the Google sign-in SHA-1 in docs is correct again. The pendrive also has `keys.zip` (service keys, recovery codes, Razorpay key: secrets).

**Copies of the ORIGINAL key (never commit/upload/print):** `apps/android-client/app/release.keystore` (gitignored, in use) with passwords in the gitignored `apps/android-client/local.properties`; `D:\AKHIL\HP\keys\old-release-key-recovered-2026-11-04\`; `C:\Users\akhil\GamepadOS-signing-backup\ORIGINAL-key-recovered-from-pendrive\`; the pendrive. He was told to keep the pendrive safe.

**A SPARE new key** (alias `gamepados`, SHA-1 B9:54:18:E2:…) was made earlier the same day, before the pendrive was found. It is NOT used for any build; files: `D:\AKHIL\HP\keys\android-signing-2026-11-04\` and `C:\Users\akhil\GamepadOS-signing-backup\`. Harmless; can be deleted with his OK.

**Release 1.4.14 (68), rebuilt 2026-11-04 13:24 with the ORIGINAL key:** `D:\AKHIL\HP\projects\gamepados\releases\OLD-1.4.14-DO-NOT-UPLOAD\` holds `-website.apk`, `-uptodown.apk`, `-playstore.aab`, `upload_certificate_ORIGINAL_key.pem`, `SHA256.txt`. Website APK also restaged in the website repo (`backend/downloads/GamepadOS-1.4.14.apk`, local commit 5dae7f5 on top of a6943df, not pushed). Release APK 7.2 MB (1.4.12 was 5.1 MB: Unity Ads adds ~1.4 MB native + ~1 MB code). The 16-17 MB files in Downloads are DEBUG/test builds; about 40 old test APKs sit there and must never be uploaded.

**Pending for him:** Play: because the app was probably enrolled with this key as the upload key, NO upload-key reset is needed; check Play Console, App integrity, that the upload key SHA-1 is 70:88:DC… then upload the AAB (closed-test rules for a new personal account: 12 testers, 14 days). Uptodown: upload the uptodown APK (signature now matches). Website: push the repo, then admin portal Releases, Register & Activate 1.4.14 with RELEASE_KEY (updates install over old versions now). Kill switch for website: only non-live registered versions >= versionCode 65 have a Kill button in Releases.

**Open issue:** "Google sign-in was cancelled" on the website 1.4.12 (old key) build: server config is fine and Google accepts the web request; likely the Google Cloud Android OAuth client (package com.gamepad.client + SHA-1 70:88…) is missing, or the consent screen is in Testing mode. Waiting for his Cloud Console answers. Debug builds (package .dev, debug SHA-1 9E:61:3E:C7:…) can never use native Google sign-in.

**Not verified:** no device or emulator was available, so no release build has run on hardware.

**Version bump (2026-11-04 13:40):** now 1.4.15 (69) because Play may have seen 68. Release files: `D:\AKHIL\HP\projects\gamepados\releases\OLD-1.4.15-DO-NOT-UPLOAD\` (the old folder was renamed `OLD-1.4.14-release-DO-NOT-UPLOAD`). Website APK `backend/downloads/GamepadOS-1.4.15.apk` (local commit 5fc7346). NOTE: website commit a6943df, already pushed, contains a 1.4.14 APK signed with the SPARE new key (replaced locally by 5dae7f5, not yet pushed): never Register/Activate 1.4.14 in the portal, use 1.4.15 only. HP repo commit 0770c90 has the version bump. Nothing pushed by Claude.

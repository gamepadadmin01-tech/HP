# CamOS 1.1.3 (version code 113) — Google Play CLOSED TESTING, test ads

| | |
|---|---|
| Date | 2026-12-09 |
| Status | Built for the Google Play **closed testing** track (replaces 1.1.2, which was not uploaded); to be uploaded by the owner |
| Version | 1.1.3 — version code 113 |
| Package | `com.gamepad.camos` |
| App code (HP repo) | `a5e8a5c` — tag `camos-v1.1.3-code113-build2` (rebuilt 2026-12-09 20:28; the first build, `220b05b` / tag `camos-v1.1.3-code113`, was never uploaded and is in `test-builds/` as SUPERSEDED) |
| Ads | **Google's TEST ad units** (`-PtestAds=true`). Never promote this build to production |
| Going public | after the 14-day closed test: the next version code with the live ids (`gradle bundleRelease` without `-PtestAds`) |
| Signing key SHA-1 | `70:88:DC:FE:59:6A:9D:EA:15:5C:22:FE:C7:D3:C7:D2:5B:20:61:EC` |
| Built with | Gradle 9.8.2, JDK 17.0.20.1+1, UI bundle `npm run build:camos` |
| Not shrunk | `isMinifyEnabled = false` → no mapping file |
| Needs | OSapp Server **2.3.0** on the PC for the Wi-Fi fix (phones that couldn't find the PC) |

## What's new since 1.1.1 (everything in 1.1.2, plus)

- 1.1.2: crash safety net; Webcam for PC vs Security camera made distinct (call-only settings hidden in Security
  camera, Night view, one "Dim after 30 s" switch, heat rule only in Settings → Phone).
- "Update" / Play links open **Google Play** directly. On vivo phones they opened vivo's own App Store, which said
  the app doesn't exist.
- While the home screen says "PC not answering", the app quietly checks again every 10 s, and again whenever you
  come back to the app — no need to tap "Check again".
- USB debugging: when another phone is already streaming, the app no longer says "No PC on the cable".
- Tells the server it is CamOS when it reads your plan, so a tester's 3 days in GamepadOS can unlock only after signing in to CamOS (portal: Testers → "Activate only after signing in to CamOS").

## Rebuild

```
projects/camos/apps/android:  gradle bundleRelease -PtestAds=true   (JAVA_HOME / ANDROID_HOME as in build_apk.bat)
```

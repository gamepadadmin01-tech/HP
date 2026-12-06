# CamOS: its own home (since 2026-12-06)

CamOS turns an Android phone into a webcam for a Windows PC. Package `com.gamepad.camos`.

```
projects/camos/
├── apps/android/            the Android app (was projects/gamepados/apps/camos-android)
├── releases/                every CamOS build by date and version (git-ignored, on this PC only)
├── test-builds/             throwaway test APKs, DO NOT UPLOAD (git-ignored)
├── marketing/
│   ├── store-graphics-2026-12/   Play screenshots, feature graphic, icon (was marketing/store-graphics/camos-2026-12)
│   └── closed-test-2026-12/      invite mail, notification text, owner steps for the closed test
├── docs/                    plan, architecture review, heat manager, quality research (was docs/webcam)
├── RELEASES.md              the table of CamOS releases
└── README.md
```

## What stays in `projects/gamepados/` (CamOS shares it)

- **The CamOS screens**: `apps/controller-ui/src/camos/`, built with `npm run build:camos`
  (they use GamepadOS's account and billing code). Copy `dist-camos/camos.html` to
  `projects/camos/apps/android/app/src/main/assets/dist/index.html`.
- **OSapp Server (the Windows side)**: `apps/pc-server-rs`. Releases of it stay in `projects/gamepados/releases/`.
- **Tools** (JDK 17, Gradle 9.8.2), the website and its backend, and the signing key.
- **Signing**: CamOS uses the same upload key as GamepadOS. `apps/android/app/build.gradle.kts` reads it from
  `../../../gamepados/apps/android-client/` (`local.properties` and `app/release.keystore`).

## Build

Same as GamepadOS: `JAVA_HOME` and `ANDROID_HOME` as in `CLAUDE.md`, Gradle 9.8.2 by absolute path, run from
`projects/camos/apps/android` (`build_apk.bat`, or `gradle bundleRelease`).

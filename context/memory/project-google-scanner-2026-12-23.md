---
name: project-google-scanner-2026-12-23
description: "Pairing with Google's own QR scanner (no camera permission) — a test copy for 2.2.1 behind -PgScan=1; 2.2.0 unchanged"
metadata:
  type: project
  updated: 2026-12-23
---

Owner asked for Google's (or the phone's) scanner and said yes to a test copy for **2.2.1**, 2026-12-23.

- Build: `-PgScan=1` on direct / playstore / uptodown (`src/gscan`; every other build compiles `src/nogscan`, no Google code in it).
  Copy: `projects/gamepados/test-builds/google-scanner-20261223/…SCANTEST-DO-NOT-UPLOAD.apk` (+85 KB). Library `play-services-code-scanner:16.1.0`.
- Flow: Scan → Google's screen → same `onQRScanned`. Our camera screen takes over by itself if the module is not on the phone, Play services
  is missing or does not answer in 1.5 s. The module is asked for after launch (`GoogleScan.prepare`). Server and QR unchanged.
- R8 trap (first copy silently always fell back): ML Kit's `ComponentRegistrar` constructors were stripped → keep rule in proguard-rules.pro.
- Checked: page test `google-scanner.test.mjs`, 42 page tests, unit tests; on his POCO the log says `already installed=true`.
  **Not checked: Google's screen opening and a real scan** (phone was locked, 2 %).
- Before shipping: he scans with it, also lying on its side; try a phone without the module; set it on by default; for Play decide on
  dropping the CAMERA permission (then no fallback there, only typing the key) and add the `barcode_ui` install-time meta-data to the manifest.
- The phone's camera app was rejected: the QR is plain text `ip,port,key`; it would need a link (server change, key in a link).
- Play Console's "bitmap image optimisation" notice (release 76, `qj3.f2`) is inside Google's AdMob 25.5.0, not our code or the scanner. Ignore.

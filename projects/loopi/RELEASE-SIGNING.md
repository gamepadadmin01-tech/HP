# Loopi Android releases

Loopi uses the same direct-download certificate as GamepadOS 2.2.0 and CamOS 1.1.5. Its package remains `app.loopi`. The expected certificate SHA-256 is `5b5537c6375e2373029be69ecdc27cd85b41c48482c74941312886f10367b7cc`.

## Build and sign

Run from the Loopi project in PowerShell 7.2 or newer with the local Android SDK, Build Tools 36.1.0 and a recent JDK. This release used JDK 25.

1. For a new release, increase the version name and code in both `build.ps1` and `app/build.gradle`.
2. Run `./build.ps1` and check the tests. The development APK can update the existing test phone.
3. Run `./sign-release.ps1` to sign the aligned build and check the signer, package and alignment. The output APK and its SHA-256 file are in `releases`.
4. For local distribution staging, run `./sign-release.ps1 -Stage`. This also writes the dated website APK and checksum under Loopi releases and a versioned APK in `../gamepados/releases/R2-UPLOAD`. Staging is local. It does not upload anything or publish a website.

The helper reads the existing GamepadOS keystore and Java properties directly from `../gamepados/apps/android-client`, following CamOS. A trusted checkout elsewhere can use `-AndroidClient` to point to that Android project. The helper checks the certificate before signing and again on the finished APK. It stops if the credential files are unavailable or the certificate changes. Keep the shared key and its protected backup outside archives, uploads and version control.

## Existing installs

The original standalone Loopi key is retired for distribution. Keep it only for recovery of any previously installed experimental builds. The shared release APK cannot update an installation signed with the standalone key or the POCO development key. Uninstalling deletes local Loopi data. Continue using device builds to preserve the POCO's settings and counts.

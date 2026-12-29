# Loopi 1.8.0 verification

Built 29 December 2026 · app.loopi · versionCode 16

## What changed

Users can preview the Music tab before granting Accessibility. Scroll detection and the cross-app bunny share that service. No other special access is requested, and the signed package contains no uses-permission entries. The service declaration is protected by BIND_ACCESSIBILITY_SERVICE. In-app battery help links to Android settings only.

[Reel Counter](https://play.google.com/store/apps/details?id=com.imayu.reelcounter) and [Hazel](https://play.google.com/store/apps/details?id=app.hazel.reelblocker) disclose Accessibility for short-video features. [Aro](https://play.google.com/store/apps/details?id=com.brainbliss.fido) describes a music-reactive pet using display-over-other-apps access. These are the developers’ disclosures. Loopi reuses its existing Accessibility overlay to avoid asking for an additional overlay grant.

## Verification

- All 76 Android tests across simulated Android 14 and 16, plus five native graphics tests on simulated Android 14, passed. Center stage checks included the 1,999 ms boundary, the next frame after two seconds, a touch during expansion, rearming, scrolling, pause, Home, foreground app changes, screen off, preference changes, video budgets and app audio categories.
- Native rendering produced the five base poses used by Shuffle. Core and detector tests passed for limits, replays, feed recognition, resets and duplicate events. Browser checks covered mobile layouts, local music preview, toggles, choices, tempo, permission handling and plan edits.
- The final packaged assets were compared with the source files. The signed public APK, local portal copy and R2 download have the same SHA-256. Release selection, store feed and portal tests passed.

## Device limits

No phone was connected over ADB for this build. Physical Spotify playback, battery use and HyperOS touch routing remain unverified. Playback uses Android's music-active signal, which can include other media. Recognition depends on the player being known or marked as an Android audio app. The preset or tapped tempo does not analyze audio. The [outside touch signal](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_WATCH_OUTSIDE_TOUCH) only identifies the initial down event. Continuous holds and system gestures can behave differently by device.

On a device, test the camera buddy near the status bar, wait two seconds in the player and on Home, then tap a player control and verify that it still works. Test pause, lock, rotate and open a selected video app before an idle deadline. Verify a normal Reel is counted once and that turning off music leaves tracking intact.

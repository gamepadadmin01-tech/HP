---
name: launch-glitch-surfaceview-2026-11-09
description: "The \"app opens twice\" launch glitch was a black SurfaceView under the transparent WebView, not the logo; removed 2026-11-09 (test APK 16)"
metadata:
  node_type: memory
  type: project
  originSessionId: f2cc66f0-40fc-4245-a9ac-8892ce06f6a6
  modified: 2026-11-08T19:20:21.751Z
---

Akhil reported for weeks that the app "renders two times" right after launch (icon -> app -> blank -> app), with
and without the logo. Earlier tries (unifying three different dark colours, seamless-only refresh-rate switching,
removing the logo) did not fix it.

**Root cause found 2026-11-09:** `MainActivity.setupHybridLayout` put a `SurfaceView` ("JNI game canvas") at the
bottom of the layout, under a WebView with a TRANSPARENT background. Nothing ever drew on that surface (native
`initGameplaySurface` only stored the size, which nothing read), but a SurfaceView punches a BLACK hole through
the window wherever the views above it have not painted. At launch the WebView paints a moment after the splash
starts fading, so the screen went brown -> BLACK -> brown.

**Fix (APK 16):** SurfaceView removed; container and WebView background are the app brown `#1A1210`; the WebView
turns transparent only while the QR camera is on (`cameraBehindPage`); new post-splash theme `Theme.App.Main` with
a brown window background (plain Theme.AppCompat.NoActionBar has a grey one). The logo is back (`splash_icon`,
240 ms fade). Browser launch probe showed the page itself is stable after `onUiReady`.

**Why:** never re-add a SurfaceView/TextureView-backed layer under the WebView, and never make the WebView
transparent outside the camera screen. **How to apply:** if he reports a launch flash again, first ask whether
APK 16+ still shows it (screen recording + phone model), then check for anything drawn under the WebView.
Not yet confirmed on his phone. Related: [[gamepados-flat-redesign-next-task]].

**Round 2, same day (APK 22, commit a361fbb):** he still saw a very fast, intermittent jitter "between logo closing
and app opening" on APK 21 (video recording drops the frames). The SurfaceView fix was real but not the whole story.
Three more timing-dependent causes, all fixed: (1) `setKeepOnScreenCondition` BLOCKS the app from drawing, so the
WebView's first draw coincided with the fade and was sometimes not filled in -> removed; the handed-over
SplashScreenView now stays on top while the page paints under it and fades only after onUiReady AND
`WebView.postVisualStateCallback` + one frame (700 ms cap, 4 s failsafe); (2) removing the splash can reset
edge-to-edge for a frame -> `setDecorFitsSystemWindows(false)` re-applied right after `remove()`, and the inset
listener keeps the last real bar height instead of dropping to the 44 px fallback on a transient zero; (3) the
hand-off switched bars to AppCompat default colours -> `Theme.App.Main` has transparent status/nav bars.
**How to apply:** never go back to `setKeepOnScreenCondition`; if it still jitters, get phone model + Android version
and test on that Android version (an emulator needs his OK first).

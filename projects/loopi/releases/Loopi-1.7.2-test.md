# Loopi 1.7.2 beta verification

28 December 2026 · app.loopi · versionCode 15

- Android 14 and 16 simulations passed all 74 tests. These cover permission changes without an observer notification, delayed binding, consent, pausing, battery grants and refusals, restrictions, blocked settings screens, counts, breaks, music reactions and the bunny renderer.
- Core and feed detector suites passed. The browser suite passed setup, plan editing, breaks, access changes, the one-time battery invitation and local feedback. Separate 320 and 390 px checks covered dismissing the prompt, returning from settings, a simulated app relaunch and layout.
- The Android package declares the optional battery exemption request. Accessibility remains the sole access required for counting. Actual approval is controlled by the user.
- Previous and current distribution builds share a certificate. The two test-device builds also match each other. The test signing key differs from the distribution key.
- Website 2.2.1 and portal 2.1.1 were checked in local preview. The production frontend build succeeded and all 53 backend test commands passed. The Android and desktop download buttons returned the same signed APK. The support form selected Loopi and the admin releases route required authentication.

The POCO was unavailable over ADB. Verification excludes physical HyperOS menus, physical installation, background survival and battery drain. None of these checks required changing a user's Android settings or activating a release on the live server.

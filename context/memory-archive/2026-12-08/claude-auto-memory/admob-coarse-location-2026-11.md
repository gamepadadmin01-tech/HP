---
name: admob-coarse-location-2026-11
description: "Google's Nov 2026 notice on coarse-location collection in the Mobile Ads SDK does not affect GamepadOS (no location permission, classic SDK); what to check if that changes"
metadata:
  node_type: memory
  type: project
  originSessionId: d3df3443-14c6-4f3f-a9d7-74989f864024
  modified: 2026-11-18T06:03:04.738Z
---

AdMob notice 2026-11-18: the GMA "Next-Gen" SDK (Android Next-Gen v1.7.0+) collects coarse location when the app holds
a location permission. Checked the same day: GamepadOS uses the classic `play-services-ads` 25.5.0 (not Next-Gen) and
the merged Play manifest has NO `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` (only camera, Wi-Fi state, etc.),
so nothing is collected and the privacy policy needs no change.

**Why:** the owner asked to check this "for the next version".
**How to apply:** if the app ever moves to the Next-Gen ads SDK, or any library/flavour adds a location permission,
either keep it out (`<uses-permission ... tools:node="remove"/>`) or set the SDK's flag to disable location, and update
the privacy policy + Play Data safety form. Related: [[admob-invalid-traffic-2026-10]], [[gamepados-unity-ads-2026-10-30]].

import java.util.Properties
import java.io.FileInputStream

plugins {
    // No Kotlin plugin: AGP 9 has built-in Kotlin support and rejects
    // org.jetbrains.kotlin.android being applied alongside it (see the root
    // build.gradle.kts note).
    id("com.android.application")
}

val localProperties = Properties()
val localPropertiesFile = rootProject.file("local.properties")
if (localPropertiesFile.exists()) {
    localProperties.load(FileInputStream(localPropertiesFile))
}

// ── AdMob: optional rewarded ads (playstore, direct, uptodown) ──────────────
// Debug builds ALWAYS use Google's published test IDs: requesting live ads while
// developing gets an AdMob account suspended. Release builds use the live IDs
// below; while those are blank, release falls back to the test IDs too and the
// build says so loudly (a release with test ads earns nothing, but breaks nothing).
// These IDs are not secrets — they ship inside every APK.
val admobTestAppId = "ca-app-pub-3940256099942544~3347511713"
val admobTestRewardedId = "ca-app-pub-3940256099942544/5224354917"
val admobLiveAppId = "ca-app-pub-5878015482565093~7268347358"        // ca-app-pub-XXXXXXXXXXXXXXXX~NNNNNNNNNN  (AdMob > Apps > App settings)
val admobLiveRewardedId = "ca-app-pub-5878015482565093/2095058092"   // ca-app-pub-XXXXXXXXXXXXXXXX/NNNNNNNNNN  (AdMob > Ad units > the Rewarded unit)
// For test builds that go on the owner's OWN phone: `gradle assembleDirectRelease -PtestAds=true`
// keeps Google's test ad units in the release build, so testing never creates live ad traffic.
// Watching or tapping live ads on the developer's own devices is invalid traffic to AdMob, and
// AdMob limited ad serving on 2026-10-23 for "invalid traffic concerns". Store and website
// builds are built WITHOUT this flag and still carry the live ids.
val admobTestAds = (findProperty("testAds") ?: "false").toString() == "true"
val admobLive = admobLiveAppId.isNotBlank() && admobLiveRewardedId.isNotBlank() && !admobTestAds
// Ad-network test builds (owner, 2026-11-21): `-PadNetwork=admob` (or unity) forces that network in every flavour and
// LOCKS it, so the portal's Play switch cannot move it. Normal builds pass nothing and are unchanged.
val forcedAdNetwork = (findProperty("adNetwork") ?: "").toString().takeIf { it == "admob" || it == "unity" }

android {
    namespace = "com.gamepad.client"
    // Play requires targeting the latest API level (36 as of this release) for new
    // uploads; compileSdk must be >= targetSdk.
    compileSdk = 36
    // Pin to the build-tools actually installed. AGP 8.13 defaults to 35.0.0,
    // which is not on this machine (34.0.0 and 36.1.0 are), and there is no
    // cmdline-tools/sdkmanager here to auto-fetch it — the build fails with
    // "Failed to install ... licences have not been accepted". 36.1.0 is newer
    // than AGP's default, which AGP accepts. Install 35.0.0 or re-pin if this
    // machine's SDK changes.
    buildToolsVersion = "37.0.0"   // newest stable, installed 2026-11-02
    // Pin to the NDK actually installed (local.properties ndk.dir) — AGP
    // otherwise defaults to a newer NDK and fails the build (CXX1104).
    ndkVersion = "29.0.14206865"   // r29, newest stable (was r25): newer compiler, 16 KB page alignment by default

    defaultConfig {
        applicationId = "com.gamepad.client"
        minSdk = 24
        targetSdk = 36
        // versionCode is permanently consumed per-app on Play Console the instant ANY
        // track sees it — even a draft upload that errored out and was never
        // published. 22 got burned during testing, 23 got burned by the upload
        // attempt that hit the 16KB-alignment warning, 24 is the live Play build.
        // EVERY future re-upload to Play, fix or not, needs a fresh number.
        // 25 = 1.3.1: WebViewAssetLoader origin switch (fixes in-app feedback +
        // update check being blocked on the file:// origin) + editor panel scroll
        // fix — activated on the website 2026-07-11, so 25 is consumed too.
        // 26 = 1.3.2: playstore flavor gets updates from Google Play's In-App
        // Updates API instead of the website manifest (site could be ahead of
        // Play review → banner dead-ended on a listing with no update).
        // 27 = 1.3.3: bug-hunt fixes — update-banner callback clobber between the
        // two mounted checkers, preset/pos overrides now persisted, migration
        // replay reloads unconditionally, WebView navigation pinned to our origin,
        // connect-failure Wi-Fi lock leak, JSON-escaped network details, Play
        // interrupted-update recovery, stickmode false warning, slider drag guard.
        // 28 = 1.3.4: feedback UI redesign — "Submit feedback" opens a slide-up
        // tray with the form (+ live char hint so the send button is never a
        // mystery "dead" button), and a "Contact us" button opens the website
        // contact page.
        // 29 = 1.3.5: focused-audit follow-ups — feedback tray always opens fresh
        // (no stale/duplicate send), foreground update re-check no longer blanks
        // an active banner/download, and shouldOverrideUrlLoading now matches the
        // parsed host exactly (a lookalike like appassets…@evil.com is no longer
        // allowed into the privileged WebView).
        // 30 = 1.3.6: build-tooling modernization only (Kotlin 1.9→2.4, Gradle
        // 8.9→8.14.4, androidx core/appcompat/material bumped).
        // 31 = 1.3.7: per-button haptic profiles (d-pad/system = light tick, face/
        // bumper/stick = medium click, triggers = heavy pull, editable per widget)
        // + smoother button animations (snappy press, springy release, color fade).
        // Includes the 1.3.6 toolchain change. Device-test pairing+input before ship.
        // 32 = 1.3.8: controller layout redesign — split LT/RT into independent
        // buttons, increased all button sizes (LB/RB +25%, ABXY +18%, DPAD +20%,
        // system/mode +25%, hybrid stick +21%) to fill the controller more completely.
        // 33 = 1.3.9: transport-coordinator fix — a wireless (QR/manual) connect no
        // longer silently resets the user's explicit Wired-mode choice to "auto";
        // instead a transient wireless-intent flag protects the live Wi-Fi link so
        // the coordinator can't stopEngine() it or open a 2nd-pad WS.
        // 34 = 1.3.10: Standard pad IS now the user's on-device "My Custom Pad"
        // design (getTrueStandardLayout replaced) + rename-pad pill in the editor.
        // 35 = 1.3.11: Standard pad swapped to the user's newer "Replacement" design.
        // 36 = 1.3.12: import/share controller layouts by code (New Layout → Import
        // from Code; Share button on pad cards) backed by /api/pads on the server.
        // 37 = 1.3.13: custom-pad card cleanup — only LAUNCH stays; Edit/Duplicate/
        // Share/Delete moved into a ⋮ menu with an inline delete confirm.
        // 38 = 1.3.14: temperature section is now a plain read-only indicator —
        // removed the fake NOMINAL/OPTIMIZED/ELEVATED status + throttling/bypass copy
        // (the OS handles real thermal throttling); dropped unused shizuku/bypass code.
        // 39 = 1.3.15: ⋮ menu no longer clipped (card overflow) + smoother spring
        // animation; removed "Performance Engine 1000Hz" from System + Advanced tabs;
        // added Privacy Policy link + app version to Advanced tab; opening logo splash.
        // 40 = 1.3.16: NEW "Graphite Steel" theme (charcoal + steel-blue, replaces the
        // neon cyan/purple) + Space Grotesk headings; native Android 12 SplashScreen
        // kills the black cold-start window (branded logo paints instantly, hands off
        // to the JS splash); dropped the deprecated View.SYSTEM_UI_FLAG_* edge-to-edge
        // bitmask (Play "deprecated edge-to-edge APIs" warning) for WindowInsetsController.
        // 41 = 1.3.17: Added manifest compat properties and letterboxing guard for Android 16 large-screen resizability.
        // 42 = 1.3.18: Fixed large-screen letterboxing guard to trigger on cold launch (in onCreate).
        // 43 = 1.3.19: Adaptive large-screen letterboxing: detects portrait (9:20) vs landscape (20:9) controller transitions.
        // 44 = 1.3.20: Unlocked dashboard orientation: allow freely rotating between portrait and landscape (manifest unspecified).
        // 45 = 1.3.21: JS Bridge orientation override: map "portrait" request to "unspecified" so dashboard doesn't re-lock after exiting controller.
        // 46 = 1.3.22: Controller feel + Play-compliance pass. D-pad is strict 4-way
        // (no accidental adjacent/opposite arrows); all button + trigger animations
        // calmed to smooth pale fades with a soft wave shimmer and a glassy rim
        // (translucent body, no solid press fill); analog throttle now tracks the
        // finger 1:1 (dropped the CSS-geometry transition that made it stick);
        // haptics are a short button-touch tick, fired ONCE per press instead of
        // buzzing through the whole trigger pull; gyro indicator moved back BEHIND
        // the buttons (z-0) at 7.5px with no persistent track line, and its glide is
        // now delta-time based so it behaves identically on 60 Hz and 120 Hz panels.
        // Play Console: dropped the unused Material dependency (removes the
        // deprecated setStatusBarColor/setNavigationBarColor edge-to-edge warning,
        // ~830 KB smaller) and replaced the deprecated LAYOUT_IN_DISPLAY_CUTOUT_MODE_
        // SHORT_EDGES with ALWAYS on API 30+.
        // 47 = 1.3.23: (no changelog entry was recorded for this code).
        // 48 = 1.3.24: GamepadOS Account. Bottom nav is Home · System · Account —
        // the old Advanced/Session tab is gone and its About text, update checker
        // and feedback card moved into Account. Signed out, Account IS the sign-in
        // screen (email + password, create account with a 6-digit email code,
        // forgot/reset password); there is no guest identity and no profile or
        // settings are shown until signed in. Layouts are now owned by a storage
        // layer (versioned schema + migrations) instead of inline localStorage, and
        // each pad carries an updatedAt so a cloud save can tell which copy is
        // newer. Account adds a rumble self-test. The rating prompt was rebuilt:
        // stars select on tap and nothing is submitted until Submit is pressed (it
        // previously fired on pointer-down, so a swipe could set a permanent
        // 1-star), under 4 stars asks what went wrong instead of thanking you, and
        // it now matches the app's theme and motion. Dropped the unused shadcn
        // scaffold and 53 unused dependencies — the UI bundle is 62 KB smaller.
        // NOTE: sign-in needs the /api/account/* backend deployed.
        // 49 = 1.3.25: visual system rebuild — "Deep Teal" palette replaces
        // Graphite Steel (surfaces now step 1.23/1.24, Apple's iOS dark ladder;
        // the old 1.11/1.09 step was below the visibility threshold, which is
        // what made the UI read as flat), spring easings solved from the damped-
        // oscillator ODE instead of cubic-beziers (transform only — a colour
        // that overshoots looks like a bug), and a liquid-glass material layer.
        // Glass is deliberately restricted to FIXED chrome (header, bottom bar,
        // modals): a backdrop-filter inside an overflow-y-auto list recomposites
        // the whole blurred region every scroll frame, which juddered Home,
        // System, Account and Connect-to-PC. Everything that scrolls gets a flat
        // translucent fill instead — same look, zero compositing cost. The
        // gameplay overlay (gyro bar, tilt arc, pad canvas) is explicitly
        // excluded so no grey band appears behind the live gyro line.
        // Honours prefers-reduced-transparency.
        // 50 = 1.3.26: three things.
        //  (a) THEME — the app is back on its blue "Slate Navy" identity. The
        //      1.3.25 re-skin retargeted the theme tokens to Deep Teal, but the
        //      Account tab hardcodes its colours (37 hex + 22 rgba vs 2 tokens),
        //      so Account stayed blue while Home/System — which ARE token-driven
        //      — went teal. Rather than repaint Account, the tokens were moved
        //      back onto its palette, which re-skins every token-driven screen at
        //      once. Surfaces are solved to the SAME contrast ladder as before
        //      (1.229/1.235) instead of being picked by eye, and two of Account's
        //      own colours were lifted 8% because they failed AA at the text size
        //      they are used at (#4F86C6 4.22:1, #E0574F 4.28:1 — the latter is
        //      the exact colour the theme file had already rejected once).
        //  (b) GYRO INDICATOR — smoked glass instead of a solid #2CAABA slab with
        //      an 8px glow, matching the pad buttons' material (specular crown +
        //      accent tint + dark underlay + hairline rim). Vertical gradients
        //      only: the bar is scaleX-driven, so a horizontal one would squash
        //      as it fills. Geometry, z-0 layering and the scaleX drive unchanged.
        //  (c) QR CONNECT RELIABILITY — the "scans fine, connects only sometimes"
        //      bug. The verifier gave the whole bring-up (engine start -> GRX
        //      handshake -> first frame -> ACK) ONE 5s shot and called stopEngine()
        //      the moment it expired, so a slow-but-healthy connect was actively
        //      killed and reported as "no response from the PC". Now 3 attempts of
        //      6s with teardown only after the last. The scanner also validates the
        //      pairing key (8 hex chars) instead of dialling with a bad token and
        //      surfacing it as a network fault, and it refreshes the transport
        //      coordinator's wireless-intent stamp while verifying so the
        //      coordinator can no longer stopEngine() an in-flight wireless link.
        // 51 = 1.3.27: BUILD TOOLCHAIN ONLY — no app code changed, the UI bundle
        // is byte-identical to 1.3.26. AGP 8.13.2 -> 9.3.1, which required
        // Gradle 8.14.4 -> 9.6.1 (tools/gradle-9.6.1; AGP 9 needs 9.5.0+) and
        // dropping the org.jetbrains.kotlin.android plugin entirely — AGP 9 has
        // built-in Kotlin and hard-fails if KGP is applied alongside it, so the
        // Kotlin compiler now comes from AGP. ndk.dir was also removed from
        // local.properties (deprecated, [CXX5106]); ndkVersion still pins the
        // same NDK 25.1.8937393, so the native build inputs are unchanged.
        // WHY: Play Console's App Bundle Explorer reported "Repackage classes"
        // and "Resource shrinking optimised" as off — both are R8/AGP defaults
        // that only flip on in AGP 9.
        // ⚠️ AGP 9 reworked the CMake/NDK integration and this app binds JNI by
        // symbol name. A clean build does not prove the native input path still
        // works: device-test pairing + input before this ships.
        // 52 = 1.3.28: RE-RELEASE OF 1.3.27, no code change whatsoever — 51 was
        // already consumed on Play Console (confirmed 2026-08-17), and a
        // versionCode is burned permanently the instant any track sees it. The
        // artifacts are otherwise identical to the 1.3.27 build: AGP 9.3.1 /
        // Gradle 9.6.1 toolchain, same UI bundle, same native inputs.
        // versionName was bumped alongside it so two different builds never share
        // the name "1.3.27" in support conversations.
        // 53 = 1.3.28 again: 52 was ALSO already consumed on Play (2026-08-17).
        // versionName deliberately NOT bumped this time — no user has ever received
        // a build called 1.3.28, so reusing the name is unambiguous, and bumping it
        // per rejected upload would fill the changelog with versions that never
        // shipped. Play only requires versionCode to be unique and increasing.
        // Codes 51 and 52 are both burned; neither can ever be reused.
        // 54 = 1.3.29: the first build since 1.3.26 with real user-facing change,
        // so the versionName moves too (1.3.27/1.3.28 were toolchain-only and
        // versionCode re-rolls after Play consumed 51 and 52).
        //
        //   * Battery: the WS worker's 3 ms tick is now adaptive — 3 ms while
        //     streaming, 250 ms idle. It used to wake ~333x/second for the life
        //     of the app, on every screen, with no clearInterval anywhere.
        //   * Battery: onPause now clears FLAG_KEEP_SCREEN_ON and releases the
        //     Wi-Fi low-latency and multicast locks. Backgrounding used to leave
        //     all three held indefinitely.
        //   * Battery: the gyro requestAnimationFrame loop is screen-gated. It
        //     was the only loop in the app with no isActive guard — a JSON.parse
        //     and a packet send per frame, at 120 Hz, on every screen.
        //   * Anonymous install id on in-app ratings, so feedback from different
        //     people stops collapsing into one apparent person.
        //
        // None of this touches the input path. Findings from the 2026-08-18
        // performance audit; see docs/research/GAMEPADOS_AUDIT_ROUND2.md §7.
        //
        // versionName moved to 1.4.0 (code STAYS 54 — never consumed on Play or
        // registered in the admin portal, so renaming costs nothing). What made
        // this a minor bump rather than another patch: the billing system
        // (plans, the daily quota, the in-app purchase flow) and the launch
        // notice banner, all landed on top of the 1.3.29 base above. Held back
        // from Register & Activate deliberately — see BILLING_DECISIONS.md and
        // RELEASE.md — until it has been tested through, on real hardware,
        // start to finish.
        //
        // 1.4.1 / code 55 — MANDATORY COMPLIANCE BUILD, not a feature release.
        // 54 was uploaded to the Play closed track on 2026-08-25 and is now
        // burned, so this is 55. Play flagged the app the same day: every update
        // from 2026-08-31 is REJECTED unless it ships Play Billing Library 8.0.0
        // or later, and we were on 7.1.1. Bumped straight to 9.1.0 (the current
        // stable, and what Google recommends) rather than 8.x, so the next
        // deadline is not three months away.
        //
        // Done deliberately while billing is still DARK — no service-account
        // JSON on Railway means nothing is purchasable, so a regression in the
        // purchase flow cannot reach a paying customer. That will not be true
        // once billing is switched on, which is exactly why this was not left.
        // 56 = 1.4.2: guest daily trial, plan browsing and gyro lifecycle fixes.
        // 57 = 1.4.3: show the guest introduction only once per installation.
        // 60 = 1.4.6: optional rewarded ads — "Watch an ad · +30 min" (playstore, direct, uptodown).
        // 61 = 1.4.7 (2026-10-02): 1.4.6's code plus the held-input fix (a held LT dropped about once
        //      a minute), a clear controller screen (no time chip, no latency badge), the orange icon
        //      and the one-time-30-minutes rules. Bumped so the owner can upload it to Play.
        // 62 = 1.4.8 (2026-10-05): Wi-Fi input reliability — full state every 8 ms while anything
        //      is held (was 33 ms), buttons sent pressed for at least 30 ms so a quick tap survives
        //      a Wi-Fi hiccup, and a same-size resize no longer releases held fingers.
        // 63 = 1.4.9 (2026-10-13): moves to USB by itself, one USB notice, cleaner Home and Settings.
        //      Built for the stores, so it is NOT reused for anything that differs from it.
        // 64 = 1.4.10 (2026-10-22): a plain sign-in page (no emblem, no tagline) and "Continue with
        //      Google" through the phone's browser and the gamepados://auth link. The Google button
        //      stays hidden until the server reports it switched on, so this build is safe against
        //      a server that has no Google routes yet.
        // 67 = 1.4.13 (2026-11-01): the Touchpad widget (slide a finger to push the right stick, with
        //      the Touchpad Camera sample pad), Unity rewarded ads in the direct and uptodown builds
        //      (Play stays on AdMob), ads offered only under 30 minutes, and every pop-up and sheet
        //      now opens and closes smoothly with one shared set of motion rules.
        // 68 = 1.4.14 (2026-11-02): two UI bundles (Google Play: Google Play Billing + Google's own price,
        //      no Razorpay; everything else: Rs 19 in India and $0.50 elsewhere), Unity ads and Google Play
        //      Billing in the Play build, ad-failure reporting with 20 free minutes, a clean touchpad
        //      (rectangle or circle) with the right-stick sensitivity setting, the Watch-an-ad button on
        //      the Play tab, a lighter "Make it your own" pop-up, and refresh rate capped at 120 Hz.
        // 69 = 1.4.15 (2026-11-04): the 1.4.14 code, rebuilt and signed with the original release key (recovered
        //      from a pendrive), plus the Settings / Connect / Plans clean-up, the editor settings panel
        //      (75% size, draggable) and the clear QR-scanner window. Play had already seen 68, so the code moved.
        // 70 = 1.4.16 (2026-11-05): Google Play purchases that were paid but not yet confirmed by the server are now
        //      handed over when the Plans tab opens, even after the app was restarted (the page used to drop them),
        //      and "You already own this" triggers the same hand-over. Nothing else changed from 1.4.15.
        // 71 = 1.4.17 (2026-11-14): the redesign. Warm flat theme across the app; controller and layout editor open
        //      and close with the 1.4.16 LOADING curtain; "See why?" for connection problems (the likely causes, in
        //      order); Razorpay checkout lighter (UPI + cards, email filled in and locked, app colours); stronger
        //      haptics (80% of the motor's maximum); the player's name sent to the PC server (2.1.5 shows it); Google
        //      Play purchases that do not finish report why; the Play build's ad network switchable from the portal.
        // 72 = 2.0.0 (2026-11-15; owner: the biggest update since launch, so 2.0, never released as 1.4.18): the redesign
        //      of 1.4.17 plus: the Google Play build asks for a rating with Google's own in-app card (stars go
        //      straight to the Play listing) instead of our popup; same rare, after-a-real-session timing. Outside
        //      India, the website/Uptodown builds show "Lifetime on Google Play" (server-driven, already in 1.4.17).
        //      72 was REJECTED on Google Play (2026-11-18, Families ad rules; fixed by setting the audience to 13+),
        //      so that number is spent.
        // 73 = 2.1.0 (2026-11-18): the whole app in 19 languages (Settings → Language, Automatic follows the phone;
        //      no Arabic), Settings reorganised (most-used on top, the rest under More settings, Tilt throttle
        //      removed), Settings backed up to the account, Game rumble remembered, portal notifications in the
        //      player's language, the app language sent to the PC server in the NAME frame.
        //      Uploaded to Play but replaced before review, so that number is spent.
        // 74 = 2.1.1 (2026-11-19): 2.1.0 plus: "Don't share" in Google's sign-in sheet stays in the app (it opened
        //      the browser), Wi-Fi hardware optional (Play warning), Spain-Spanish/Portugal-Portuguese text fixes,
        //      drop-downs close on a softer curve (closing More settings while scrolled down jumped).
        //      Live on Google Play (2026-11-19).
        // 75 = 2.1.2 (2026-12-01): vibration strength sliders (10 points under App vibration and Game rumble, default
        //      point 7 = 20% above 2.1.1), the Settings "Test rumble" now at full strength (it asked for 1 of 255),
        //      scheduled notifications at each player's local time (the app sends its time zone), the rating card
        //      earlier (after 3 sessions of 3+ minutes, was 5 of 5+), a "Rate GamepadOS" row in Settings, Google
        //      sign-in "Don't share" fix and Wi-Fi-optional manifest already in 2.1.1.
        // 76 = 2.1.3 (2026-12-08): the tester program in the Google Play build (invitation, Added/Activate = 3 days
        //      unlimited once, Tester status button), the Rate/Feedback round buttons moved to the Play page, neater
        //      Settings, vibration check (Settings > Feel says why the phone blocks vibration), a crash screen with
        //      Reopen instead of a blank page, blank-screen fix for signed-in players on reopen, Play tab plan card +
        //      Watch an ad on one row, notifications with up to 3 buttons.
        // 85 = 2.2.0 (2026-12-23), never uploaded (like 81 to 84). Since 84: touches on their own thread
        //      (TouchWindow.kt), which send their packet themselves; game rumble straight to the motor; held buttons are let
        //      go when the app is left; faster Wi-Fi/cable switching.
        // 86 = 2.2.0 (2026-12-24), never uploaded: like 85 it could crash when the app was left with a controller open (the
        //      new touch window; see TouchWindow.kt). Since 85: tilt works on phones whose sensor clock counts sleep; no
        //      lock after an ad when Google's reward call comes late; yesterday's play is not charged again on a new day; a
        //      play session that ran out opens again; the second plan's Google Play price and "restore" (ConnectQueue.kt).
        // 87 = 2.2.0 (2026-12-25), the one to upload. Since 86: that crash fixed; a server restart no longer signs a player
        //      out; Back closes notifications, "See why?" and free time instead of leaving the app; a broken handshake packet
        //      or half an answer from the server no longer crashes it; native crashes reach Google Play's reports; about 80
        //      texts that stayed English translated into all 19 languages; the anti-dead zone is backed up.
        // Also: own newer settings are kept with Auto backup off, the feedback form takes every valid address, names a player
        // typed are never translated, and a PC with a new address is found after 0.7 s instead of 3.5 s (engine).
        // 88 = 2.2.1 (2026-12-30): "Make with AI" on Home; no layout name over the controller; short LT / RT drawn right; the new
        //      Instagram link. Test copies of 30 Dec carry the same number: only the files in releases/ are the release.
        // 89 = 2.2.2 without the fast-touch window at all; never uploaded.
        // 90 = 2.2.2 (2026-12-31): the fast-touch window stays, but not on Samsung phones, where it crashed (TouchWindowRules.kt).
        // 91 = 2.2.2 (2026-12-31): 90 plus tilt that rests on a table while the pad is tapped (TableRest in GyroAngle.kt).
        versionCode = 93
        versionName = "2.2.2"

        // AdMob test IDs by default; the release build type swaps in the live ones (see top of file).
        buildConfigField("String", "ADMOB_REWARDED_ID", "\"$admobTestRewardedId\"")
        manifestPlaceholders["admobAppId"] = admobTestAppId
        manifestPlaceholders["appLabel"] = "GamepadOS"

        // Which ad network plays the rewarded ad: "admob" (playstore) or "unity" (direct, uptodown —
        // set in the flavours below, 2026-10-30). The Unity ids are public identifiers, not secrets.
        // UNITY_TEST_MODE shows Unity's test ads only; a live release build turns it off with the AdMob IDs.
        buildConfigField("String", "AD_NETWORK", "\"${forcedAdNetwork ?: "admob"}\"")
        buildConfigField("Boolean", "AD_NETWORK_LOCKED", if (forcedAdNetwork != null) "true" else "false")
        buildConfigField("String", "UNITY_GAME_ID", "\"800418226\"")
        // Test builds only: `-PwebDebug=true` lets Chrome DevTools inspect the WebView (frame timing on a real phone).
        // Never set for a store build: it lets anyone with adb drive the bridge.
        // Tilt without delay (2.2.1): on only in `-PtiltTest=1` builds until the owner has felt it (GyroFilter.kt).
        buildConfigField("Boolean", "TILT_TEST", if ((project.findProperty("tiltTest") ?: "").toString() == "1") "true" else "false")
        buildConfigField("Boolean", "WEB_DEBUG", if (project.findProperty("webDebug") == "true") "true" else "false")
        buildConfigField("String", "UNITY_REWARDED_PLACEMENT", "\"BP_Rewarded_Android\"")
        buildConfigField("boolean", "UNITY_TEST_MODE", "true")

        ndk {
            // Broad device coverage (universal APK for sideload + in-app updater):
            //  arm64-v8a   — all modern phones/tablets (primary)
            //  armeabi-v7a — older / budget 32-bit ARM phones
            //  x86_64      — Android emulators, Chromebooks, x86 tablets
            // (32-bit x86 omitted: effectively dead, only adds size.)
            abiFilters.add("arm64-v8a")
            abiFilters.add("armeabi-v7a")
            abiFilters.add("x86_64")
        }

        externalNativeBuild {
            cmake {
                cppFlags += listOf("-O3", "-flto", "-ffast-math")
            }
        }
    }

    // Two kinds of build:
    //  - "direct": the full-featured build for our own website. Keeps the in-app
    //    self-updater (REQUEST_INSTALL_PACKAGES + FileProvider install trigger).
    //  - "playstore" / "aptoide" / "uptodown" / "amazonstore": the store-safe build.
    //    The self-updater is compiled OUT entirely (no permission declared, no
    //    JS-visible startApkUpdate method — see UpdaterBridge.kt) so every
    //    marketplace gets a clean review; updates instead flow through each
    //    store's own mechanism. All flavors share one applicationId — this is
    //    purely a feature toggle, not a different app identity.
    flavorDimensions += "distribution"
    productFlavors {
        create("direct") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "true")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"direct\"")
            buildConfigField("String", "AD_NETWORK", "\"${forcedAdNetwork ?: "unity"}\"")
        }
        create("playstore") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"playstore\"")
            // Unity ads on Play too since 2026-11-01 (owner's call, after AdMob limited our ad serving).
            // Google Play allows any ad network that follows its Ads policy. The AdMob SDK stays in the
            // build for Google's consent form and a one-line way back: set this to "admob".
            buildConfigField("String", "AD_NETWORK", "\"${forcedAdNetwork ?: "unity"}\"")
        }
        create("aptoide") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"aptoide\"")
        }
        create("uptodown") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"uptodown\"")
            buildConfigField("String", "AD_NETWORK", "\"${forcedAdNetwork ?: "unity"}\"")
        }
        create("amazonstore") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"amazonstore\"")
        }
        create("indusstore") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"indusstore\"")
        }
        create("apkpure") {
            dimension = "distribution"
            buildConfigField("Boolean", "SELF_UPDATE_ENABLED", "false")
            buildConfigField("String", "DISTRIBUTION_CHANNEL", "\"apkpure\"")
        }
    }

    // aptoide/uptodown/amazonstore are identical store-safe builds — they all pull
    // the SAME no-op UpdaterBridge from src/store/java instead of each needing
    // their own copy. playstore has its OWN UpdaterBridge (src/playstore/java):
    // it drives updates through Google Play's In-App Updates API instead of the
    // website manifest, so the banner only appears when Play actually has the
    // new version published (the site can be ahead of Play's review pipeline).
    // ⚠️ AGP 9: these MUST register on `kotlin`, not just `java`. Under AGP 9's
    // built-in Kotlin, `java.srcDir()` adds a dir to the JAVA compilation only —
    // the Kotlin compiler reads `kotlin.srcDir()`, whose convention already
    // covers src/<flavor>/java + src/<flavor>/kotlin. That convention is why
    // direct and playstore kept building on a java-only srcDir (their dirs are
    // named after the flavor) while the five store flavors, which share the
    // non-conventional src/store/java, failed with
    //   "Unresolved reference 'UpdaterBridge'" (MainActivity.kt:560).
    // Registering both keeps Java and Kotlin sources in the same folder working.
    sourceSets {
        listOf("aptoide", "amazonstore", "indusstore", "apkpure").forEach { flavor ->
            getByName(flavor).java.srcDir("src/store/java")
            getByName(flavor).kotlin.srcDir("src/store/java")
        }
        getByName("playstore").java.srcDir("src/playstore/java")
        getByName("playstore").kotlin.srcDir("src/playstore/java")
        // The in-app self-updater (download the APK, verify it, hand it to the installer): the website build, and
        // since 2026-11-09 the Uptodown build too (owner: "direct download in uptodown and website bundles").
        listOf("direct", "uptodown").forEach { flavor ->
            getByName(flavor).java.srcDir("src/direct/java")
            getByName(flavor).kotlin.srcDir("src/direct/java")
        }
        // Rewarded ads: the real AdsBridge (src/ads/java) in the three builds that carry the
        // AdMob SDK, the empty one (src/noads/java) everywhere else — see AdsBridge.kt.
        listOf("playstore", "direct", "uptodown").forEach { flavor ->
            getByName(flavor).java.srcDir("src/ads/java")
            getByName(flavor).kotlin.srcDir("src/ads/java")
        }
        listOf("aptoide", "amazonstore", "indusstore", "apkpure").forEach { flavor ->
            getByName(flavor).java.srcDir("src/noads/java")
            getByName(flavor).kotlin.srcDir("src/noads/java")
        }
        // Unity rewarded ads: the real UnityRewarded in direct and uptodown (2026-10-30) and playstore
        // (2026-11-01). src/nounity (an inert stub) is no longer used by any flavour; it is kept for the
        // day a build has to go back to AdMob only.
        listOf("direct", "uptodown", "playstore").forEach { flavor ->
            getByName(flavor).java.srcDir("src/unityads/java")
            getByName(flavor).kotlin.srcDir("src/unityads/java")
        }
        // Payments (owner's call, 2026-09-30). BillingBridge comes from exactly ONE of:
        //  - src/razorpay/java: the Razorpay checkout (BillingBridge + RazorpayActivity) — direct
        //    (website) and uptodown. It extends whichever UpdaterBridge that flavour has.
        //  - src/playbilling/java: Google Play Billing (BillingBridge) — playstore only, since
        //    2026-11-02. Play requires its own billing for digital goods, so the Play build sells
        //    Lifetime through it and has no Razorpay code at all.
        //  - src/nobilling/java: the empty class — the four stores that mandate their own billing
        //    or have not confirmed ours.
        listOf("direct", "uptodown").forEach { flavor ->
            getByName(flavor).java.srcDir("src/razorpay/java")
            getByName(flavor).kotlin.srcDir("src/razorpay/java")
        }
        // Google's QR scanner (2.2.1 test, 2026-12-23): `-PgScan=1` only, and only where Google Play services already is.
        val gScan = (findProperty("gScan") ?: "").toString() == "1"
        listOf("direct", "playstore", "aptoide", "uptodown", "amazonstore", "indusstore", "apkpure").forEach { flavor ->
            val dir = if (gScan && flavor in listOf("direct", "playstore", "uptodown")) "src/gscan/java" else "src/nogscan/java"
            getByName(flavor).java.srcDir(dir)
            getByName(flavor).kotlin.srcDir(dir)
        }
        getByName("playstore").java.srcDir("src/playbilling/java")
        getByName("playstore").kotlin.srcDir("src/playbilling/java")
        listOf("aptoide", "amazonstore", "indusstore", "apkpure").forEach { flavor ->
            getByName(flavor).java.srcDir("src/nobilling/java")
            getByName(flavor).kotlin.srcDir("src/nobilling/java")
        }
    }

    signingConfigs {
        create("release") {
            storeFile = file("release.keystore")
            storePassword = localProperties.getProperty("keystore.password")
            keyAlias = localProperties.getProperty("key.alias")
            keyPassword = localProperties.getProperty("key.password")
        }
    }

    buildTypes {
        // A debug build installs as com.gamepad.client.dev, so a test build
        // pointed at a LAN backend sits BESIDE the real app instead of
        // replacing it — the release APK is signed with release.keystore and a
        // debug-signed APK of the same applicationId could only be installed by
        // uninstalling first, taking the user's layouts with it.
        debug {
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            // Test pattern receiver (hold A + circle the stick on a PC command). Debug only.
            externalNativeBuild {
                cmake {
                    cppFlags += listOf("-DGAMEPAD_TEST_PATTERN")
                }
            }
        }
        release {
            // Colour test builds only (owner, 2026-11-08): `-PthemeTest=warm` or `-PthemeTest=cool` makes an
            // APK that installs BESIDE the real app (its own id and launcher name), for comparing colours on a
            // phone. Normal builds never pass it and are unchanged. Google sign-in and Play billing do not
            // work in these test apps (they are tied to the real app id); pairing with the PC does.
            // Link test builds only (2026-12-21): `-PlinkTest=1` compiles the automatic link test into the engine
            // (src/main/cpp/linktest.h). Same app id, so it installs over the real app and keeps the pairing; the
            // version name says "-linktest". NEVER upload such a build anywhere.
            if ((findProperty("linkTest") ?: "").toString() == "1") {
                versionNameSuffix = "-linktest"
                externalNativeBuild { cmake { cppFlags += listOf("-DGAMEPAD_LINK_TEST") } }
            }
            if ((findProperty("tiltTest") ?: "").toString() == "1") versionNameSuffix = "-tilttest"
            if ((findProperty("gScan") ?: "").toString() == "1") versionNameSuffix = "-scantest"
            val themeTest = (findProperty("themeTest") ?: "").toString()
            if (themeTest == "warm" || themeTest == "cool") {
                applicationIdSuffix = ".$themeTest"
                versionNameSuffix = "-$themeTest-test"
                manifestPlaceholders["appLabel"] = "GamepadOS " + themeTest.replaceFirstChar { it.uppercase() }
            }
            isMinifyEnabled = true
            isShrinkResources = true   // strip unused resources (smaller APK for users)
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("release")
            if (admobLive) {
                buildConfigField("String", "ADMOB_REWARDED_ID", "\"$admobLiveRewardedId\"")
                manifestPlaceholders["admobAppId"] = admobLiveAppId
                buildConfigField("boolean", "UNITY_TEST_MODE", "false")
            } else {
                println("WARNING: AdMob live IDs are blank in app/build.gradle.kts -- this RELEASE build shows Google TEST ads and earns nothing.")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    // Kotlin 2.x removed the android{ kotlinOptions {} } block — the jvmTarget now
    // lives in the top-level kotlin{} compilerOptions DSL below.
    externalNativeBuild {
        cmake {
            path("src/main/cpp/CMakeLists.txt")
            version = "4.1.2"
        }
    }
    buildFeatures {
        // BuildConfig.DEBUG gates the dev-server probe and WebView debugging so
        // they never run in release builds. (AGP 8 no longer generates
        // BuildConfig unless this is explicitly enabled.)
        buildConfig = true
        // viewBinding removed: the UI is built entirely in code / the WebView,
        // there are no XML layouts, so no binding classes were ever generated.
    }
}

// Kotlin 2.x compilerOptions DSL (replaces the removed kotlinOptions block).
// JVM_1_8 kept to match the Java compileOptions above and avoid any behaviour
// change from the toolchain bump.
kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_1_8)
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    // NOTE: com.google.android.material was REMOVED (2026-07-19). It was never
    // referenced by any code, theme or layout (the splash theme parents off
    // Theme.SplashScreen), but its bundled datepicker classes call
    // Window.setStatusBarColor / setNavigationBarColor — both deprecated in
    // Android 15 — which is exactly what Play Console flagged under "deprecated
    // APIs for edge-to-edge". Dropping the unused dep removes the warning at the
    // source and shrinks the APK. Re-add ONLY if a Material component is used.
    // WebViewAssetLoader — serves the bundled UI from the secure
    // https://appassets.androidplatform.net origin (see MainActivity).
    implementation("androidx.webkit:webkit:1.10.0")

    // Core SplashScreen — the Android 12+ SplashScreen API backported to API 24.
    // Draws the branded logo on splash_bg from the instant the process starts,
    // eliminating the black cold-start window (see Theme.App.Splash + MainActivity).
    implementation("androidx.core:core-splashscreen:1.0.1")

    // CameraX (camera + frame analysis for QR scanning)
    // 1.4.0 resolves the Play Console 16 KB page-size warning for
    // libimage_processing_util_jni.so (the 1.3.x .so wasn't 16K-aligned).
    val cameraxVersion = "1.4.0"
    implementation("androidx.camera:camera-core:$cameraxVersion")
    implementation("androidx.camera:camera-camera2:$cameraxVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraxVersion")
    implementation("androidx.camera:camera-view:$cameraxVersion")

    // ZXing — lightweight, offline QR decoding (replaces ML Kit's ~4.9 MB bundle)
    implementation("com.google.zxing:core:3.5.3")

    // Tink — X25519 + HKDF for the GRX encrypted-input handshake (GrxCrypto.kt).
    // AES-GCM itself uses javax.crypto (hardware AES). Confirm version on build.
    implementation("com.google.crypto.tink:tink-android:1.13.0")

    // Play In-App Updates — playstore flavor ONLY (src/playstore UpdaterBridge).
    // Must never leak into direct/other-store builds: Play-services update UI in
    // a non-Play build is dead weight and confuses store reviews.
    add("playstoreImplementation", "com.google.android.play:app-update:2.1.0")
    // Play In-App Review (2026-11-15): Google's rating card, playstore ONLY (src/playstore UpdaterBridge).
    add("playstoreImplementation", "com.google.android.play:review:2.0.2")

    // ── Billing, per flavor ──────────────────────────────────────────────────
    // Deliberately NOT in the shared `implementation` block. Each store forbids
    // the others' payment path for digital goods, so the SDK a build must not
    // use is not merely unreachable in it — it is not in the APK at all. The
    // matching BillingBridge lives in the same flavor's source set
    // (src/playstore/java, src/direct/java) and src/store/java has neither.
    //
    // Google Play Billing — playstore flavor only.
    // 9.1.0, NOT 7.x. Play rejects every update from 2026-08-31 that ships a
    // Billing Library below 8.0.0. Went to 9.1.0 (current stable) rather than
    // the 8.0.0 floor so this is not due again in a few months; its two extra
    // requirements are already met here (targetSdk >= 35, androidx.core >= 1.9
    // — we are on 36 and 1.13.1).
    //
    // The one source change 8.0.0 forced: queryProductDetailsAsync's callback
    // now hands back a QueryProductDetailsResult, not a bare List<ProductDetails>
    // — see BillingBridge.queryAndLaunch. Everything else in BillingBridge was
    // already on the post-8.0 API (PendingPurchasesParams, QueryPurchasesParams),
    // and none of the APIs 8.0.0 deleted (queryPurchaseHistory,
    // querySkuDetailsAsync, the no-arg enablePendingPurchases, the skuType
    // queryPurchasesAsync overload) were ever used here.
    // (2026-09-30) The Play Billing library was removed from the playstore build while Play sold
    // nothing. (2026-11-02) It is back, with the archived BillingBridge cut down to one one-time
    // product (src/playbilling/java): Google Play requires its own billing for digital goods.
    // The library adds the BILLING permission by itself; keep it current (Google sets deadlines).
    add("playstoreImplementation", "com.android.billingclient:billing-ktx:9.1.0")
    // Razorpay Checkout — direct flavor only (our own site's build, no store cut).
    // 1.6.38, NOT 1.6.40. From 1.6.40 the SDK is split into
    // com.razorpay:checkout + com.razorpay:core, and both artifacts declare the
    // namespace "com.razorpay" -- which AGP 9 rejects outright at manifest
    // merge ("Namespace is used in multiple modules"). It compiles fine and
    // fails only when an APK is actually assembled, so do not "upgrade" this
    // without assembling a direct build to check.
    add("directImplementation", "com.razorpay:checkout:1.6.38")
    // Uptodown sells Lifetime with the same checkout since 2026-09-30 (owner's call).
    add("uptodownImplementation", "com.razorpay:checkout:1.6.38")

    // Unity Ads (rewarded) — the website APK (direct), uptodown and, since 2026-11-01, the Play build.
    add("directImplementation", "com.unity3d.ads:unity-ads:4.20.1")
    add("uptodownImplementation", "com.unity3d.ads:unity-ads:4.20.1")
    add("playstoreImplementation", "com.unity3d.ads:unity-ads:4.20.1")

    // AdMob rewarded ads + Google's consent form (UMP) — playstore, direct and uptodown ONLY
    // (owner's call, 2026-09-29). The other store builds must not carry an ad SDK at all.
    // Each of these flavours' manifests carries the APPLICATION_ID meta-data the SDK requires.
    listOf("playstore", "direct", "uptodown").forEach { flavor ->
        add("${flavor}Implementation", "com.google.android.gms:play-services-ads:25.5.0")
        add("${flavor}Implementation", "com.google.android.ump:user-messaging-platform:4.0.0")
        if ((project.findProperty("gScan") ?: "").toString() == "1")
            add("${flavor}Implementation", "com.google.android.gms:play-services-code-scanner:16.1.0")
        // The ads SDK asks for WorkManager 2.7.0 (2021), whose Room rules predate R8 full mode and
        // crashed the first 1.4.6 build at launch; the current release has correct rules (see proguard-rules.pro).
        add("${flavor}Implementation", "androidx.work:work-runtime:2.12.0")
        // Sign in with Google through Android's own account chooser (no browser), in the same three
        // flavours that already carry Google Play services. The other store builds do not get it and
        // use the browser flow; see AdsBridge.googleSignInNative and store/account.ts.
        add("${flavor}Implementation", "androidx.credentials:credentials:1.5.0")
        add("${flavor}Implementation", "androidx.credentials:credentials-play-services-auth:1.5.0")
        add("${flavor}Implementation", "com.google.android.libraries.identity.googleid:googleid:1.1.1")
    }
}

// ── Two UI bundles, one per kind of build (owner, 2026-11-02) ────────────────
// The controller UI is built twice from the same source (apps/controller-ui: `npm run build:all`):
//   dist/index.html       -> src/main/assets/dist/index.html       every flavour except Play
//   dist-play/index.html  -> src/playstore/assets/dist/index.html  the Google Play flavour
// A flavour's own assets override main's, so the Play build never even contains the other bundle. The Play
// bundle has no Razorpay code and no price of ours (Google Play shows its own); the other bundle shows
// rupees in India and dollars elsewhere. Each bundle carries <meta name="gp-bundle" content="play|web">.
// This check stops the build when a flavour is about to ship the wrong one (or none), which is the mistake
// that would otherwise only show up on a customer's phone.
tasks.configureEach {
    val m = Regex("^merge(Playstore|Direct|Aptoide|Uptodown|Amazonstore|Indusstore|Apkpure)(Debug|Release)Assets$").find(name)
    if (m != null) {
        val play = m.groupValues[1] == "Playstore"
        doFirst {
            val rel = if (play) "src/playstore/assets/dist/index.html" else "src/main/assets/dist/index.html"
            val want = if (play) "play" else "web"
            val f = file(rel)
            check(f.exists() && f.readText().contains("name=\"gp-bundle\" content=\"$want\"")) {
                "$name: $rel is missing or is not the '$want' UI bundle. In apps/controller-ui run `npm run build:all`, then copy " +
                    "dist/index.html -> app/src/main/assets/dist/ and dist-play/index.html -> app/src/playstore/assets/dist/."
            }
        }
    }
}

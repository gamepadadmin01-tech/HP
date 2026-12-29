# Loopi 1.8.0

An Android 9+ prototype for counting short videos with a companion near the front camera. The app uses a native accessibility service and Canvas overlay. The dashboard uses a local WebView. It requests no internet, camera, microphone, or screen capture permission. The browser preview uses sample data only.

## Music and permissions in 1.8.0

Open **Music** to preview the bunny without enabling a service. Choose Shuffle, Sway, Hop, Dream, Party or Hearts and set the pace using **Tap beat** or the BPM controls. Turn on **Dance to music** for the camera companion. A new installation starts with music off. Loopi detects playback on the phone using Android's music activity flag and playback callbacks. The pace is a preset or your own tempo. Loopi does not analyze a song, record audio or read notifications.

With **Center stage** on, play music in a recognized player and leave the screen alone for two seconds. Loopi moves from the camera to the middle, grows and dances until touched. It can follow the song onto Home. Other apps keep the smaller companion and selected video feeds take priority. A hidden camera buddy, an active break notice, screen lock or paused playback prevent the large dance. Spotify, Apple Music, JioSaavn, Amazon Music, YouTube Music, SoundCloud and other known players are recognized, along with apps Android identifies as audio players.

The visible, non-interactive music window can receive a touch-down signal from Android. Loopi uses its timing and scroll events to reset an idle deadline. It never intercepts taps, records coordinates or stores a history. Android does not send a continuous touch stream. Long stationary presses and some system gestures may pass without another notification.

## Access and background settings

Loopi checks the enabled service and the counter connection separately. Returning from Android Settings triggers an immediate check and a few short follow-up checks while the dashboard is visible. They stop when you leave. If access is enabled before you agree in Loopi, the app asks for consent before counting.

The APK declares no uses-permission entries. To count over other apps and draw the bunny, enable Loopi video counter in Accessibility after reviewing the disclosure. Loopi no longer asks for a battery exemption. **Settings → Background battery** remains available for troubleshooting. Xiaomi, Redmi and POCO may have separate Battery saver and Background autostart controls that Loopi cannot read.

Use `Loopi-1.8.0.apk` in the shared local R2 upload folder for distribution. It matches `releases/Loopi-1.8.0-release.apk` and uses the same certificate as GamepadOS and CamOS. The POCO test installation uses `releases/Loopi-1.8.0-device.apk` to keep its existing data. Keep the device build private. See [test notes](releases/Loopi-1.8.0-test.md) and [signing instructions](RELEASE-SIGNING.md).

## First break in 1.7.1

The counter and break notice share Android's hardware renderer. No extra window or idle animation is used to warm it up. The notice starts from its first draw and limits the visual jump after a delayed frame. The animation ends on the original deadline. After sending Back, Loopi defers another window query during the short retry delay. Switching to a different tracked app immediately starts its own check.

On the POCO X6 Pro, a fresh process counted three Instagram Reels and returned to the feed. The first notice took 18 ms to reach its first draw. Its longest interval between draws was 32 ms, down from 149 ms in the earlier test. The next notice peaked at 30 ms. These are UI draw measurements, not a guarantee of frame presentation. See the [device test notes](releases/Loopi-1.7.1-test.md).

## Daily plans in 1.7

- On first launch, try the sample feed, select the apps, confirm a daily allowance per app, choose a reset time and break mode, then place or hide the camera buddy. The time starts blank. Review the plan before saving. You can continue without enabling Accessibility. Loopi has no account or sign-in step.
- Open **Settings → Edit plan** to change these choices. Edits keep existing counts and the current bonus. During a break use **Edit next plan** to prepare a replacement. It starts when the current break expires. You can edit or cancel it before then. Camera placement can change immediately.
- Home, Insights, Music and Settings now have separate tabs. Video reactions remain automatic. Existing dance preferences are retained.
- **Settings → Feedback** saves one private note of up to 1,000 characters on this device. Reopen it to edit, or clear the text and choose **Delete saved note**. No feedback is transmitted. The browser preview only holds the note in memory until reload.

## Independent video allowances in 1.6

Each selected app has its own counter and break. They use the same daily limit, hidden bonus and reset time. The dashboard total and weekly history still include all views. Existing app counts are retained. A break in one app keeps the limit settings fixed until reset, but leaves the other apps available until they use their own allowances. A break in Instagram has no effect on YouTube Shorts.

## Music dance and tap tempo in 1.6

Version 1.6 provided a dance picker and tap tempo. The 1.7 interface uses automatic reactions.

Music dance starts off disabled on a fresh install. Start playback inside Spotify, Apple Music, JioSaavn, Amazon Music or YouTube Music. The dance continues when you go Home and stops on pause or screen-off. Video tracking, a hidden camera buddy and the break notice take priority. A video lock does not disable unrelated music apps. Return to the player to restart after an interruption. Music never spends a video view.

Android's AudioManager reports device-wide playback. Other media can keep the dance going. Loopi uses a preset rhythm. It does not capture sound or read song names. No microphone, notification access, additional service or background polling is required. Automated tests cover five minutes of simulated playback, pause and restart. A POCO X6 Pro running Spotify 9.2.10.3040 showed the dancing buddy in Spotify and on the home screen.

## Break animation in 1.4.2

The short notice follows the display refresh cycle while visible. The yawn now opens and closes gradually. The idle bunny uses the same low-power cadence as before. On a POCO X6 Pro the old notice drew 74 frames in 5.6 seconds, including 37 gaps over 40 ms. The new notice drew 425 frames on a cold start and 373 on a warm start with one and zero such gaps respectively. These numbers measure draw calls in an instrumented accessibility overlay, not guaranteed display frame rates.

## Instagram counter fix in 1.4.1

The Android notification shade can briefly cover Instagram while a Reel keeps playing. In 1.4 this caused an extra count when the shade closed. Loopi now hides the bunny and remembers the Reel in memory while Android's system interface covers it. It resumes the existing session when the same Instagram window returns. A genuine app switch, a different player window, or turning the screen off can still start a new session.

Tests on simulated Android 14 and 16 cover five minutes of playback followed by multiple scroll events from one swipe, repeated notification shade interruptions one view before a break, and leaving Instagram through the shade. The interruption test reproduced the extra count before the change. No new permission or background timer is used.

On the POCO a selected Reel stayed at five views for over five minutes, including two system shade interruptions. A single swipe generated three scroll events and raised the count to six. The camera buddy, total and Instagram subtotal agreed. That Reel did not report a progress percentage, so its exact replay count was unavailable.

## Break animation in 1.4

At the limit, Loopi yawns and expands from the camera area for about 5.6 seconds. The notice gives the actual count, the remaining break rounded up to a minute and the unlock time. A short-video break and a whole-app lock use different captions. The existing reset schedule is unchanged. Choosing Hidden keeps the animation off and uses a brief text message. The notice ignores touch, respects the system animation setting, and is cancelled on screen-off or service shutdown.

Instagram now has a short settling period on entry. Loopi checks the active player window again after scanning, removes pending animation callbacks on exit, and keeps a single break notice visible across repeated launches. Automated tests simulate reopening on Android 14 and 16.

### Live Instagram check on the POCO X6 Pro

On Android 16 with HyperOS and Instagram 461.0.0.0.0, Battery saver froze the process on leaving Reels even though Accessibility reported a connected service. If the bunny disappears after reopening Instagram, try **Loopi → App info → Power → No restrictions** on this phone. This optional setting may use more battery. The bunny returned on three subsequent opens. App Lock checks can restart the service, so this test does not establish uninterrupted overnight operation.

The diagnostic build used separate counters, a 16-view limit, two bonus views and a shortened reset. Fourteen controlled swipes added 14 views. Three plays of one Reel used a single view. Returning to the player after leaving Instagram counted as a new session. At 18 views the [break notice](releases/Loopi-1.4-live-break.png) lasted 5.6 seconds. Three attempts to open Reels returned to Instagram Home. Two seconds after the scheduled reset, Reels opened with a count of 1. The regular 1.4 build was restored and its camera overlay verified.

## Counting fix in 1.3.1

A Reel can loop repeatedly without using extra views. Progress wraps change the bunny's expression. The Instagram counter requires a vertical scroll to a different page after the first view. Changing labels, scrolling sideways, and opening and closing the comments on the same Reel do not count as page changes. A new feed session can count the same video again. If Instagram omits vertical scroll events, some swipes may be missed.

An automated playback trace reproduced five counts on one Reel in 1.2 and 1.3. The same trace on 1.3.1 produced one count and five playback passes. A separate Android test checks the shared allowance, Instagram subtotal, daily history, and break behavior when the next Reel starts. Existing totals cannot be corrected automatically because no per-video history is kept.

## New in 1.3

- Swipe up on Loopi or tap **Next clip** and **Replay** to try seven sample plays. The tour runs offline before access is requested. Version 1.7 requires a plan before the optional Accessibility step.
- Choose a daily limit, reset time and break mode. New installs start with Instagram and **Short videos only**. Existing installations retain their whole-app rule and saved counts. Change the rule in **At my limit** before the next break. Users who already opted in go straight to Home.
- Accessibility is the only Android access Loopi needs for tracking. It draws the bunny as an accessibility overlay. Android may separately restrict sideloaded apps. No usage access, separate overlay permission or notification permission is requested. Battery settings are optional troubleshooting links.
- A paused counter displays a connection hint on Home. The tracking panel links to background settings on supported devices. No additional monitoring service runs.

## Getting started

1. Install the test APK over an earlier Loopi build to keep the existing counts and settings. Existing users can use **Settings → Edit plan**.
2. For a new install, select the apps to track, set the daily count and unlock time and choose the break mode and camera position. Review the choices and save. One hidden number from 1 through 10 is drawn per reset cycle. Editing the settings or restarting does not reroll it.
3. Read the Accessibility disclosure, and enable **Loopi video counter** in Android Accessibility if you agree. Some Android installations restrict accessibility for sideloaded apps. Keep tracking off if you do not trust the build.
4. Return to Loopi. If Android access was enabled before in-app consent, tap **Finish setup** to review and agree. The green **Tracking on** badge appears after the service connects. Tap it to see the permission, consent, and live counter states. The dashboard bunny itself is always visible. It is not a connection indicator.
5. Tap **Test camera buddy** while connected. Try **Below camera** in Settings if the status bar or camera hides it. The test lasts five seconds and leaves your counts unchanged. After visiting a selected feed, the tracking panel shows the last selected app detected and the last app with a counted view during this connection. These two indicators are kept in memory.
6. The camera bunny has ten stages, two replay faces, and six quick reactions including a wave on arrival and a dizzy face for rapid swipes early in the cycle.

### If access looks stuck

A configured service can take a moment to connect. The tracking panel updates when Android binds or unbinds the service. If it remains disconnected, the panel offers **Check again** and a shortcut to Accessibility after seven seconds. Check that Android has enabled the service itself, not just an accessibility shortcut. If the last app appears but views stay at zero, that indicates a feed recognition issue. Record the app name, version, phone model and Android version when reporting problems. No personal video details are needed.

On the POCO X6 Pro with HyperOS, swiping Loopi away from Recents can kill the counter process. If tracking stops, allow **Background autostart** for Loopi and set **Battery saver** to **No restrictions** under its App info. These settings can increase battery use. Android still controls when the service can run.

## Behavior and limitations

- Accepted clip starts count as views. The last clip starts a break until reset. **Short videos only** uses Android Back when a short-video viewer is detected. This normally leaves messages, search and other posts available. A short video opened from a message can be dismissed, and Back can exit apps that open directly to a feed. Recognition and navigation can vary by app and version. **Entire apps** requests Home on the threshold and on every launch of a selected app before reset, including messages. Android may briefly display the app first.
- The service cannot force-stop another app. Disabling Accessibility, uninstalling, clearing storage or changes to the system clock can defeat the restriction. This is a personal reminder, not parental control or a device policy.
- One reset occurs at the next scheduled local time. Stored deadlines remain absolute until the next cycle or a pre-lock schedule edit. The service checks for expiry on the next relevant interaction. Insights uses calendar dates. The main total uses reset cycles. Turning off a tracked app preserves views already counted.
- Instagram Reels and YouTube Shorts are the primary targets. Other feeds are experimental. The optional scan adds launcher apps categorized by Android as Social or Video, up to 30 total entries. Only check apps with short video feeds. Selecting an app does not guarantee its player exposes the necessary signals.
- Accessibility provides incomplete information. The service matches visible controls, page changes, captions or author fingerprints, and progress wrapping from at least 80% to at most 15%. The second pass looks intrigued and subsequent passes look bored. A seek can resemble a replay. Fast swipes, hidden controls, switching apps, app updates, localization or inaccessible rendering may cause missed or extra views. In the Instagram viewer, Loopi waits for the vertical pager to settle and prioritizes its index over changing metadata. A background worker scans one bounded tree at a time and discards stale results when the foreground changes.
- Background work is event driven. The idle counter draws at about eight frames per second. The music window uses a separate cadence and a bounded square for the ongoing center dance. It stops on feed exit or screen off. It may briefly show during a test or when a break starts. No battery benchmark has been performed.
- Accessibility can access sensitive screen content. Loopi checks foreground package names and reads visible UI nodes only inside selected packages. It stores local settings, catalog entries, counts and the reset deadline. Password and editable fields are skipped. Loopi checks accessibility descriptions and selected player text. Labels used to recognize clips are processed transiently. Android Settings can always turn off the service.

## Build and checks

Use PowerShell 7, Android SDK platform 36, Build Tools 36.1.0 and a JDK with Java 11 compilation support. Run `./build.ps1 -Sdk <SDK root> -Jdk <JDK root>`. This builds and signs `build/Loopi.apk` using the local Android debug key, verifies the APK and runs JVM logic and synthetic detector tests. The project also contains Gradle configuration for Android Studio. The direct SDK build was used here.

For browser checks, run `npm install --prefix build playwright-core`, set the CHROME environment variable to the Chromium executable, and run `node tests/ui.cjs`. Open `app/src/main/assets/index.html` for the preview. The bundled Nunito font is licensed under the SIL Open Font License, included in the assets.

The Android framework tests use Robolectric on simulated Android 14 and 16. From the project root run `gradle :app:testDebugUnitTest` with Gradle 9.8.2. They exercise consent, connection delays, app lifecycle events, the preview, selected-app detection, simulated Home requests, persistence, expiry and native Canvas rendering. Browser tests cover interaction and connection state transitions. These tests do not establish live feed compatibility or physical overlay placement.

### Testing 1.3

The Android framework tests cover upgrade behavior, continuing without granting access, both break modes, a late player result after navigating to messages, reset and restart. Browser tests cover the walkthrough, practice gestures, screen sizes, scope choice, consent and recovery. Feed-only navigation still needs testing against live apps on each target device.

### Earlier device checks for 1.2

On a POCO X6 Pro running Android 16 with HyperOS and Instagram 461.0.0.0.0, a diagnostic build with separate preferences reproduced the extra count during a swipe. After the fix, ten deliberate swipes added ten views and five faster swipes added five. The bunny disappeared on the regular feed. A Reel exposing playback progress triggered the second and third pass expressions. Two further swipes counted after the service restarted.

A separate short cycle used a fixed limit of one and a test bonus of two. The third accepted view sent Instagram to Home, a second launch was blocked, and after the scheduled reset the first view counted again. The signed build uses the normal random draw and the original preferences. The installed APK was verified against the signed file. Android rebound the service after Loopi was dismissed from Recents on both builds with the app-specific power settings above.

The tests do not cover overnight idle, a full device reboot, every Instagram player variant, other live video apps or other manufacturers. Recheck accuracy when app versions change. The counter may miss clips when swiping faster than the pager settles. Disabling Accessibility or force-stopping Loopi can interrupt counting.

There is no iOS target.

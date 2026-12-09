---
name: project-open-items
description: "Everything waiting right now (as of 2026-12-08) — owner actions (uploads, replies, rotation) and Claude follow-ups (install vibration build). CamOS: closed test needs 12 testers × 14 days. Rewrite this file whenever an item is done or added."
metadata:
  type: project
  updated: 2026-12-09
---

**Waiting on the owner:**
- **GamepadOS 2.1.3 (76) is in Google Play review** (submitted 2026-12-08). When Play decides: update the RELEASES.md row, push HP with tags, attach the release folder files to a GitHub Release on tag gamepados-v2.1.3-code76. Send the tester notification (text in docs/release-2.1.3-draft-texts.md) only after Play approves.
- Play Console listing (owner pastes): English en-IN + en-US only (he removes the other English variants), 19 translations, what's new, screenshots (English set only; per-language screenshots not offered in his console) — files in projects/gamepados/releases/2.1.3/ (FINAL-1-STORE-LISTING, FINAL-2-DESCRIPTIONS, FINAL-3-RELEASE-NOTES). English app name chosen: "GamepadOS: Wireless PC Gamepad". Translations and the 6 screenshot-language headlines are drafts for a native check. Remove the "Become a tester" block on 31 Dec.
- **Website APK 2.1.3**: activate in the portal (Releases → Register & Activate, RELEASE_KEY) now that the website repo is pushed. **Uptodown**: upload the uptodown APK + new texts (releases/2.1.3/website-and-uptodown/); description still says "no account and no ads" (outdated); support ticket drafted about low downloads/impressions ("5 per day at the start").
- Data safety form in Play: email address collected (testers/guests), privacy link to the updated page.
- Play warning seen: advertising-ID permission missing in "one of your active artifacts" — 2.1.3 has AD_ID, so an older active file is the cause; ignore, check if it persists after 2.1.3 is live.
- Upload **CamOS 1.1.2 (112)** (test ads) to the **closed testing** track. Get to 12 opted-in testers (3 so far) and
  keep them 14 days; only then can a live-ads build go to production ([[project-camos-status]]).
- Send the drafted vibration reply to the user Aman ([[project-vibration-check-2026-12-08]]).
- Send the new **Wireless debugging IP:port** so Claude can install the vibration build on his phone (old
  192.168.1.34:3035 no longer connects).
- Confirm the Railway start command is `node start.js`.
- **Secret rotation** after the Railway incident — no record it was done ([[project-website-and-backend]]).
- Code-signing certificate decision ([[project-pc-server]]).

**Connection bugs — ROOT CAUSE FOUND 2026-12-09 on the real devices (fixes in progress):**
- **Phones can't find the PC = ARP never answered.** His PC: Realtek RTL8852BE Wi-Fi on 5 GHz, "Leisure Power Save"
  on. The I2219 (2.4 GHz radio of the same router) got "No route to host" (ARP FAILED for 192.168.1.40) while the
  Xiaomi/tab (5 GHz) worked. As soon as the PC pinged the phone, the phone learned the PC and CamOS connected. Fix: the
  server introduces itself (ARP to every LAN address every ~30 s, SendARP) → works on any router/Wi-Fi card.
- **"Play says app not found" on Update** = vivo phones open `market://` in **vivo's App Store**
  (`com.vivo.appstore`), not Google Play. Fix: open Play links with package `com.android.vending`.
- CamOS on the Xiaomi streamed 215 s fine once paired. Pressing Stop yourself logs the same "UnexpectedEof" + 2× "stopped
  streaming", so the afternoon 4–8 s cycles were most likely manual stops. Bug: first tap on Stop is swallowed while the
  preview is hidden.
- Devices: Xiaomi 2311DRK48I (his; GamepadOS **2.1.2 sideloaded**, not 2.1.3), I2219 vivo (mother; 2.1.3 + CamOS 1.1.1
  from Play), tab Phh-Treble Android 12 (2.1.3, no CamOS). All on Wi-Fi "SAINIVAS BSNL" 192.168.1.x; PC 192.168.1.40.
- Website index.html links CamOS on Play, but CamOS is closed-test only → "not found" for the public (website repo).

**Earlier read-only diagnosis (2026-12-09):**
- CamOS on his Xiaomi: the phone itself ends the stream 4–8 s after start (server log `camos.log`: "connection closed
  (UnexpectedEof)", 0 UDP loss; the 2nd "stopped streaming" each cycle is just the app's PC check). Likely a camera/encoder
  error → `fail()` in `CamStreamer.kt`; nothing logs the reason. Needs a phone logcat or a test APK that shows why it stopped.
- GamepadOS USB slow: server polls `adb devices` every 10→20→30 s when idle (`pc-server-rs/src/adbreverse.rs:106-141`) —
  clear cause, server fix.
- Father's phone not connecting after his: no "one phone only" code found. Suspect: per-IP ticket gate survives the
  disconnect (`main.rs:697, 871-894`) and a gate expiry removes a session without unplugging the pad. Gamepad server
  logs only to the console (no file), so there is no record — a `gamepad.log` would fix that.
- Wi-Fi errors: no error text yet; server drops a pad after 3 s silence while the phone restarts only after 6 s + backoff.

**Claude follow-ups:**
- Install and check the vibration check on his phone (Settings → Feel should show the silent-mode note).
- Check that OSapp Server 2.2.8/2.2.9 are registered in the portal's Releases panel.
- After every piece of work: update memory + graph ([[feedback-memory-and-graphify]]).

**Done recently (keep briefly, then drop):** website pushed 2026-12-08 (tester program, privacy, 2.1.3 APK, Uptodown
badge, navbar + speed); Applyra ASO check done for the 2.1.3 listing (app name chosen, 94c4b11).

Related: [[project-gamepados-status]], [[project-camos-status]].

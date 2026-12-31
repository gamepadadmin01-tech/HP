---
name: project-open-items
description: "Everything waiting right now (as of 2026-12-26): first the 2.2.0 release steps (code 87 is ready, his play test, website push and upload next), then owner actions and Claude follow-ups. CamOS: closed test needs 12 testers × 14 days. Rewrite this file whenever an item is done or added."
metadata:
  type: project
  updated: 2026-12-30
---

**GamepadOS 2.2.2 code 94 is ready (31 Dec 2026; tested on 3 real Samsungs), NOT uploaded:** waits for his play test with the PC and his word "works"; then Google Play 20 %, website + Uptodown after 24 h ([[project-crash-samsung-touch-window]]). 2.2.1 (88) is live on the website since 30 Dec, never upload it to Google Play. After 2.2.2 is live: Samsung banner Off, the others On, new notification.
**Sign-ups are still 1 a day (30 and 31 Dec), before 8-21;** new phones on 31 Dec about a third of a normal day at 18:25 ([[project-signup-drop-2026-12-31]]).
**Applyra test finished 31 Dec:** `docs/aso/lab/report.md`; our prepared texts are good, better names possible for es-419, hi, tr, ru, pt-BR; nothing published.

**30 Dec: AI-made gamepads are live on the server, not announced; the button "Make with AI" on Home is in test copy 88 (2.2.1).** He tests the APK (copy buttons, code 5YQW7C) and connects Claude, then we answer the player ([[project-ai-gamepads-mcp]]).

**Store texts of 2.2.0 are NOT on Google Play (public page, 20 languages checked 30 Dec):** English still has "Become a tester … until 31 December". He imports the prepared file, or Claude does it in Chrome after his yes.

**Notification:** still says Google Play comes soon; the new text is ready in `notice-2.2.0-google-play-2026-12-translations.txt`, waits for his portal sign-in.

**GamepadOS 2.2.0 release: code 87 (2026-12-25), built, checked and archived. Code 86 has a crash of mine: never upload or install it.**
- **Instagram renamed to @anekbitlabs (27 Dec, told by the website chat):** link changed in `social.ts` for the next app build; code 87 still has the old, dead link. Rebuild before release only if he says so.
- **28 Dec, release day:** he tested the real website APK of code 87 on his phone (installed over Wi-Fi, SHA 40492da1): "everything works". The website repo is pushed with the text fixes (64c729f). He does the uploads himself, step by step. Still to do: R2 (3 files from `releases/R2-UPLOAD`), portal activation of PC server 2.4.2 then app 2.2.0, Play upload + one Pack test purchase, Uptodown.
- **28 Dec:** notification "GamepadOS 2.2.0 is here!" published in the portal (GamepadOS only, 20 languages, clearable, no end date; text `marketing/notifications/notice-2.2.0-release-2026-12-translations.txt`). It says "The Google Play version will be live soon": change that line when Play approves 2.2.0. Play Console: AD_ID warning is not from code 87 (has the permission); an old active file in some track, ignore.
- **27 Dec:** everything for the release is in `releases/2026-12-25_GamepadOS-2.2.0_code87/UPLOAD-2.2.0/` (START-HERE.txt = the order: website push + PC server 2.4.2, Play, website activate, Uptodown).
  Update buttons checked in all three built files: `node projects/gamepados/tools/check-update-buttons.mjs <release folder>`, all OK; live server answers right.
- **Owner, first:** install `test-builds/code87-20261225/GamepadOS-2.2.0-code87-PLAYTEST-DO-NOT-UPLOAD.apk` (release code, test ads). Open a controller, press Home, come back,
  about 10 times (codes 85/86 crashed about 1 in 8 times here); then QR scan, buttons, sticks, triggers, rumble, Wi-Fi off/on, cable in/out, tilt + CALIBRATE, wheel
  mode + ROTATE. The crash fix is proven by a unit test, not yet on a phone (`tools/phone-leave-return.py` does it over wireless debugging in ~2 minutes).
- **Instagram is now @anekbitlabs (27 Dec).** Website links go with the same push. App link (`social.ts`) must change in the next app build; code 87 has the old one. YouTube
  channel link: check. Old name @gamepados_official: he decides about a second account to hold it. See [[project-company-and-naming]].
- **The Supabase traffic fix is live since 28 Dec 12:34 (91b3da6).** Still to check: that the next daily backup (after 03:00) succeeded, that a
  scheduled release still goes out, and compare the daily bars on Supabase > Usage (before: about 80 MB a day). Details: [[project-website-and-backend]].
- **DONE 28 Dec 12:34: website pushed on his word (PC server chat), 12 commits up to 64c729f**, both sides live and answering, 47 server test files passed before. In it: texts (20 free
  minutes, update check on the privacy page), play-time server, Turbo in shared layouts, banner translations box, the builds 2.2.0 (87) and PC server 2.4.2. Nothing is offered to players yet.
- **DONE 28 Dec, LIVE for players:** app **2.2.0 (87)** since 14:08 and PC server **2.4.2** since 14:16 (portal, by him), website and Uptodown update offer included. Both files come from
  R2, downloaded once and checksums right. Portal > Releases layout and order fixed (8f0627c, pushed 28 Dec 14:17). **Google Play: 2.2.0 is public since 28 Dec (public page checked). Left: the Uptodown page (still 2.1.3); not known here: whether the Pack test purchase on Play was done.** Rollback = Go Live on 2.1.3 / 2.3.0.
- **Then he uploads** `releases/2026-12-25_GamepadOS-2.2.0_code87/…-playstore.aab` to **Internal testing**: fresh start, signed out, open Plans: BOTH prices must show; test-buy
  the Pack. Then Production and Uptodown. Never upload codes 77-86. Notes for Play in 21 languages are in that folder.
- **Wi-Fi lag he reported 25 Dec** (bad at the start, good, bad again): main cause was our PC server's bursts of calls, repaired in 2.4.2 by the PC server chat
  ([[project-wireless-latency-research]], point 0). Open: a before/after test with him (2.4.2 test server + code 87, page open 30 s first, ~4 minutes of play). The play-test APK of
  code 87 is in his own WhatsApp chat. **Played on 28 Dec 13:33-13:43 on home Wi-Fi with the 2.4.2 test server,
  his word: "the controller is good".** 66,000 frames, none refused, no reconnect; one pause of 0.5 s between phone and router. The numbers before/after are not compared yet (app chat).
- **Store page of 2.2.0 (26 Dec):** names, short texts and full texts of 20 languages are ready ([[reference-applyra-connector]]), to go live together with the app; he imports them or
  Claude does it in Chrome after his yes. **New pictures:** done 27 Dec, upload set in `store-images/3-UPLOAD`; he got the listing data first, release notes and app bundle follow when he asks
  ([[project-store-pictures]]). The release does not have to wait for the pictures.
- He said 25 Dec: low on credits, no reviews. The last independent review of code 87 was stopped on his word; all automatic tests passed.
- **His answers needed:** quicker touchpad (~15 min for Claude, 5 min for him) + instant press highlight as a try-out for 2.2.1; the tilt copy; router on a fixed 5 GHz
  channel; whether the 45 players get the wrongly charged minutes back; opening Chrome so Claude can read Play's crash report.
- Decided 24 Dec: the Pack price outside India is set by him (website and Google Play); Claude does not touch prices.
- **After 2.2.0 is out (2.2.1):** an ad that arrives late must not open over a running game (`AdsBridge.onAdLoaded`); the plan bought earlier but still pending ends the wait for
  the plan just tapped; retry pause of the sender when the network is down; the greeting (HELLO) is not repeated when the first answer comes later than 2.9 s; QR attempts 2-3 do
  nothing while a pairing is running (`Dialogs.tsx`, `isTransitioning`), pairing can wait 18 s; wheel turns when USB debugging switches to Wi-Fi in the middle of play; the "rests flat"
  limit ([[feedback-gyro-user-mandates]]); a Buy tap released by a second one is listed in the portal as "cancelled" (`purchase.ts`, only the list).
- **CamOS chat:** Back with a pop-up open is fixed in 1.1.5 (2026-12-27).
- To try when he next plays on the phone's hotspot: phone's Wi-Fi switch off while the hotspot is on, 5 minutes. Expected: the ~0.2 s pauses every 2 minutes are
  gone ([[project-wireless-latency-research]], point 2).
- **His yes needed:** delete 8 fake rows in the live `PcInstall` table (version 2.4.1, firstSeen 2026-12-23 14:01-14:03 UTC, made by Claude's window tests; can't be undone).
- **Privacy page, small gap (seen 28 Dec, not wrong for the PC server):** it does not say that the phone app sends a random ID, its version and its store at every start (table `AppSeen`, kept scrambled).
  Ready wording: branch `saved/apple-redesign-2026-12-24`, privacy.html, "An app start". Goes with the next website push.
- Idea, not built: account deletion should also clear that person's failed-purchase notes and tester line; Google refunds do not remove a plan by themselves.
- **His answer needed:** exact count of who really plays, in the next PC server version ([[project-website-and-backend]], Player check).
- Phone-app items went to the app chat 2026-12-23 19:49 for 2.2.1. Phone side of the lag work: [[project-latency-sweep-2026-12-23]].

**App kit + tester recruiting for any app (built 2026-12-22, [[project-app-kit]]):**
- Website part is LIVE (23dcf14, pushed by Claude on his yes, 2026-12-22): Railway deploy OK, `/api/tests` answers, `TestJoin` exists with row security on.
- **CamOS 1.1.5 (115) is IN REVIEW for Google production (owner sent it 2026-12-27; 178 countries, new texts + phone pictures; managed publishing off = live by itself once approved).** Still to do:
  phone test with `projects/camos/test-builds/1.1.5/` (never tried on a phone, USB with the current PC server neither); one test purchase in the copy installed from Google Play; when public: `PLAY_PUBLIC = true` in
  website `frontend/js/camos.js`, link the store in AdMob. **Website APK 1.1.5: LIVE since 28 Dec (he pressed Go Live; public download checked, checksum right). Not known if he did the phone test first; way back = Go Live on 1.1.4.** **Owner 2026-12-27: free CamOS ends for everybody the moment 1.1.5 is public, except the Added testers (they keep it until 31 Dec).** How: set the Railway variable `CAMOS_FREE_UNTIL=off` that day; no code, testers are a separate rule (`testerPremium`, 377 Added). Play test copy 1.1.5 installed on his Xiaomi 2026-12-27, opens without a crash; the rest of the test is his.
- **CamOS on Uptodown: SENT FOR REVIEW 28 Dec 2026** (by Claude, on his request; status "Pending revision", a few days). App id 1001059226, file = the website APK 1.1.5 (115), taken from R2, SHA-256 matches. Category Multimedia Tools, 7+, developer "Anekbit labs" (same as GamepadOS there), pictures = `marketing/store-graphics-2026-12/orange-thread/play/`. Uptodown accepts a file by link ("Use url"), so R2 links avoid the 10 MB browser limit. A "minimum quality" refusal there cannot be reviewed again.
- CamOS Google sign-in is in the Play build too since 2026-12-22 (3 Google Cloud clients made for its Play keys, [[project-camos-status]]).
- DONE 2026-12-22 on his word: GamepadOS 2.2.0 **code 81** has no tester program (files in context/archive/dead-code-2026-12-22-tester-program),
  and CamOS no longer counts as a GamepadOS player (reaches CamOS only with its next bundle). The kit itself is NOT added to GamepadOS.
- **Shared languages + missing-word check: built 2026-12-27** ([[project-app-languages]]). Waiting for his word: CamOS's 430 texts in 19 languages
  (about 150,000 tokens, for the CamOS version after 1.1.5). Not decided: Google Translate key for portal banners; one command for Play texts.
- **CamOS takes no new testers (owner, 2026-12-22).** The closed test is passed.
  The website testers page and `/api/testers/*` still accept requests: his call to close them.
- After his QR scan test: Google scanner on by default in 2.2.1 ([[project-google-scanner-2026-12-23]]). Claude: run the fewer-ACK link test, then [[project-gyro-and-latency-plan]].

**CamOS launch day checklist (15 Dec 2026 6 PM IST; website pages + backend are pushed, see [[project-website-and-backend]]):**
- Publish CamOS to production in Play: see the 1.1.5 steps above.
- **Website APK built + pushed 2026-12-14** (`CamOS-1.1.4.apk`, 114, live AdMob ids, minSdk 24, upload-key signed, website b2b2234; archive `projects/camos/releases/2026-12-14_CamOS-1.1.4_code114-website/`). DONE 2026-12-15: the Unity-ads 1.1.4 (sha1 84217409…) is live on Railway AND R2 (downloads redirect to R2), launched 6 PM. (Old note: owner to upload the same file to the R2 bucket root (optional; without it the file is served from Railway) and portal Releases → CamOS → Register & Activate (or leave it: with no live row the newest file is served). It is the R8-shrunk build, **never tried on a phone** — try the test APK first. Never tap its ads.
- Owner: answer the co-owner permissions question; decide if CamOS Premium should also be sold on the website (Razorpay plan rows) — now Play only.
- Claude: Railway deploy of 3f9f4fd was SUCCESS; for b2b2234 confirm SUCCESS. `/api/download/camos` answers 404 until launch time unless `?early=<CAMOS_EARLY_KEY>` (Claude did not use the key).

**Waiting on the owner:**
- **Backend / database (2026-12-12):** read the dry-run log line `[retention] dry-run` in Railway tomorrow, then say "switch retention on"
  (Setting `retentionApply` = `on`) — Claude sets it. Say "check memory" in the evening (compare with ~295 MB). Next DB steps are in
  projects/gamepados/docs/DATABASE_PLAN_2026-12.md. **Backups are live (first one OK 2026-12-12)** in private R2 bucket `gamepados-backups` (owner made bucket + API
  token + 4 Railway variables (docs/DATABASE_BACKUP_AND_RESTORE.md), then Claude runs + proves a real backup. Website repo is pushed (backups + hashed tokens live);
  commits (30db0e3 hashed tokens, 193d08f backups) — push only when he says. Secret rotation parked by him. Check the 6 test-like users before deleting any.
  Set a Railway usage alert (~$4). Press Remind for the remaining 27 testers. Every release file goes to `backend/downloads/` AND the R2 bucket.
- **Testers not claiming (2026-12-09 evening):** 29 requests, 11 guests never signed in anywhere, 0 CamOS sign-ins, 2 claimed. Owner: notification first, rethink joining in the next app version, keep the Activate tap. Live (website d7fcb3f): portal "Remind who hasn't claimed" mail + automatic "Unlocked" mail on the first CamOS sign-in. Done 2026-12-09: reminder mailed to 27 (0 failed); notification "your 3 days haven't started yet" posted (Install CamOS / Sign in / Activate), the morning's tester notification deleted. The old pinned "Already have a GamepadOS account? Join testers" notification was deleted (owner OK); live now: the claim notification (PINNED 2026-12-09, top, also what older app versions show) + payments-fixed.
- **Tester claims (2026-12-09):** 21 Added, only 2 activated (8 never signed in with their tester email). Posted 2026-12-09: tester notification (Accept invite / Install CamOS / Activate) + payments-fixed notification (See plans); banner "Tester access approved" saved **Off** (shows from 2.1.4). **CamOS sign-in lock built:** website 3aa1dd6 (pushed + verified live 2026-12-09) + CamOS 1.1.3 rebuilt (HP a5e8a5c, tag camos-v1.1.3-code113-build2; the old 1.1.3 AAB is in camos/test-builds as SUPERSEDED). CamOS 1.1.3 approved by Google 2026-12-09; owner switched the lock **On** the same day (28 added, 2 activated, 0 signed in to CamOS yet at that moment — first CamOS sign-ins should appear as 'signed in to CamOS' in the portal). Auto-approve on CamOS sign-in live (website 0aa8ee8, verified 2026-12-09; switch On). Note: the browser kept an old copy of the portal page after the deploy — fixed: portal pages now sent with Cache-Control: no-cache (website f6b0aa6, live + verified 2026-12-09). Still open: a self-join Google Group as CamOS's Play tester list (owner sets it up in Google Groups + Play Console; then point the testers page/notification at the group).
- Home banners: none exist now (all four, incl. Pack / CamOS / Rate, were deleted by hand in the portal 2026-12-22). **2026-12-23:** the portal takes a
  translations file for banners (website commit, NOT pushed until his yes); files `marketing/notifications/banner-{pack,camos,rate}-2026-12-translations.txt`
  (19 languages, fit checked in the app at 360 px). After the push he makes the banners with them. Banners show in GamepadOS 2.1.4+.
- **Automatic translation is off**: `GOOGLE_TRANSLATE_API_KEY` is not set on Railway, so banners and notifications are English only (portal says so). Owner decision: get a Google Cloud Translation key and add it on Railway.
- Live version file (checked 2026-12-23): website APK 2.1.3 (76), PC server 2.3.0. PC server 2.4.2 (on the server since 28 Dec, not 2.4.0/2.4.1) must be set live in the portal, at the latest with the 2.2.0 release (the "What's new" text says "OSapp Server 2.4").
- GamepadOS 2.1.3 (76) is live. Left: attach its release folder files to a GitHub Release on tag gamepados-v2.1.3-code76 (the folders have no other backup).
- Play Console listing (owner pastes): English en-IN + en-US only (he removes the other English variants), 19 translations, what's new, screenshots (English set only; per-language screenshots not offered in his console) — files in projects/gamepados/releases/2.1.3/ (FINAL-1-STORE-LISTING, FINAL-2-DESCRIPTIONS, FINAL-3-RELEASE-NOTES). English app name chosen: "GamepadOS: Wireless PC Gamepad". Translations and the 6 screenshot-language headlines are drafts for a native check. Remove the "Become a tester" block on 31 Dec.
- **Uptodown** (website APK 2.1.3 is live, checked 2026-12-23): upload the uptodown APK + new texts (releases/2.1.3/website-and-uptodown/); description still says "no account and no ads" (outdated); support ticket drafted about low downloads/impressions ("5 per day at the start").
- Data safety form in Play: email address collected (testers/guests), privacy link to the updated page.
- Play warning seen: advertising-ID permission missing in "one of your active artifacts" — 2.1.3 has AD_ID, so an older active file is the cause; ignore, check if it persists after 2.1.3 is live.
- **CamOS 1.1.4 test APK (2026-12-13)** is ready in `projects/camos/test-builds/` for the owner to install and try on his phones (R8 shrink + Android 15 edge-to-edge); then build the Play AAB + archive. See [[project-camos-status]].
- Send the drafted vibration reply to the user Aman ([[project-vibration-check-2026-12-08]]).
- Feel-test the **simple-motor taps** test copy: on his mother's vivo (plug in again: it does not have the final copy
  yet), and press face buttons / D-pad / Menu on his POCO so Claude can confirm its taps are unchanged in the log
  ([[project-vibration-check-2026-12-08]]). His POCO: use a cable (wireless `adb pair` fails on Windows).
- **Stuck gyro: both known causes are fixed in 2.2.0 code 86 ([[reference-wheel-mode]]); the live 2.1.3 still has them.** Crash / stuck-gyro report (2026-12-11), not reproduced yet. His POCO: Android exit records show NO crash or ANR since
  the 2.1.3 test copy (2026-12-10 22:13); every exit was a swipe-away, plus one background memory kill at 07:24 on 12-11 (a cold
  start afterwards looks like a crash from the lock screen). Gyro sensor re-registered fine after the lock screen (19:42) and
  delivered 200 Hz to the end; during his 2-min button test the phone lay flat, so the 1 s idle gate locked the gyro by design.
  Next: he reproduces while plugged in (recorder script: scratchpad watch-phone.sh: lean logcat + sensor check every 2 s),
  notes the time and whether "Idle" shows; and says what "lockout" means. Check with `dumpsys activity exit-info com.gamepad.client`.
- Wi-Fi stutter (2026-12-11 A/B): 0 pauses >100 ms while pressing (125 pkt/s); 2 pauses (109/111 ms) when idle (31 pkt/s), PC
  keep-awake did not help → phone radio dozing. Proposed: ~3x faster idle keep-alive from the phone (test build, not made yet)
  ([[project-wireless-latency-research]]).
- **Next GamepadOS version (owner, 2026-12-12) is pitched as: even faster, lower latency, adaptable haptics (motor-kind
  taps), optimized game rumble.** Use these words in its release notes and listing (plus "gyro steering" early, for ASO).
  **GamepadOS 2.2.0 features (owner picked 2026-12-12; answers: gyro aim only while thumb on right half, OSapp Server
  update OK, turbo one fixed speed, ship in 2.2.0).** Plan + design: projects/gamepados/docs/plans/2.2.0-sticks-turbo-gyro-aim.md.
  2.1.4 stays buildable from tag `gamepados-2.1.4-base` (e90826c). Built 2026-12-12 (code, not yet phone-tested):
  Phase 1 fine 12-bit sticks (buttons bit 15 + timestamp low 16 bits; old servers ignore it; server wire.rs/session.rs,
  C++ engine keeps the bits, Kotlin axis12) + own dead zone 8%->3% + Anti-dead zone slider (Settings > More > Aim);
  Phase 2 Turbo switch in the layout editor (button/combo/trigger, 42 ms down/up ~12/s, native engine; page path buttons only);
  Phase 3 Gyro aim (REMOVED 2026-12-23, code 83, owner) -> right stick (Settings > More > Aim: switch + speed; rate from rotation-vector deltas in MainActivity,
  native engine only). Phase 4 gyro -> mouse (ACK caps byte + aim frames + SendInput) NOT started. Next: test APK on his
  POCO + server test exe, check aim signs (left/up), then Phase 4, then version bump 2.2.0 / OSapp Server 2.4.0.
  **Gyro "locked to the right" (owner, 2026-12-12) — fixed in test APK `2.2.0-gyro-lock-fix-TEST` (not yet on his phone):**
  root cause = onPause stops the sensor but the C++ keep-alive kept re-sending the LAST payload, so the PC held the
  tilt (shade, pop-ups, lock screen). Fixes: NativeInputEngine.onHostPaused (release touches, centre touchpads, send
  neutral) + gyro/aim count only while the newest sample is < 250 ms old + watchdog rebuild; page path drops tilt on
  stale samples and when hidden; wheel mode tracks continuous travel from the first sample (an old zero / reset turn
  counter used to add a whole turn = full lock); gyro setting changes re-send at once; C++ keeps timestamps strictly
  increasing with fine bits. Also: touchpad keeps 8% dead zone (3% let resting-finger noise creep); stale tests fixed
  (GuestQuotaTest still expected 30 free min since 2026-11-09; parity golden + touchpad-fuzz + settings-panel).
  All 42 phone unit tests, 186 server tests and all 39 page tests pass (browser ones need the controller-ui preview on 5187).
- Applyra brief ready for him: projects/gamepados/docs/aso/applyra-brief-2026-12-12.md ([[reference-applyra-connector]]).
- Confirm the Railway start command is `node start.js`.
- **Secret rotation** after the Railway incident — no record it was done ([[project-website-and-backend]]).
- Code-signing certificate: his decision, first which NAME players should see (his own = can buy now, "Anekbit Labs" = needs a registered business): [[reference-code-signing-options]].

**Connection fixes 2026-12-09 (tested on his 3 devices; server installed on his PC, apps not yet released):**
- **Root cause of "PC not answering" / "father's phone never found it" / "GamepadOS connects after 2–3 tries":**
  the PC's Wi-Fi card (Realtek RTL8852BE, Leisure Power Save) sleeps through the phones' ARP broadcasts, so a phone
  that doesn't already know the PC's hardware address gets "No route to host". Proven: Wi-Fi off/on on the vivo →
  3/3 fail; one ResolveIpNetEntry2 from the PC → 3/3 OK (twice). Not a 2.4/5 GHz issue (failed on 5 GHz too).
- **OSapp Server 2.3.0** (built, installed at D:\Gamepad Server, 2.2.9 kept as GamepadServer-2.2.9-backup.exe; LIVE
  for everyone, checked 2026-12-23): `announce.rs` introduces the PC to every LAN address it doesn't know (every ~10 s idle,
  ~60 s while a phone is connected; never flushes a working entry). Measured: phone reaches the PC 7–11 s after
  rejoining Wi-Fi (was: never). `adb track-devices` = instant USB detection (was up to 30 s). `server.log` in
  %LOCALAPPDATA%\GamepadServer when started without a console (GamepadOS sessions, adb, Wi-Fi lines).
- Tested OK with 2.3.0: CamOS Wi-Fi on Xiaomi + vivo; hand-off both ways (kill one phone mid-stream → other connects);
  GamepadOS Wi-Fi (Xiaomi), USB debugging (tab, "+usb:1"), USB tethering (tab, 192.168.96.x). Not yet: CamOS over USB (last cable use 28 Nov, older server; still open 2026-12-23).
- **App fixes in source, not yet built/released:** Play links open Google Play by package (vivo opened its own App
  Store → "app unpublished" = the "update says no app" report) in GamepadOS + CamOS; CamOS quiet re-check every 10 s
  while "PC not answering" + on return to front; CamOS USB-debugging probe accepts the PC's busy answer ("CAMA") — it
  said "No PC on the cable" while another phone streamed.
- The "first tap on Stop does nothing" is the dimmed screen waking — by design. The afternoon 4–8 s CamOS cycles
  matched manual stops (same log lines).
- Devices: Xiaomi 2311DRK48I (his; GamepadOS 2.1.2 sideloaded, not 2.1.3), vivo I2219 (mother; dropped off adb after an
  adb restart — needs a replug/"Allow"; was left streaming CamOS), tab Phh-Treble A12. Wi-Fi "SAINIVAS BSNL", PC .40.
- Website index.html links CamOS on Play, but CamOS is closed-test only → "not found" for the public (website repo).

**Claude follow-ups:**
- After every piece of work: update memory + graph ([[feedback-memory-and-graphify]]).

**Done recently (keep briefly, then drop):** website pushed 2026-12-08 (tester program, privacy, 2.1.3 APK, Uptodown
badge, navbar + speed); Applyra ASO check done for the 2.1.3 listing (app name chosen, 94c4b11).

Related: [[project-gamepados-status]], [[project-camos-status]].
- **Pack in GamepadOS 2.2.0 (2026-12-14) — built, waiting for HIM:** (1) Play Console: create one-time product `gpos_pack` (₹29 / $0.99, Active), confirm `gpos_lifetime` Active, add his Gmail as license tester; (2) push the website repo (commit 55c9b44) so Railway serves the Pack (non-Play card + Razorpay); (3) upload `test-builds/2.2.0-pack/…PACK-TEST.aab` to INTERNAL testing, install website APK for Razorpay; (4) run the test matrix in the plan. Not in this build: the F1 steady-heartbeat experiment (retest APK still on his POCO). Plan: [[project-gpos-pack-plan-2026-12-14]].
- **Ad time "disappears" when opening the controller (customer report 2026-12-15) — fixed in HP 9eb7495, in 2.2.0:**
  `beginPlay` trusted the phone's days-old saved balance (0) and locked out without asking the server (server held his
  60 min). Now it always re-reads the balance and only a fresh answer can lock out. Test APK
  `test-builds/2.2.0-pack/GamepadOS-2.2.0-code77-website-ADFIX-TEST.apk` (includes Pack). Play AAB built 2026-12-20 (release folder releases/2026-12-20_GamepadOS-2.2.0_code77, not uploaded yet).
  Owner to test (run out → grant time from admin portal with app closed → reopen straight to controller) and send the
  customer the reply (workaround: Account tab → refresh).
  **Ads round 2 (HP a5c04ba, owner's rule 2026-12-15: never refuse an ad = revenue):** tap opens the ad at once (no
  UMP consent round trip once consent is known; next ad pre-loaded when the button goes idle); balance read WHILE the
  ad plays; "+30 min added" only when the bank really grew; server unreachable → 30 min granted on the phone
  (`gp_offline_ad`, dropped once the server banks it or after 3 h). Same test APK (20:35). Play AAB not rebuilt —
  AdMob path untested on a phone.
  **Round 3 (HP, 22:41 test APK):** Play screen now re-reads the plan on app open / return to front (max 1×/min) — a
  days-old cached bank (>1 h) hid the ad button at 30 min left. Blank screen from lock screen/recents: removed
  `setLayerType(HARDWARE)` on the WebView; onResume repaints and reloads if `#root` is empty. Owner to retest both.
  **Redesign (2026-12-15/16, test APK 07:35):** Settings = folding cards (`components/Fold.tsx`: Motion, Feel, Aim,
  Language + device reading; one open at a time; "More settings" gone). Plans/Account page: Lifetime + Pack side by side,
  Backup and Account (sign out / delete) folded; the rumble test was REMOVED from the plans page (owner). Old
  (The old smoke tests' light-mode steps were removed 2026-12-23 with the last dark/light leftovers.)
  **2026-12-16:** notifications show their first line + arrow to drop down the rest and buttons; language list shows 4
  at a time and scrolls. Update buttons checked: website + Uptodown builds both get our APK (2.1.3 / code 76 live,
  checksum matches, same signing key) — after an update an Uptodown install becomes the website build.
  **Instant ad time (2026-12-16):** the 30 min appear the moment the ad ends (phone holds them via gp_offline_ad);
  server banks them in the background and the phone copy is dropped on the next fresh read; taken back only if the server
  says the player was at the cap. Controller start always counts phone-held time.
  **Motion + launch lag (2026-12-19):** website-style bounce on pop-ups/menus/cards/toasts/drop-downs; top-bar blur removed
  (was on every page); ad SDK starts 4 s after launch settles. First-open freeze halved 2026-12-23 (code 84): it was
  the browser finding fonts for the pad's symbols (🎮 ≡ ▲▶▼◀); `padSymbols.ts` prepares them at the pad's size while Home is idle
  (longest block 118-148 -> 75 ms on the laptop, CPU 4x slower; **not measured on the phone**).
  **Connect handshake (2026-12-20):** packet layouts match PC byte for byte. Phone now re-sends HELLO (0.5 s, then every
  0.4 s, ~3 s max) and sends CONFIRM 3x. PC half asked of the PC server session: same SERVER_HELLO for a repeated HELLO,
  ignore CONFIRM once established (done by PC session, f545107, ships in OSapp Server 2.4.0). Old PCs (2.3.0-): phone engine
  watchdog falls back to cleartext if sealed input gets no ACK for 1.5 s, so a key mismatch never kills the buttons.
  **Ad wait (2026-12-20):** one ad request per 20 s per phone (clock starts at the request, runs during the ad);
  failures in a row -> 40 s, 60 s max; a watched ad resets to 20 s from its request. Saved as gp_ad_cooldown. Button greys
  out with "Try again in N s" (20 languages). Server side (count players, not taps) done by the website session.
  **Home + Account layout (2026-12-20):** Account (signed in) now: orange section names, plan on an orange-tinted line, one row per plan (name+benefit | price+button), smaller ad card; banner 18 px above/below on Home. SMOOTH-120-TEST APK has all of it. Home ends play-time -> banner -> Rate/Feedback (last). Signed-in Account plan
  cards are compact everywhere, signed in and out; "Your plan" is one line (name · time left · refresh), motion ~20% slower, drop-downs 0.46 s (2026-12-20, test APK ONE-LINE-PLAN-TEST; the archived code-77 AAB predates these) (redesign.css end: name, one line, slim button).
- **CamOS Razorpay (2026-12-15):** push website repo (server must serve CAMOS_LIFETIME orders — seeds rows at boot); install `projects/camos/test-builds/1.1.4-razorpay/…website-RAZORPAY-TESTADS.apk` and buy once (₹19) to test; the live-ads website APK is `…LIVE.apk` in the same folder; upload it to the portal's CamOS release. Play build unchanged (no Razorpay). Details: [[project-camos-status]].
- **PRICES, live on the server (checked 2026-12-23):** GamepadOS App only ₹29 / $0.59, the Pack ₹39 / $0.99; both have working buy buttons for the website and the Play build (`gpos_lifetime`, `gpos_pack`; the list needs `?pack=1`, which 2.2.0 sends). CamOS App only ₹19. **Open question to him:** on 2026-12-15 the Play price of the Pack outside India was set from ₹49 (US $0.49), lower than App only $0.59 and than the website's $0.99.
- **Play Console `gpos_pack` created + ACTIVE (2026-12-15, Claude via Chrome at his request):** GamepadOS app -> one-time products; name "The Pack", tax "Digital app sales", purchase option `buy`, 174 countries; India INR 39.00 set by hand; all other countries auto-converted from ₹49 via Bulk edit pricing (owner: "India 39, other countries 49"; US = $0.49). Still to do: `camos_pack` in the CamOS app the same way; license tester; upload 2.2.0 AAB to Internal testing.
- **Anekbit Labs site + portal clean-up live (2026-12-15 ~22:40 IST).** Owner to check: the new home and /gamepados on the live site; Releases → "↻ Check stores now" (a 403 means granting the Play service account "View app information"). Details: [[project-anekbit-site-and-portal-redesign]].
- **CamOS buying, 2026-12-27:** in the copy installed from the PC, prices load but Google's sheet says "This version of the application is not configured for billing through Google Play" (likely cause, unproven: our upload signature, not Play's). To prove buying: License testing list, or buy in the copy from Google Play. gpos_pack has no recorded test purchase either.
- **CamOS next version:** bring GamepadOS's billing fixes into `CamBilling.kt`: ConnectQueue (561d354; prices + restore + buy at once can lose an answer) and diag() (0d5ebb9).
- **CamOS Play products `camos_lifetime` (₹19 / $0.49) + `camos_pack` (₹39 / $0.99) created + ACTIVE 2026-12-27** (Claude, his yes; 174 countries, purchase option `buy`). Google rounds bulk prices (₹19 became ₹20): set India in its own row. Service account has account-wide order permissions, so it covers CamOS.

- **Domain (2026-12-19):** owner buys tomorrow (2026-12-20); try anekbit.com first, else anekbitlabs.com; Cloudflare/Porkbun; .com. Plan: point it at the current site + support email first; full move later (Google sign-in, Razorpay, app links, Play listings).

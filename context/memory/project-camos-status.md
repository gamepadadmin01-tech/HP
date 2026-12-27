---
name: project-camos-status
description: "CamOS (phone-as-webcam + security camera, GamepadOS theme) on 2026-12-08: in Google Play closed testing (3 of 12 testers, 14-day rule); 1.1.3 (113) built 2026-12-09 with test ads = safety net + Webcam/Security camera split + Play-link and reconnect fixes; Windows 11 only; shared UI/server/key with GamepadOS"
metadata:
  type: project
  updated: 2026-12-27
---

**What:** the phone is a webcam for the PC ("CamOS Camera" virtual camera) or a phone-only security camera, in the
GamepadOS theme. Decided 2026-11-21. One shared Windows server ([[project-pc-server]]), one account ("OS account"),
plans in [[project-payments-and-plans]].

**Folder (since 2026-12-06):** `projects/camos/` — `apps/android`, `releases/` + `test-builds/` (git-ignored),
`marketing/`, `docs/`, `RELEASES.md`, `README.md`. Shared parts stay in gamepados: UI source
`apps/controller-ui/src/camos` (`npm run build:camos` → copy `dist-camos/camos.html` to
`projects/camos/apps/android/app/src/main/assets/dist/index.html`), `pc-server-rs`, tools, website, signing key.
`tools/archive-release.py` is GamepadOS-only — CamOS releases are archived by hand (folder + RELEASE.md + SHA256SUMS +
tag `camos-v<v>-code<c>` + row in `projects/camos/RELEASES.md`). Build: `gradle bundleRelease [-PtestAds=true]` in
`projects/camos/apps/android`.

**Google Play state:** closed test passed; see "Production access" below. Closed-test builds use Google's **test ads** (`-PtestAds=true`), production builds live ads.

**Versions:** 1.0.0–1.0.4 never uploaded. 1.1.0 (110) live ads, 1.1.1 (111) test ads (on his family's phones from
Play). 1.1.2 (112) superseded before upload. **1.1.3 (113)**, built 2026-12-09 with test ads for the closed track
(220b05b, tag camos-v1.1.3-code113): CrashGuard safety net + the mode split below + Play links open Google Play by
package (vivo's own store said "unpublished") + quiet PC re-check every 10 s while "PC not answering" + USB-debugging
probe accepts the PC's busy answer. Pairs with OSapp Server 2.3.0 ([[project-pc-server]]). Play-installed copies are
Play-signed, so local test APKs can't be installed over them without an uninstall (loses pairing).

**The two modes (owner, 2026-12-08: "no greater diff between webcam for PC and security cam"; decisions he picked):**
- **Webcam for PC** = how you look on a call: Effects page (looks, smoothing, low-light, blur, auto-framing), picture
  shape, mirror, Light my face, call tuning, the live "Adjust picture" panel.
- **Security camera** hides all of those, and they are also forced off in what goes to the camera (so blur left on from
  a call never reaches the clips). Its home has: start, Save clips to, Recording (motion = Premium, sensitivity, phone
  full), and **"Night view"** (= low-light boost, Premium, off by default).
- **One dimming rule:** "Dim the screen after 30 s" (Settings → Phone) works for both modes, **on by default**
  (one-time switch-on for existing installs, key `camos.dimBothModes`). The heat "Dim the screen" stays (only when hot).
- **One place per setting:** the heat rule lives only in Settings → Phone (removed from the live panel).

**Other decisions:** raw camera by default ([[feedback-camos-raw-camera-default]]); 60 fps + heat manager
([[project-camos-60fps-and-heat]]); security camera storage Phone (default) / PC / Automatic, motion clips with
5 s pre-roll; not yet tested on a real weak phone; remote viewing over the internet parked ([[project-ideas-parked]]).
**Windows 11 only** (MFCreateVirtualCamera); Windows 10 deferred (DirectShow filter + smart installer).

Related: [[project-company-and-naming]], [[project-open-items]].

**1.1.3 (113) approved for closed testing 2026-12-09** (rebuilt build, HP a5e8a5c / tag camos-v1.1.3-code113-build2; reports the CamOS sign-in for the tester lock + auto-approve).

**Numbers 2026-12-13 (live DB):** CamOS tester requests 131 (128 Added, 3 new today; first on 2026-12-08), 126 with a Play email; only 7 have signed in to CamOS (3 on 12-10, 2 on 12-11, 2 on 12-12), 8 activated, 103 reminded. No CamOS plan/entitlement rows (Premium for testers is the free-until-31-Dec rule). Latest build is still 1.1.3 (113) in closed testing. Play opt-in count and the 14-day clock are only visible in Play Console (earliest possible production date if 12 opted in on 12-08: 12-22). Server traffic: /api/camos/ready 150–360 requests/hour.

**Website launch kit pushed 2026-12-14 (website 3f9f4fd):** `/camos` landing page, 3 CamOS guides (setup, troubleshooting, how the delay is kept low), CamOS tickets (tag `camos`), CamOS release type in the portal, per-app "Your apps" card on the account page — details in [[project-website-and-backend]]. The page's download buttons open at `LAUNCH_AT` (15 Dec 6 PM IST) by the clock alone, NOT when Play really publishes: if CamOS is still closed-test then (earliest production date 12-22 if 12 testers opted in on 12-08), the Play button would show "not found" — move `LAUNCH_AT` (`backend/camosReady.js`) + `LAUNCH_FALLBACK` (`frontend/js/camos-banner.js`) or the owner holds the launch. The website APK is not built yet.

**1.1.4 (114) test APK built 2026-12-13, NOT uploaded, not yet tried on a phone:** answers Play's "For your next release" notices on 1.1.3 (DEX/obfuscation 0%, Fix by Feb 2027; edge-to-edge + deprecated edge-to-edge APIs). R8 shrink + resource shrink now ON for release (`app/proguard-rules.pro`: JS bridge methods, Billing, Room ctor; MediaPipe/ML Kit use their own rules); all 32 `CamOSBridge` method names verified kept in mapping.txt. `res/values-v35/themes.xml` drops statusBarColor/navigationBarColor and uses cutout mode `always` on Android 15+ (older Android unchanged). File: `projects/camos/test-builds/CamOS-1.1.4-test-DO-NOT-UPLOAD.apk` (18.8 MB, test ads, upload-key signed) + `mapping-1.1.4/mapping.txt`. Must be tried on the phones (webcam, security camera, clips, heat manager, purchase, ad, QR scan, Android 15 look) before a Play AAB; the Play AAB needs its mapping file uploaded. Same GamepadOS check pending: does its Play Console show the edge-to-edge notices?

**CamOS sells through Razorpay in the website build (2026-12-15, owner: Play can't activate products until the closed test ends):**
CamOS now has two flavors like GamepadOS: `playstore` (Play Billing only, NO Razorpay code — checked in the AAB) and `direct`
(website APK; Razorpay UPI/cards, India only). Both show the same two cards: CamOS Premium ₹19 and The Pack ₹39. Direct build:
page asks `/api/billing/razorpay/order` (planCode CAMOS_LIFETIME or PACK_LIFETIME, server sets the amount) -> `RazorpayActivity`
(src/direct) -> `window.camosOnRazorpay` -> `/razorpay/verify`. Server (website repo, owner pushes): CAMOS_LIFETIME is on sale +
seeded (INR 1900 / USD 50, camos_lifetime) but NEVER listed in the catalogue GamepadOS reads; eligibility judges it against the CamOS
view only (GamepadOS Lifetime neither includes nor blocks it). Build: `gradle assembleDirectRelease` (website APK, add `-PtestAds=true`
for own phones) / `bundlePlaystoreRelease` (Play). Version still 1.1.4 (114). Razorpay rules live in `proguard-razorpay.pro`
(direct only). Test: `controller-ui/camos-razorpay-dom.test.mjs`. Backups: context/recovery/*before-razorpay-2026-12-15.

**Google sign-in in BOTH builds (owner yes, 2026-12-22):** `DirectGoogle.kt` moved to `src/main`; the old Play stub is in `context/recovery/`. CamOS has its OWN Play signing keys (not GamepadOS's ED:D8). Play shows three SHA-1s and each has an Android OAuth client in `gamepados-512310`: current E2:2F:33:14:BE:E9:84:3E:4D:DB:FC:6A:9C:41:94:BE:B7:E2:7C:BA, quantum-ready 9E:7C:0F:4C:64:B5:1E:D5:7B:2F:8E:D8:97:FF:57:94:C9:E1:C0:C2, previous (6 Dec) 4A:91:C9:FE:EB:5B:3E:92:92:A5:09:8B:CA:DE:97:B0:AA:31:8A:A0. Not yet tried on a phone.

**Production access GRANTED (seen in Play Console 2026-12-27).** An empty draft release sits in Production, 0 countries chosen. **1.1.5 (115)** built 2026-12-27 with LIVE ads, archived in
`projects/camos/releases/2026-12-27_CamOS-1.1.5_code115/` (tag camos-v1.1.5-code115), not uploaded, not phone-tested; test copies in `test-builds/1.1.5/`. New: kit, Google sign-in in both builds, "CamOS Lifetime",
Back closes a pop-up first (`camos-back-dom.test.mjs`). Store text for it + Applyra numbers: `marketing/store-graphics-2026-12/listing-1.1.5.md` (new name "CamOS: Phone Webcam, PC Camera"; "pc camera" US is the best
search, "cctv camera" IN is big but mostly people with a real CCTV). Pictures: he makes them in ChatGPT Astra from `astra-prompt.txt` there (facts only, ideas are Astra's); app screens to attach are in the release folder `store-images/`.

**Earlier (website build, 2026-12-15):** `src/direct/DirectGoogle.kt` (Credential Manager, same libs as GamepadOS) behind `CamOSBridge.googleNative()/googleSignInNative()`; Play build has a stub (no Google). Shared `store/account.ts` now uses CamOSBridge when AndroidBridge is absent; CamOS has no browser fallback, so a phone that can't says "isn't available on this phone". Test: `controller-ui/camos-google-dom.test.mjs`. Needs an Android OAuth client for `com.gamepad.camos` + upload-key SHA-1 70:88:DC:…:61:EC in Cloud project `gamepados-512310` — CREATED 2026-12-15 as "CamOS Android (website APK)" under the gamepadadmin01 Google account (authuser=2; the personal account has no access). Play clients: see above. APKs: `projects/camos/test-builds/1.1.4-google/` (GOOGLE-TESTADS for his phone, GOOGLE-LIVE-ADS for the website).

**Launch 15 Dec 6 PM IST (website commit 9c5a08e):** banner switches by itself (countdown → "Out now"). While CamOS is in Play closed testing the public Play page is 404, so `PLAY_PUBLIC = false` (now in `website/frontend/js/camos.js`) sends every launch button to `/api/download/camos` (website APK) and hides Play buttons. Flip it to true when CamOS goes public on Play (~26 Dec).

---
name: project-loopi
description: "Loopi (app.loopi 1.7.2, code 15, live since 28 Dec 22:51): his Android app that counts Reels/Shorts with a bunny and starts a break; made with ChatGPT/Codex; live on the website and in the portal since 28 Dec 2026 (Website 2.1.0 + Portal 2.1.0)"
metadata:
  type: project
  updated: 2026-12-28
---

Third app of Anekbit Labs. A bunny beside the front camera counts Instagram Reels and YouTube Shorts per app; after the daily limit
(+1 to 10 surprise videos) a break starts until the reset time he chose. Android 9+, free, no ads, no account, no internet permission
(so it can never report installs or use). Uses Android Accessibility: sideloaded on Android 13+ people must "Allow restricted settings".

- Source: `projects/loopi` (Java, no Gradle needed: `build.ps1`, `sign-release.ps1`; rules in its README and RELEASE-SIGNING.md). He builds it
  with ChatGPT/Codex, not with Claude. Release file `Loopi-1.7.1.apk` = same signing key as the GamepadOS and CamOS website APKs,
  sha256 1d5a1f12…; the POCO test phone has another (development) signature.
- **1.7.2 (15), live 28 Dec 22:51 with Website 2.2.1 + Portal 2.1.1 (dc69817):** repairs permission reading, optional battery question (new permission
  REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, still no internet). Tested in simulations only, NOT on a real phone: he should try it on the POCO
  (`releases/Loopi-1.7.2-device.apk`, by ChatGPT over ADB). Not registered in the portal, so the server gives the newest bundled file; once he presses
  Register, new versions need Go Live. Way back: 1.7.1 is still in downloads.
- **1.8.0 (16), live 30 Dec 15:10 with Website 2.3.2 + Portal 2.2.2 (c8a69fd):** Music tab, six dance styles, Center stage; no Android permissions requested
  any more. Downloads come from R2 now. Made live by a one-time step in `backend/loopi180Deploy.js` (can be removed later). Not tried on a real phone.
- **Two AIs in one folder:** on 28 Dec he asked Codex at 18:32 and it changed 23 website files, then stopped at 18:40 half done; Claude finished
  it. Before working in the website folder run `git status` and look at file times; ask him to stop the other one.
- Website: `/loopi` (trailer, own pictures), privacy#loopi, support#loopi, contact form without PC/account/plan questions, home banner
  `img/store/loopi-wide.webp`, share picture `og-loopi.jpg` (both made from its own artwork).
- Server/portal: asset and app id `loopi`; the file in `backend/downloads` is served even without a release row (LOOPI_RELEASE in
  `releaseAssets.js`); a newer version goes live only with Go Live. No testers, banners or kill switch for it ("offline" app).
- New version: put `Loopi-<v>.apk` in downloads, allow it in `backend/.gitignore`, add the "improved" lines in `frontend/store/apps.mjs`, Go Live.
- Backup: source, tests, notes, release 1.7.1 and the video scripts are in the HP repo since 28 Dec (his yes); videos, pictures, old builds only on this PC.
- **Beta (his words, 28 Dec): call it a beta everywhere, the complete version comes "after few days".** When it is out, take "beta" away: list in
  `projects/loopi/promo/POSTS.md`. The trailer is public since 28 Dec: https://youtube.com/shorts/5xPT9B5Hvr0 and
  https://www.instagram.com/reel/Dhf9NtlBNOU/ (his order; link in description and first comment). Claude can upload by itself when the copy is under
  10 MB: AV1 for YouTube, HEVC for Instagram (settings: 1.7 Mbit, looks the same).
Related: [[project-anekbit-store-plan]], [[project-signing-keys]], [[project-company-and-naming]].

---
name: project-portal-apps-by-others-plan
description: "Owner's plan (30 Dec 2026) for the weekend 2-3 Jan 2027: adding an app in the portal sets everything up by itself (website page, R2 downloads, releases), so other people can add their apps too"
metadata:
  type: project
updated: 2026-12-30
---

**His words, 30 Dec 2026:** "these all should be done when app is added in admin portal … this weekend we will make connections to admin portal and our
website, so that other user can add their apps to our admin portal."

- **Today a version needs two copies:** R2 (what people download) and `backend/downloads` in the website repo (the portal lists these, reads the
  version and size). So every new version needs a website push, and a new app needs code (Loopi: releaseAssets, storeFeed, portalApps, apps.mjs).
- **Started 30 Dec 2026:** ChatGPT builds it in `D:\AKHIL\HP\projects\anekbit-store-lab` (copy of the website at c8a69fd, no GitHub remote, no .env, git-ignored in HP,
  so NOT backed up). Brief: `docs/store/BRIEF.md` there: developer console, 7 levels (0-6), ID check through a provider, APK safety checker, owner review, subscription paid by
  developers (assumption). It stops after each phase. Claude reviews and moves it to the live site only after his yes.
- **Google's rule found 30 Dec:** Android developer verification also covers apps from outside Play; target date for stores 1 Mar 2027. Loopi is not on Play: check that
  `app.loopi` is registered in the Android Developer Console before then. VirusTotal's free API may not be used commercially.
- **Goal:** one place. Add app in the portal → page on the website, icon, texts, releases, downloads from R2, support and history, without a push.
- **First step offered to him:** "Add from R2": upload to R2, enter the file name, server reads version + signature, Go Live with the release key.
- **To decide with him before building:** who may add apps (invited people or anyone), his approval before anything is public, whose signing key,
  what a stranger may see (never our users, payments, tickets), checks for harmful files, who answers support, payments for their apps.

See [[project-anekbit-store-plan]], [[project-app-kit]], [[project-loopi]], [[project-website-and-backend]].

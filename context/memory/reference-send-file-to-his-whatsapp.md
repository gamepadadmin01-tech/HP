---
name: reference-send-file-to-his-whatsapp
description: How Claude sends him a file (a test APK) to his own WhatsApp chat from this PC in a few steps; the detours of 2026-12-25 are left out
metadata:
  type: reference
  updated: 2026-12-25
---

He keeps test APKs in his own WhatsApp chat (pinned at the top, marked "(You)"). When he asks Claude to send one there:
1. computer-use `request_access` for **both** "WhatsApp" and "msedgewebview2.exe" in one call (the second one draws WhatsApp's content; without it the window
   stays empty), then `request_full_control` (the chat list takes only real clicks). Tell him first that two windows ask for Allow.
2. Show the window: `Start-Process explorer.exe 'shell:AppsFolder\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App'`. Still empty: minimize it and run that again.
3. Click the "(You)" chat, paperclip, Document, type the full path into "File name", Enter. Check chat and file name in the preview, send. Two ticks = delivered.

Play-test APK = test ads, for his phone; the website APK has real ads, so not for testing. Never put his number into a link or a note.
Related: [[feedback-start-pc-server-for-tests]].

# CamOS closed test — invite mail + in-app notification (2026-12-06)

Owner's decisions (2026-12-06): invite **only the saved mailing list** (Play closed testing, email list), and give
testers **CamOS Premium free** automatically: until the launch (15 Dec 2026, 6 PM IST) at first, moved to **31 Dec 2026** the same day (owner, 2026-12-06: the mails say "until 31 December").

How the free Premium works: website commit `364b391` (backend `billing/plans.js` `camosFreeNow`). Every signed-in OS
account gets `apps.camos = true` until 31 Dec 2026 (23:59 IST), then it ends by itself (this also covers the two weeks after the 15 Dec launch). Railway variable `CAMOS_FREE_UNTIL`: an ISO
date moves the end, `off` ends it now. Nothing to undo afterwards. CamOS 1.1.1 needs no change.

## Order of steps (owner)

1. **Push the website repo** (commit `364b391`) so Railway deploys the free-Premium switch.
2. **Play Console → CamOS → Test and release → Testing → Closed testing → Testers** → create an email list
   ("CamOS testers") → paste the mailing-list addresses (portal → Broadcast → Mailing list, copy them) → Save.
   Feedback URL or email: `https://www.gamepad.space/support`.
3. The 1.1.1 release must be **rolled out** on that track (status "Available to testers"), or the link shows nothing.
4. **Portal → Broadcast → Mailing list** → paste the subject and message below → keep "capture replies" on → Send.
5. **Portal → App control → Notifications → Add** the CamOS notification below.

## The mail

**Subject**

```
You're invited: CamOS, our new app — Premium free for testers
```

**Message**

```
Hi,

Thank you for being with GamepadOS. We have made a new app, and we would love you to try it before anyone else.

CamOS turns your Android phone into a webcam for your Windows PC. Your phone's camera is much sharper than most laptop webcams, so you look better in Zoom, Google Meet, Microsoft Teams and most apps that let you pick a camera.

As a tester, you get CamOS Premium FREE until 31 December:
• 1080p HD with no watermark
• Background blur and auto-framing
• Colour looks and motion recording
• No ads

HOW TO JOIN
1. On your Android phone, open this link while signed in to Google Play with the email address this mail came to:
   https://play.google.com/apps/testing/com.gamepad.camos
2. Tap "Become a tester", then "Download it on Google Play" and install CamOS.
3. Open CamOS → Account & Premium → sign in to OS (the same account as GamepadOS, or make a new one). Premium turns on by itself.
4. On your Windows 11 PC, install the free OSapp Server from https://www.gamepad.space and scan the code on your PC with CamOS.
5. In your call app, pick "CamOS Camera" as the camera.

If the link says the app is not available, your Google Play account uses a different email. Reply with that email and we will add it.

Tell us what you think: anything that breaks, looks wrong or could be better. Just reply to this mail.

Thank you for helping us make CamOS better.
```

The portal adds the "You can reply directly to this email" line and the "— GamepadOS Support" sign-off by itself.

## The CamOS notification (portal → App control → Notifications)

| Field | Value |
|---|---|
| Apps | **CamOS** only (only testers have CamOS before the launch) |
| Text | below |
| Button | **Sign in** (opens Account & Premium), label `Turn on Premium` |
| Pinned | No (clearable) |
| Show from | now |
| Remove at | 31 Dec 2026 (when the free Premium ends) |

```
Thank you for testing CamOS! Premium is free for you until 31 December: 1080p HD, no watermark, all effects and no ads. Sign in to OS in Account & Premium to turn it on. Found a problem? Tell us at gamepad.space/support.
```

## Notes

- The Premium card in CamOS shows "Active" with its usual perk list ("Yours forever"). The mail and the notification
  both say "until 31 December", so testers know.
- Someone whose Play account is not the mailing-list address cannot open the link until that address is added to the
  Play email list (step 2). Their reply lands in the portal as a ticket tagged `broadcast-reply`.
- To keep Premium for testers after the launch instead, set `CAMOS_FREE_UNTIL` on Railway to a later date (it applies
  to every account, so only before CamOS is on sale), or grant it per account later.

## GamepadOS notification: join the testers (added 2026-12-06)

Uses the unlisted page **https://www.gamepad.space/testers** (website commit `8a63013`). Whoever taps Join is
saved with the email of the account they signed in with, and shows up in **portal → 🧪 Testers**. There:
**Copy waiting emails** → paste into Play Console → CamOS → Closed testing → Testers → email list → Save →
**Mark all waiting as added** (their page then shows the CamOS test link). Then send them the invite mail above.

| Field | Value |
|---|---|
| Apps | **GamepadOS** only |
| Button | **Open link** → `https://www.gamepad.space/testers`, label `Join testers` |
| Pinned | No |
| Show from / Remove at | now / empty (or the launch, 15 Dec 2026 6:00 PM) |

```
Already have a GamepadOS account? Tap Join testers below and join with the same email you signed in with. Testers get our new apps first, plus exciting tester-only offers in the future.
```

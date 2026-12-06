# Play Store listing — CamOS 1.1.0 (2026-12-06)

Made from the **real CamOS UI** (`controller-ui/dist-camos/camos.html`) on a pretend phone: one paired PC, the free
plan (the camera page with HD unlocked by an ad), nothing live contacted, no prices, no real camera picture.

## Graphics — Play Console → Grow users → Store presence → Main store listing

| Slot | File (in `out/en/`) |
|---|---|
| App icon (512 × 512) | `icon-512.png` (the same camera as the app's own icon) |
| Feature graphic (1024 × 500) | `feature-graphic-1024x500.png` |
| Phone screenshots, **in this order** | `01-home` · `02-camera` · `03-security` · `04-effects` · `05-phone` |
| 7-inch and 10-inch tablet screenshots | the same 5 (optional) |

Remake: `node shoot.mjs` (needs `npm run build:camos` first) → `node compose.mjs`.

## Text (English)

**App name** (30 max)

```
CamOS: Phone Webcam for PC
```

**Short description** (80 max)

```
Use your phone as a webcam for Zoom, Meet and Teams on Windows. Wi-Fi or USB.
```

**Full description**

```
CamOS turns your Android phone into a webcam for your Windows PC. Your phone's camera is much better than most laptop webcams, so you look sharper in every call.

Works with Zoom, Google Meet, Microsoft Teams and most apps that let you pick a camera: choose "CamOS Camera".

HOW IT WORKS
1. Install the free OSapp Server on your Windows 11 PC from gamepad.space
2. Open CamOS and scan the code on your PC
3. Tap Start camera and pick "CamOS Camera" in your call app

WHAT YOU GET
• Up to 1080p, and up to 60 fps on phones that can film it
• Wi-Fi, or a USB cable for the steadiest picture
• Back or front camera, zoom, focus, brightness, white balance and anti-flicker
• The raw camera picture by default: no hidden filters or smoothing
• Smooth Wi-Fi mode for fewer freezes on weak Wi-Fi
• Heat Manager: saves heat with the phone's screen on long calls, never with your picture
• Security camera: records clips on your phone, even without a PC

FREE AND PREMIUM
CamOS is free to use. Watch a short ad to unlock 1080p HD for 45 minutes.
CamOS Premium is a one-time purchase, yours forever: 1080p HD with no watermark, background blur, auto-framing, colour looks, motion recording and no ads.

YOUR PRIVACY
Your camera picture goes only to your own PC, on your own network. It is never sent to us.

Needs: Android 7 or newer, and a Windows 11 PC with the free OSapp Server.
```

## What's new (1.1.0)

```
The first version of CamOS on Google Play: use your phone as a webcam for your PC, and as a security camera.
```

## Other answers Play asks for

| Question | Answer |
|---|---|
| App or game | App · Category **Video Players & Editors** (or Tools) |
| Free or paid | Free (with in-app purchases) |
| Contains ads | **Yes** (rewarded videos, only when the user chooses) |
| Privacy policy | `https://www.gamepad.space/privacy` (has a CamOS section) |
| Website | `https://www.gamepad.space` (AdMob reads app-ads.txt there) |
| App access (for reviewers) | "CamOS needs the free OSapp Server on a Windows 11 PC (download: gamepad.space). Without a PC, the Security camera tab works on its own." |
| Target audience | 18+ (keeps it simple: no children's rules for ads) |
| Foreground service | Type **camera**: the webcam keeps streaming while the screen is off or another app is open |

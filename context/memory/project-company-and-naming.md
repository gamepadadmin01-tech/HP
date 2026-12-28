---
name: project-company-and-naming
description: "Names: company = Anekbit Labs (2026-12-02); shared login = 'OS account' / 'Sign in to OS' (never 'GamepadOS account'); PC app = 'OSapp Server' (was Gamepad/GamepadOS Server); emails still sign 'GamepadOS'; new domain pending"
metadata:
  type: project
  updated: 2026-12-28
---

- **Company: Anekbit Labs** (2026-12-02, after "Everybit Labs" was taken). Used so far for the admin portal
  ("Anekbit Labs · Support portal"). Products, customer emails and the domain are unchanged unless he asks.
- **Account wording: "OS account" / "Sign in to OS"** (2026-11-29) in CamOS and future apps — never "GamepadOS account".
- **PC app: "OSapp Server"** (renamed Dec 2026; app texts and store listings updated in 2.1.3, HP 05bf0c2/04c8bd0).
  Older docs say "Gamepad Server" / "GamepadServer.exe".
- **New name + logo for the PC app, next version (asked 2026-12-28).** Logo chosen: idea B, PC screen with a phone, white/black on orange; files in
  `projects/gamepados/marketing/pc-manager-logo/` (app_icon.ico/.png, make_icon.py). **Name still open**: he said "universal PC manager". Keep the exe name `GamepadServer.exe`, AppId and
  user agent `GamepadServer/` (updates and the PC count need them); Setup must remove the old "OSapp Server" shortcuts and firewall rules; app and website texts change together with it.
- **Outgoing mail** still signs "GamepadOS" / "GamepadOS Support" (CLAUDE.md rule 6).
- **Domain:** a new company domain will replace gamepad.space later. Switch points: `SITE_HOST`
  (`src/camos/CamOSApp.tsx`) and `API_ORIGIN` / `VITE_API_ORIGIN` (`src/app/api/account.ts`). Keep gamepad.space alive
  forever — installed apps and PC servers call `supportportal.gamepad.space`.
- Google Play English app name (2.1.3 listing): "GamepadOS: Wireless PC Gamepad" (chosen with Applyra, 94c4b11).

Related: [[project-camos-status]], [[project-website-and-backend]].

**YouTube channel (live 2026-12-22):** name Anekbit Labs, handle @AnekbitLabs (was @GamepadOS; YouTube holds the old handle for 14 days, to about 5 Jan 2027). Kit and texts: `projects/gamepados/marketing/anekbit-labs-logo/youtube/`.

**Instagram (changed 2026-12-27):** @anekbitlabs, name Anekbit Labs, new logo and bio (was @gamepados_official; the old address shows "page isn't available", nobody holds the name).
Website links changed in a local commit, live with the next website push. Still the old link: the app (`apps/controller-ui/src/app/social.ts`, also in 2.2.0 code 87)
and possibly the link on the YouTube channel. Suggested to him: hold the old name with a second account that points to the new one.
Instagram profile links (27 Dec, only editable in the phone app): gamepad.space, GamepadOS on Google Play, gamepad.space/camos, gamepad.space/#download. When CamOS is public
on Play, point its link there. Done over wireless debugging: the POCO was already paired, `adb connect <ip>:<port shown on the phone>` is enough; type text in small pieces
(fast `input text` drops letters) and never tap the Google password pop-up.

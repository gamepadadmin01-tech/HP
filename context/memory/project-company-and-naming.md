---
name: project-company-and-naming
description: "Names: company = Anekbit Labs (2026-12-02); shared login = 'OS account' / 'Sign in to OS' (never 'GamepadOS account'); PC app = 'OSapp Server' (was Gamepad/GamepadOS Server); emails still sign 'GamepadOS'; new domain pending"
metadata:
  type: project
  updated: 2026-12-08
---

- **Company: Anekbit Labs** (2026-12-02, after "Everybit Labs" was taken). Used so far for the admin portal
  ("Anekbit Labs · Support portal"). Products, customer emails and the domain are unchanged unless he asks.
- **Account wording: "OS account" / "Sign in to OS"** (2026-11-29) in CamOS and future apps — never "GamepadOS account".
- **PC app: "OSapp Server"** (renamed Dec 2026; app texts and store listings updated in 2.1.3, HP 05bf0c2/04c8bd0).
  Older docs say "Gamepad Server" / "GamepadServer.exe".
- **Outgoing mail** still signs "GamepadOS" / "GamepadOS Support" (CLAUDE.md rule 6).
- **Domain:** a new company domain will replace gamepad.space later. Switch points: `SITE_HOST`
  (`src/camos/CamOSApp.tsx`) and `API_ORIGIN` / `VITE_API_ORIGIN` (`src/app/api/account.ts`). Keep gamepad.space alive
  forever — installed apps and PC servers call `supportportal.gamepad.space`.
- Google Play English app name (2.1.3 listing): "GamepadOS: Wireless PC Gamepad" (chosen with Applyra, 94c4b11).

Related: [[project-camos-status]], [[project-website-and-backend]].

**YouTube channel (2026-12-22):** being moved from "Gamepad_official" to Anekbit Labs; banner, picture, watermark and texts in `projects/gamepados/marketing/anekbit-labs-logo/youtube/`. Suggested keeping the handle @GamepadOS; not confirmed as published yet.

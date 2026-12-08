---
name: account-naming-os-account-2026-11-29
description: "The shared CamOS/GamepadOS login is called the \"OS account\" (\"Sign in to OS\") for now; never \"GamepadOS account\"; new company name + domain pending (\"Everybit Labs\" was taken)"
metadata:
  node_type: memory
  type: project
  originSessionId: 64e04cd2-3152-4441-b61d-d0dfabbe018d
  modified: 2026-11-29T14:55:02.681Z
---

2026-11-29: owner said the shared account must not be called the "GamepadOS account". He first chose "Everybit", then found "Everybit Labs" is taken, and settled on **"OS account" / "Sign in to OS"** for now. A new company name and a new domain (replacing gamepad.space) will come later; he asked for name ideas (shortlist given: Anekbit, Yantrix, Twinbit, Tetherly, Bridgebit, OSForge — none verified free).

**Why:** the company is moving away from the GamepadOS brand to a parent name across apps.
**How to apply:** user-facing account wording in CamOS (and future apps) = "OS account". CamOS's website name lives in one constant `SITE_HOST` (src/camos/CamOSApp.tsx); the API origin is `API_ORIGIN` / `VITE_API_ORIGIN` (src/app/api/account.ts). When the domain changes, keep the old gamepad.space domain alive (installed apps and PC servers call supportportal.gamepad.space forever). Related: [[camos-payments-2026-11-26]].

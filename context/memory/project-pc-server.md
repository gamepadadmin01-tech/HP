---
name: project-pc-server
description: "The Windows PC side: Rust 'OSapp Server' (apps/pc-server-rs, v2.2.9) serves GamepadOS AND CamOS; Python server retired; installer unsigned so Windows 11 Smart App Control blocks it (only a certificate fixes that)"
metadata:
  type: project
  updated: 2026-12-08
---

- **Code:** `projects/gamepados/apps/pc-server-rs` (Rust), `Cargo.toml` version **2.2.9** (2026-12-06, ffa17bd: 2.2.8
  security-camera recording + area-average 480p/720p fit). Installer on the website as `GamepadServer-Setup-2.2.9.exe`.
  Installed copy on his PC: `D:\Gamepad Server\` (a program install, not a project file). Releases are listed in the
  portal's Releases panel — check that 2.2.8/2.2.9 are registered there.
- **Shared:** one server for GamepadOS (ViGEmBus virtual Xbox 360 pad) and CamOS (Windows 11 virtual camera,
  `\\.\pipe\CamOSApps`, camera turn/fit). The PC app follows the phone's language (sent inside the 48-byte "GPN" name
  frame's padding, `src/player.rs`).
- **Retired:** the Python server (`apps/pc-server`) moved to `context/archive/dead-code-2026-09-30/` (owner-approved).
- **Byte contract:** [[reference-wire-protocol]] (20-byte frame, GRX encrypted frame). Session tickets are Ed25519; the
  public key is baked into the server (`src/ticket.rs`), so rotating the private key needs a new server + app release.
- **Smart App Control (measured 2026-09-03):** the exe and installer are unsigned, and Windows 11 SAC (on by default on
  clean installs) **refuses to run them** — no ZIP/rename trick helps. Only fixes: Azure Trusted Signing (~$10/month),
  EV cert, OV cert, or Microsoft Store. `installer/build-installer.ps1` already signs when `GPOS_SIGN_PFX`/
  `GPOS_SIGN_THUMBPRINT` are set (sign before hashing). Buying a certificate is his decision. Never advise users to turn
  SAC off (one-way).
- Internal mutex still uses the old project name — see [[feedback-no-reference-app-in-product]].

Related: [[project-wireless-latency-research]], [[project-camos-status]].

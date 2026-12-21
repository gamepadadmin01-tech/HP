---
name: project-pc-server
description: "The Windows PC side: Rust OSapp Server (apps/pc-server-rs) — 2.4.0 built 2026-12-20, staged, awaiting Register & Activate (2.3.0 live); serves GamepadOS AND CamOS; installer unsigned so Smart App Control blocks it"
metadata:
  type: project
  updated: 2026-12-20
---

- **Code:** `projects/gamepados/apps/pc-server-rs` (Rust), version **2.3.0** (2026-12-09, e7e891d). Version lives in 4
  places: Cargo.toml, build.rs (FileVersion/ProductVersion), src/http.rs `app_version!`, installer/GamepadServer.iss
  (AppVersion + VersionInfoVersion). Build: add `C:\Users\akhil\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin`
  to PATH (no .cargo\bin); output is `target/release/pc-server-rs.exe`. 181 lib tests.
- **2.3.0** installed on his PC (`D:\Gamepad Server\GamepadServer.exe`, 2.2.9 kept as
  GamepadServer-2.2.9-backup.exe). Installer built 2026-12-09: `releases/2026-12-09_OSappServer-2.3.0/`, SHA-256
  b9bda211…8ad1, tag osapp-server-v2.3.0; staged in the website repo (49e14f0, owner pushes). Live only after the
  owner Registers & Activates 2.3.0 in the portal Releases panel; until then the website serves 2.2.9.
- **2.3.0 changes:** `src/announce.rs` — his Realtek Wi-Fi card (power saving) ignores phones' ARP broadcasts, so a
  phone that doesn't know the PC's MAC gets "No route to host". The server resolves (ResolveIpNetEntry2, no admin)
  every LAN address it has no entry for — every 10 s while no phone is connected, 60 s while one is; never touches a
  working entry (resolving flushes it). Measured: phone reaches the PC 7–11 s after rejoining Wi-Fi (before: never).
  `adbreverse.rs` — `adb track-devices` = instant USB tunnel (old 10–30 s polling kept as fallback). `main.rs` —
  `server.log` + `camos.log` in %LOCALAPPDATA%\GamepadServer when started without a console (test by launching via
  explorer.exe; PowerShell Start-Process attaches a console and nothing is written).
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

- **2.4.0 (built 2026-12-20, 40f312d, tag osapp-server-v2.4.0):** installer releases/2026-12-20_OSappServer-2.4.0/GamepadServer-Setup-2.4.0.exe, REBUILT same day as r2 (1aeaabc, tag osapp-server-v2.4.0-r2: What's new box opens from the footer's left edge - in the narrow QR window it overflowed to the right): SHA-256 ed91b1a81c94b2ab84ff5804154ede412ea5b543f739d8a00e0bc5fde8ce8654 (the old 581c8c4d… is void); staged in website e949358. LIVE only after the owner Registers & Activates 2.4.0 in the portal Releases panel (write real notes there, one per line - they show in the What's new box of older servers). Installed on his PC 2026-12-20, r2 at 23:14 (exe swap in D:\Gamepad Server; 2.3.0 kept as GamepadServer-2.3.0-backup.exe, 2.2.9 backup still there; camos_vcam.dll unchanged). Contents: fine 12-bit sticks, connection recorder + router ping probe, anonymous install ID, and (f545107, 2026-12-20) GRX lost-packet recovery: repeated HELLO gets the same SERVER_HELLO, CONFIRM after establishment ignored (it used to reset the replay window = replay hole), first authentic sealed frame stands in for a lost CONFIRM. Phone half (retry HELLO, CONFIRM x3) belongs to the GamepadOS app chat and shipped 2026-12-20 WITH a no-ACK fallback (gamepad-engine.cpp): no ACK within 1.5 s of sealed sending -> phone drops to cleartext, so it is safe on old servers. Server contract (comment in net.rs apply_batch): ACK only frames that decrypted / passed checks, send nothing for frames that fail to open. Test exe of 2026-12-19 in test-builds/osapp-server-2.3.0-plus-20261219 predates f545107.
- **What's new box (2cd20b4):** footer link beside Check for updates. Update waiting -> shows the manifest notes (portal Releases notes, one line per bullet, max 6); else the build's WHATS_NEW const in ui.rs — rewrite it at every version bump. Layout picture: GAMEPAD_UI_DEMO=<png> GAMEPAD_UI_DEMO_NOTES=1 pc-server-rs.exe --port 7795.
- Audit 2026-12-20 (both sides): every handshake/frame byte matches; real logs 1.33M encrypted frames, 0 dropped; unfinished handshakes fall back to cleartext (input keeps working).

Related: [[project-wireless-latency-research]], [[project-camos-status]].

## 2026-12-21 steady-8ms Wi-Fi test (test exe osapp-server-2.4.0-steady-wifi-20261221, commit 5728eba)
- Result: Wi-Fi lag = radio link + PC's Realtek RTL8852BE, not our code. Router: ~45-50 frames/s arriving in piles of 16, 152 stall-s/26 min, PC->router pings 100-150 ms with no phone involved. Phone hotspot 2.4 GHz: stalls nearly every second, 300/368 at 102/204/307 ms (beacon steps). 5 GHz: better, bursts of 250-300 ms. USB tether: 35 min with 0 stalls (max 24 ms). The steady 8 ms heartbeat gave no Wi-Fi benefit; the app reverts it (agreed with the app session).
- Power-plan code (wlan.rs `power` module: Wireless Adapter Power Saving -> Max Performance while a Wi-Fi phone is connected, power_restore.txt): no-op on his PC (the Realtek driver doesn't register the setting). Kept in code, NOT in the 2.4.0 r2 release; ships in the next version after one real run on a PC that has the setting.
- OPEN: today's runs wrote stderr but no stdout lines to server.log (no banner/"wifi :"/stats). Unexplained; fix in the next server version. Also verify live that background-scan-off + streaming-mode-on apply while a phone is connected (query the card during his next Wi-Fi session).

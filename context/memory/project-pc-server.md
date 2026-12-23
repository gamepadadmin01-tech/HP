---
name: project-pc-server
description: "The Windows PC side: Rust OSapp Server (apps/pc-server-rs). 2.3.0 is live; 2.4.0 r2 is on his PC and goes live 2026-12-24 with phone app 2.2.0; next version (2.4.1 proposed) = PC side of the latency sweep + controller-number fix, checked 2026-12-23, NOT built, waiting for his yes. Serves GamepadOS AND CamOS; unsigned, so Smart App Control blocks it"
metadata:
  type: project
  updated: 2026-12-23
---

- **Code:** `projects/gamepados/apps/pc-server-rs` (Rust), source is at **2.4.0**, the website serves 2.3.0 until he activates 2.4.0. Version lives in 4
  places: Cargo.toml, build.rs (FileVersion/ProductVersion), src/http.rs `app_version!`, installer/GamepadServer.iss
  (AppVersion + VersionInfoVersion). Build: add `C:\Users\akhil\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin`
  to PATH (no .cargo\bin); output is `target/release/pc-server-rs.exe`. 200 lib tests (2026-12-22).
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
- Missing server.log lines, cause 1 of 2: started next to another app, the server inherited that app's pipe and skipped its log file. Fixed in code (8eb6ef7, not yet shipped). Cause 2 is the one he hits: Next version, point 7.
- Wi-Fi tuner VERIFIED live 2026-12-21 18:00 (link test report: background scan off, streaming mode on).

## Link test (commit 8eb6ef7, test builds only)
- `src/linktest.rs`. The phone's test mode (app test builds, `-PlinkTest=1`) sends 0xE8 control messages (BEGIN/VARIANT/STATS/END) beside normal input. The server counts frames and ACKs normally but NEVER writes the pad during a test, then writes `%LOCALAPPDATA%\GamepadServer\link-test-<YYYYMMDD-HHMMSS>.txt`: one block per variant x network with loss, duplicates, stale frames, gap histogram, beacon steps, pile sizes, tap delay p50/p95/worst (tap = button bit 0x8000, which maps to no real button), router pings and Wi-Fi tuning. A test ends on END or after 10 s of silence.
- Only on when `link_test.on` sits beside the exe or in `%LOCALAPPDATA%\GamepadServer` (or GAMEPAD_LINKTEST=1). Without it 0xE8 is ignored, so it's safe to merge into release code.
- Test exe: `test-builds/osapp-server-2.4.0-linktest-20261221/GamepadServer-LINKTEST-DO-NOT-UPLOAD.exe` with `link_test.on` beside it. He starts it from Explorer after closing the normal server. Verified against a scripted fake phone; 198 lib tests pass.
- First run 2026-12-21 17:59-18:13, home Wi-Fi 5 GHz, good link (no stall >250 ms): adaptive 177 frames/s, tap p95 27.8 ms; steady8 211/s, p95 29.2 ms (no gain); adaptive-red1 (no back-to-back copies) 95/s, 0 lost, no 5+ piles, p95 24.6 ms, worst 34 ms (best). red1 still needs a run on a bad link before shipping. Report: link-test-20261221-181326.txt.
- 2026-12-21 "QR doesn't change / can't connect after switching PC to the phone hotspot": NOT a bug. The QR did update (window showed 10.198.138.150). Cause: the hotspot is a Windows "Public" network, and a test exe run from test-builds only gets the Windows-prompt firewall rule for Private networks, so the phone's packets were dropped. The installed server has installer rules for Any profile. Test builds on a hotspot need the normal server, or an explicit firewall rule (ask first). Owner approved; added inbound rules "OSapp Server LINKTEST (UDP)/(TCP)", Profile Any, for the linktest exe only (2026-12-21). A rebuilt exe at the same path keeps them.
- Hotspot runs 2026-12-21. 5 GHz (19:02): no loss in any variant; 100-250 ms holds 9 / 4 / 0 for 3 / 2 / 1 copies; red1 worst tap 12 ms vs 190 ms. 2.4 GHz (20:03): ~1 hold/s for all variants on beacon steps (the radio's power-save rhythm; the PC's pings stall too); losses 0/6/0; tap p95 59/72/61 ms (equal). Verdict sent to the app session: red1 (no back-to-back copies) is safe to ship from the PC side; the 2.4 GHz holds need the band changed, not the send policy.
- ACK-rate test build 2026-12-22 (asked for by the app session): labels "adaptive-ack30" / "adaptive-ack10" make the server ACK at most every 33 / 100 ms per phone, only during a link test; every other label ACKs each pile. The report has an "answers (ACKs)" line. Exe: `test-builds/osapp-server-2.4.0-linktest-ack-20261222/GamepadServer-LINKTEST-ACK-DO-NOT-UPLOAD.exe`. New path = NO hotspot firewall rule yet (the approved rule is for the 20261221 exe only; ask the owner). Shipping 2.4.0 r2 unchanged.

## Next version (2.4.1 proposed): PC side of the latency sweep. Checked in the code 2026-12-23, NOT built, waiting for his yes
Advice given to him: 2.4.0 goes out unchanged on 2026-12-24 (played for days); this needs its own play test. All spots are in the live 2.3.0 too, except the recorder (new in 2.4.0).
1. **Adapter scan** (main.rs, every 5 s on the receive thread, 1.3-1.6 ms, max 13): own "tether-scan" thread, lock the server only when the list changed.
2. **USB-debugging rumble** (ws.rs, polled every 50 ms): the driver callback wakes the pump through one shared counter + Condvar in net.rs. Keep the callback tiny: a rumble change that arrives while it runs may be lost (from memory, not verified). Send at once only when rumble starts, gets clearly stronger (+32) or stops; otherwise keep the 50 ms rhythm. App 2.1.x-code 81 start one vibration per message, so they get no more messages than today.
3. **ws.rs**: `winperf::raise_receive_thread()` right after `handshake()`.
4. **Recorder** `write_line` -> channel + "conn-rec-write" thread, time stamp taken before queueing. No harm seen in 2.4.0: the 35-min cable run never had a gap over 24 ms.
5. **Controller number after a switch** (session.rs `try_migrate` guesses by silence): use the phone's clock instead. Every UDP app checked (Android since 2026-08-13, iOS) stamps CLOCK_MONOTONIC ns, the same clock on Wi-Fi and cable. New address whose clock fits a known phone (`ts - last_ts` = PC time since its last packet, within 1 s) = the SAME phone: newer packet and old address quiet for 100 ms -> move its pad at once and keep `last_ts`; else ignore the packet, no ACK (this also covers late packets from the old address, which today create a second pad). Safety: still ignored after 600 ms -> treat it as a new phone. No usable clock (ts under 10 s: tests, fake phones) -> today's rule. Works with several phones and with all 4 pads taken. `acquire` needs the timestamp; `migration_refuses_while_the_phone_is_still_playing` and similar tests change.
6. **Found extra:** Wi-Fi or tether -> USB debugging, PLAY within ~3 s = Player 2 as well, because a new `usb:N` never takes over a pad (test `websocket_sessions_never_migrate`). The WebSocket clock is different (ms since 1970), so: exactly one UDP phone quiet for 0.5-3.5 s -> the new `usb:N` takes its pad (reset `last_ts`). A pad is still never taken FROM a WebSocket phone.
7. **server.log loses every `println!` line** (start line, Wi-Fi numbers, tether changes, playtime), `eprintln!` lines arrive. Cause proven 2026-12-23 with a small copy: a program started from the taskbar gets start flag 0x400 (Windows puts the monitor number where the normal output belongs), and then `GetStdHandle(STD_OUTPUT)` answers nothing for good, even after `SetStdHandle` said OK. Rust drops the text without an error. In the live 2.3.0 and in 2.4.0 too; troubleshooting only, play is not affected. Fix: `eprintln!` for the about 60 `println!` lines in 11 files; `tools/regression-check.sh` already catches both outputs.
- Not worth doing: the 5-second stats lines; creating a second player's pad on the receive thread (5-15 ms in the real logs, only when a phone joins).
- Real logs: the slowest packet in each 5 s is typically 0.5 ms, 99% of the time under 2.6 ms.
- Also goes into that version: link-test module, both log-file fixes, power-plan code.
- **Never tried with 2.3.0 or newer: CamOS over the cable.** camos.log 5-22 Dec shows Wi-Fi only; the last cable use was 28 Nov.

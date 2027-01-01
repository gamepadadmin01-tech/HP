---
name: project-pc-server
description: "The Windows PC side: Rust OSapp Server (apps/pc-server-rs). 2.3.0 is live; 2.4.2 (built 2026-12-25) takes the place of 2.4.1/2.4.0: less lag on Wi-Fi, pairing key on every network, player number kept, and NO log files for players (only test builds write them). Serves GamepadOS AND CamOS; unsigned, so Smart App Control blocks it"
metadata:
  type: project
  updated: 2026-12-28
---

## Now
- **2.4.3 in work (1 Jan 2027), not released:** answers a phone at most every 100 ms and paces rumble repeats; one trigger of the lag that comes and goes, but the real app is STILL slow with it, so not a fix yet ([[project-wireless-latency-research]], point 6). All tests pass
  (248 unit tests in both builds, network tests); the test exe is 2.4.3, the old one kept as `GamepadServer-LINKTEST-2.4.2-old.exe`. Waits for his F1 play, then installer + website + Go Live with his yes.
- **Live for players: 2.4.2 since 2026-12-28 14:16.** Before it: 2.3.0. **Next: 2.4.2** (built 2026-12-25). It takes the place of 2.4.1 and 2.4.0, which were never activated. No wire
  change, so it need not wait for app 2.2.0.
- **2.4.2 is built, tested, archived** in `releases/2026-12-25_OSappServer-2.4.2/`, SHA-256
  37bb5e7509a62001b8a90a84000c3cb276b4ad38a98afd32c1140597825cb634, tag `osapp-server-v2.4.2`. The installer is on the website server
  since 28 Dec 12:34 (push of 64c729f). He pressed "Go Live" at 14:16. Way back:
  "Go Live" on 2.3.0; PCs that already updated stay on 2.4.2 (the update check only offers higher versions).
- **Checked on 28 Dec:** he played 10 minutes on home Wi-Fi ("the controller is good"; 66,000 frames, none refused, each handled in under 0.3 ms); camera test on the final file: all 7 cases;
  the update button of 2.3.0 fits the new setup (same start, same checks; compared in the code, not clicked).
- **Still open for 2.4.2:** CamOS with a real phone; before/after lag numbers (app chat); installing it on his PC (update button of his 2.4.1 after Go Live = test of the update). The second reading of the last Wi-Fi changes (announce, wlan, pktinfo,
  refused writes) was stopped on 25 Dec to save credits: unit tests and real runs passed, nobody else has read them.
- **On his PC:** `D:\Gamepad Server\GamepadServer.exe` = 2.4.1, put there with the release installer on 24 Dec 10:30, closed on 25 Dec 21:42 for the play test with the 2.4.2 test server (2.3.0 and 2.2.9 kept
  as `…-backup.exe`). It writes no log, so for a play test he starts the test server ([[feedback-start-pc-server-for-tests]]).
- Not tried with 2.3.0 or newer: **CamOS over the cable** (last cable use 28 Nov). Needs a short test from him.

## RULE: log files only in test builds (owner, 2026-12-23)
His words: "we should not let players have the issues with the logging , don't keep logging for players releases, only the test servers have log files".
- **Player build** (`cargo build --release`): writes no log file at all, also not the camera DLL and not the bundled adb. At start it deletes the old
  ones of earlier versions in `%LOCALAPPDATA%\GamepadServer` (server/camos/connection-record + `.old`); its installer deletes
  `C:\ProgramData\CamOS\vcam*.log` and `update_check.log`.
- **Test build** (`--features test-build`, `pub const TEST_BUILD`): footer says `v2.4.2 TEST`; everything goes to
  `%LOCALAPPDATA%\GamepadServer\test-logs` through the one function `crate::test_log_dir()`. New logging code must use that function.
- `installer/build-installer.ps1` refuses to pack a test build. README section "Player builds and test builds".
- Without a log, two silent failures now show a message box: the port is taken (program ends), the window can't open (server goes on).
- His logs from before 2.4.1 are kept in `test-builds/server-logs-kept-20261223/` (git-ignored).
- **Test exe:** `test-builds/osapp-server-2.4.0-linktest-20261221/GamepadServer-LINKTEST-DO-NOT-UPLOAD.exe` is now the 2.4.2 test build (25 Dec 19:15). The path and the
  name must stay: Windows' firewall lets exactly this file in on every network (rules "OSapp Server LINKTEST (UDP)/(TCP)", he approved them).
  He starts it from Explorer after closing the normal server.
- **Test runs must not count as installs:** start them with `GAMEPAD_UPDATE_URL` pointing at a dead or local address. On 2026-12-23 eight window
  tests made 8 rows in `PcInstall` (version 2.4.1, firstSeen 14:01-14:03 UTC); deleting them waits for his yes.

## 2.4.2: what changed and why
- **Wi-Fi lag he reported on 25 Dec** ("laggy at the start, then very good, then laggy again"): `announce.rs` called 61 addresses at the same instant, once a
  second for 12 s, then again after a pause, also during play (since 2.3.0). Now one at a time, none in the first 15 s of a connection, at most one a
  second during play, phones of the house remembered for a day. Numbers and tool: [[project-wireless-latency-research]], `tools/wifi-calls.py`.
- Windows drops our two Wi-Fi settings (no background scan, streaming mode) when the PC's own Wi-Fi reconnects: `wlan.rs` listens for that and sets them
  again. Switching them causes no hiccup (measured: 3 ms before and after).
- First replies to a phone no longer wait for the list of network cards (`pktinfo.rs`); a report the gamepad driver refuses is written again.
- **Pairing key:** on a network the PC joined after the server started, anybody could press buttons without the key (also in live 2.3.0). Now only this PC
  itself and a phone's own USB cable need none (`net::needs_no_key`). A web page without an origin is refused too.
- QR follows a change of network at once and never shows an address no phone can reach; CamOS: a device without the key cannot hold the camera, lost
  pictures are asked for again; no red "Update failed" without internet; Setup starts the server without administrator rights; adb ends with the server.
- **Power plan ("Wi-Fi power saving"): OFF in every build.** The id in `wlan.rs` was wrong until 2.4.2, so it never did anything. Only laptops on battery can
  gain (Windows' default there is Medium). To measure: test exe + empty file `wifi_power.on` next to it. For players only with his yes.

## 2.4.1: what changed and why
1. **Player number kept** (session.rs `who_is`): a new address is recognised by the phone's own clock in every UDP frame (nanoseconds since the phone
   started, the same on Wi-Fi and cable; closest known phone within 1 s). Newer frame + old address quiet 100 ms = the same phone, pad moved at
   once. Late frames (up to 10 s behind) never make a second pad. Unclear = no answer for at most 0.6 s. Works with several phones and with 4 pads.
   USB debugging has another clock (calendar ms): there the only UDP phone, quiet since before the link opened, is the same phone; otherwise a new pad.
   -> The phone must keep CLOCK_MONOTONIC ns in its UDP frames.
2. **Encrypted phone at a new address** (net.rs `grx_open`): the phone's engine re-creates its socket and goes on with the SAME keys; before, the PC
   couldn't read it for 6 s or more. Now a frame that opens with another session's keys moves the keys along. Keys of a waiting address are kept.
3. **Rumble over USB debugging** (ws.rs): the driver wakes the sender. A new hit goes out at once (at least 15 ms after the last message), steady rumble
   every 47 ms (`RUMBLE_EVERY` 40: Windows ends a wait only on its 15.6 ms tick; 50 would come out as 62).
4. Adapter scan on its own thread, recorder writes on its own thread, raised receive thread for USB debugging.
5. All `println!` -> `eprintln!`: a program started from the taskbar (start flag 0x400) has no usable normal output, `println!` text vanishes.
- Checks: 222 unit tests in BOTH builds (run them one after the other: they share a PC-wide lock name), `tools/loopback_test.py`, `ws_test.py`,
  `grx_interop_test.py`, and new `tools/move_test.py` (real sockets against `--dry-run`: 2.4.0 fails 6 of its checks). Two reviews, the second one
  finished 2026-12-24 against the phone's code as well (gamepad-engine.cpp): nothing left to change.
- **Known and left alone** (practically never happen, and the phone then plays on unencrypted or is right again after 3 s; don't review again): a late frame
  with old keys that overtakes a new HELLO; two phones that swap addresses; late old-path frames spread over more than 0.6 s.
- **Ideas for the next version, no proof they are needed:** (1) while a phone is connected, look every 10 s whether Windows still has our two Wi-Fi settings
  and set them again (today: set once when the phone connects, so a network change of under 3 s may lose them); (2) when a phone's frames come only by
  broadcast for 10 s, say in the window "your phone can't hear this PC, switch its Wi-Fi off and on" ([[project-wireless-latency-research]], point 3).

## Building
- PATH needs `C:\Users\akhil\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin` (no .cargo\bin). Installer: `installer/build-installer.ps1`.
- The version is written in 5 places: Cargo.toml, build.rs, src/http.rs `app_version!`, installer/GamepadServer.iss (2x); WHATS_NEW in ui.rs is
  rewritten at every version. Layout picture: `GAMEPAD_UI_DEMO=1 GAMEPAD_UI_DEMO_NOTES=1` plus a window capture.
- **Smart App Control (measured 2026-09-03):** our exe, camera DLL, installer and uninstaller are unsigned, so Windows 11 PCs with SAC on refuse to run them; no
  ZIP or rename trick helps. What to buy, prices and what the build still lacks: [[reference-code-signing-options]]. His decision (first: which name players
  see). SAC can be switched off and on again since 2026, but never advise users to turn it off.
- **Playtime tickets are NOT enforced on the PC in any released version** (checked 2026-12-23 in 2.2.9, 2.3.0, 2.4.0, 2.4.1): the public key comes from the
  build variable `SESSION_TICKET_PUBLIC_KEY`, which was never set. A modified app is therefore not stopped by the PC. Turning it on = his decision.

## How it works (stable facts)
- One server for GamepadOS (ViGEmBus virtual Xbox 360 pad) and CamOS (Windows 11 virtual camera, `\\.\pipe\CamOSApps`, camera turn/fit). It follows the
  phone's language (inside the 48-byte "GPN" name frame, `src/player.rs`). Byte contract: [[reference-wire-protocol]].
- **Encryption contract with the phone:** ACK only frames that decrypted or passed the checks, send nothing for frames that fail to open. The phone
  drops to cleartext after 1.5 s without an ACK. Repeated HELLO gets the same answer; a late CONFIRM is ignored.
- `src/announce.rs`: his Realtek card ignores phones' ARP broadcasts, so the server resolves every LAN address it has no entry for (every 10 s, 60 s while
  a phone plays). `adbreverse.rs`: `adb track-devices` gives the USB tunnel at once.
- Power-plan code (wlan.rs `power`): test builds only. No effect on his PC (the Realtek driver has no such setting).
- Internal mutex still uses the old project name, see [[feedback-no-reference-app-in-product]].
- The Python server is retired: `context/archive/dead-code-2026-09-30/apps/pc-server` (the test tools still use it from there).

## Measurements (2026-12-21/22), kept for the lag work
- Wi-Fi lag = the radio link and the PC's Realtek RTL8852BE, not our code. Router: frames arrive in piles, 152 stall-seconds in 26 min, PC->router pings
  100-150 ms with no phone involved. Phone hotspot 2.4 GHz: a hold about every second on beacon steps. USB tether: 35 min with 0 stalls (max 24 ms).
- Copies per change (link test): 1 copy (red1) is as good or better than 3 on 5 GHz, equal on 2.4 GHz; it ships since app code 80.
- Real logs: the slowest packet in each 5 s is typically 0.5 ms, 99% of the time under 2.6 ms.
- **Link test** (`src/linktest.rs`, test builds only, needs `link_test.on` beside the exe): the app's test mode sends 0xE8 messages; the server never writes the
  pad meanwhile and writes `test-logs\link-test-<time>.txt`. Labels "adaptive-ack30/-ack10" = fewer ACKs; that run is still to be done.
- "QR doesn't change / can't connect on the phone's hotspot" with a test exe = missing firewall permission on a Public network, not a bug.

Related: [[project-wireless-latency-research]], [[project-latency-sweep-2026-12-23]], [[project-camos-status]], [[reference-double-pad-bug]].

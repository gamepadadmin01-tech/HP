---
name: feedback-start-pc-server-for-tests
description: Never start GamepadServer.exe from Claude's shell for a play test - its log silently goes nowhere; owner starts it from the shortcut
metadata:
  type: feedback
updated: 2026-12-15
---

On 2026-12-15 I started `D:\Gamepad Server\GamepadServer.exe` from Claude's PowerShell (via `Start-Process explorer.exe ...`) so it would survive Claude closing. The owner then played a whole session and **nothing was recorded**: `%LOCALAPPDATA%\GamepadServer\server.log` and `connection-record.log` stayed at the previous run. Cause: `log_to_file_without_console()` in `apps/pc-server-rs/src/main.rs` skips the file when a stdout/stderr handle already exists, and a launch from Claude's shell hands it one (a pipe that dies). He was very frustrated: the test was wasted.

**Why:** a play test is only useful if the server writes its log; the launch method decides that, and the failure is silent.

**How to apply:** for any play/latency test, ask him to start the server himself from its desktop shortcut or Start menu (no console → logs to file). If I must start it, first confirm `server.log` gets a fresh "=== OSapp Server … started" line within a few seconds; if it doesn't, stop and tell him before he plays. Possible fix in the server: also log to the file when the inherited handle is a pipe. Related: [[project-pc-server]], [[project-wireless-latency-research]].

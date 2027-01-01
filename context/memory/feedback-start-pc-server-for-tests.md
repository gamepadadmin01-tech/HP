---
name: feedback-start-pc-server-for-tests
description: For a play test he starts the TEST server himself, from Explorer; only the test server writes logs (test-logs folder); check that server.log has a fresh line before he plays
metadata:
  type: feedback
  updated: 2026-12-25
---

For any play or lag test: he starts the **test** server himself from Explorer
(`test-builds/osapp-server-2.4.0-linktest-20261221/GamepadServer-LINKTEST-DO-NOT-UPLOAD.exe`), after closing the normal one. Before he plays, look for a fresh
"=== OSapp Server ... started" line in `%LOCALAPPDATA%\GamepadServer\test-logs\server.log`. No fresh line = stop and tell him.

**Why:** on 2026-12-15 he played a whole session and nothing was recorded, because Claude had started the server from its own shell. A wasted test, and he was
very frustrated. The cause is fixed since 2.4.1 (the server no longer keeps a pipe it was handed), but a server started by Claude can still end with Claude.

**When he asks Claude to start it** (done 2026-12-25, worked): close the normal server with `CloseMainWindow()`, then `Start-Process explorer.exe '"<path of the test exe>"'`,
never the exe directly. Explorer is then its parent, so it survives closing Claude and writes its log. The test server has no adb: Wi-Fi and USB tethering only.

**Don't ask him to play on a signal (2027-01-01):** F1 takes his whole laptop, he can't start it when Claude says so. The test server records every play by itself (PLAY lines every 5 s in
`connection-record.log`); he plays half an hour or more when he wants, tells Claude when the phone is on the cable, then `python tools/phone-tests/play-report.py <minutes>` adds the phone's side (left/right). Run nothing during his play.

**How to apply:** the normal server never writes a log since 2.4.1 (owner's rule), so a test with the normal server records nothing by design.
Related: [[project-pc-server]], [[project-wireless-latency-research]].

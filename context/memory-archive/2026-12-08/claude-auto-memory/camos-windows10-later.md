---
name: camos-windows10-later
description: CamOS on Windows 10 is deferred (owner 2026-12-02); planned approach = DirectShow camera + one smart installer
metadata:
  node_type: memory
  type: project
  originSessionId: 70cec85c-853c-4ebf-a6ac-4ad996188973
  modified: 2026-12-02T08:57:03.794Z
---

CamOS's "CamOS Camera" needs Windows 11 (MFCreateVirtualCamera). On 2026-12-02 the owner said "leave it for now, we will build windows 10 version later".

The plan agreed in principle, if he picks it up again:
- Windows 10 camera = a DirectShow source filter (an MIT-licensed library such as softcam), fed by the PC server; works in Zoom, Meet/Chrome/Edge, Teams, OBS, Discord, not the built-in Windows Camera app.
- My recommendation: ONE installer that detects the Windows version (no question on the website). His own idea was a "Are you on Windows 10?" prompt with two downloads; alternative offered: website auto-detects via Chrome/Edge client hints and asks only when unsure. He has not chosen yet.
- Test by forcing the DirectShow camera on his Windows 11 PC; a real Windows 10 check needs a Win10 PC or a VM (ask first: VMs load his laptop, see [[feedback-dont-load-his-laptop]]).

**Why:** Windows 10 users would otherwise see no camera and leave bad reviews.
**How to apply:** until it is built, store listing / website / guides must say "Windows 11" for CamOS.

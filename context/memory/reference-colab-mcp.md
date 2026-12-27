---
name: reference-colab-mcp
description: "Google Colab connector (official colab-mcp) installed 2026-12-27 for rendering on Google's cards; owner has Google AI Pro = 200 compute units; L4 is the card for Blender, not A100; not yet connected or timed"
metadata:
  type: reference
  updated: 2026-12-27
---

**Installed (owner said yes, 2026-12-27):** Google's `colab-mcp` (commit b9ab389) in `D:\AKHIL\tools\colab-mcp` with its own Python 3.13;
registered as `colab-mcp`, user scope. Handshake tested. Its tool `open_colab_browser_connection` appears only in a NEW
session; it opens a Colab page in the default browser, he must be signed in there and keep the page open. The other tools
appear only after that. `uvx` as in Google's README fails here (uv's Python folder under AppData), so don't switch to it.

**Allowance:** Google's help page: AI Pro members get 200 compute units (monthly per other sites). User-reported use: L4 1.7-1.9 an
hour (about 105-118 h), A100 5.4-7.5, some say 12-15. No card is guaranteed. His own balance is not checked yet.

**For Blender: L4** (24 GB, ray-tracing cores); the A100 has none. Ours to beat: wide 4K about 22 s a frame (13-15 h),
tall 4.3 s (2 h 50). L4 speed is NOT measured. Before a full render: time the same frame there.
**To move a video there:** `day.py` has fixed `E:/` paths (PH), 873 MB of room assets plus the monitor pictures; save frames to
Google Drive as they finish, render in parts, because Colab can disconnect. See [[project-anekbit-studio-video-editing]].

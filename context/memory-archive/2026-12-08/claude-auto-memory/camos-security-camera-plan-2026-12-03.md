---
name: camos-security-camera-plan-2026-12-03
description: "CamOS becomes a phone-only security camera too (owner 2026-12-03): parts 1+2 approved, remote viewing parked; storage + premium decisions"
metadata:
  node_type: memory
  type: project
  originSessionId: 4f7f8290-4dbb-4446-8a8d-67862d99143e
  modified: 2026-12-03T06:36:36.729Z
---

Owner, 2026-12-03 ("the PC panel looks childish… CamOS should work as a CC camera independent of the PC server"):

Approved, in this order:
1. Settings cleanup on the phone (10 pages → about 5, rare options under "Advanced") + a professional PC panel
   (segmented controls / switches instead of orange pills; orange only for the selected value and main buttons).
2. Phone-only security camera: a "Security camera" mode in CamOS; motion detection + clips (with pre-roll) on the
   phone itself; storage = Phone (default, in the gallery) / PC (needs OSapp Server) / Automatic (PC when reachable,
   else phone); whenever the PC is reachable it can watch live.

Decisions:
- Phone storage full: the CUSTOMER chooses — "delete oldest CamOS clips" or "pause recording" (he wants both offered).
- Premium = same as the PC: recording by hand free; motion recording + alerts Premium.
- Part 3 (watching from a second phone over the internet: WebRTC P2P via our server's signaling, paid TURN relay
  fallback ~₹1–3 per 30-min session, Premium) is PARKED ("only 1 and 2 for now").

Status: parts 1 and 2 built. Part 2 = CamOS 1.1.0 (code 110) + OSapp Server 2.2.8, commit 72d5ab4, 2026-12-03.
The PC records for the phone only when the phone's store is pc/auto (phoneState.cctv). Not yet tested on a real
device: the tab was mid OS flash. The 2.2.8 PC release is not registered in the Releases panel yet.

**Why:** many users have only an old spare phone and no PC on all the time.
**How to apply:** keep the visible streaming notification (no hidden camera); test on a weak phone (his Lenovo tab).
Related: [[camos-heat-manager-2026-11-29]], [[feedback-camos-raw-camera-default]], [[camos-windows10-later]].

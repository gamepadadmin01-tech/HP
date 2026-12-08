---
name: feedback-keep-awake-overnight
description: "Before leaving long renders running overnight, request keep-awake — the laptop idle-slept at 04:31 and froze the F1 edit render until noon"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 499176e6-3b38-44b0-921d-7e337d7b96d7
  modified: 2026-10-21T07:04:26.758Z
---

On 2026-10-21 Akhil went to sleep expecting the F1 overtakes edit ready in the morning. Windows idle-slept the laptop
at 04:31 (Kernel-Power 42) mid-render, so nothing progressed until he opened it at 12:24.

**Why:** idle sleep pauses every background job; it looks like "the edit isn't ready" with no error.

**How to apply:** before any long unattended job (renders, builds, downloads) call `request_keep_awake` with
`until: "session_idle"` first, and tell him the lid must stay open. Related: [[feedback-dont-load-his-laptop]].

---
name: feedback-dont-load-his-laptop
description: "Don't run CPU-heavy tests, spin-loop benchmarks, virtual-device probes or long builds on Akhil's laptop without asking; he works on it while Claude runs"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 8358abff-4eac-40c4-af08-8945f6e712ce
  modified: 2026-10-06T07:21:33.901Z
---

On 2026-10-06 Akhil said "you are totally interfering with my laptop while testing, I can't do my work".
Claude had run spin-loop timing probes (cores pegged), created a temporary ViGEm virtual gamepad,
and re-run a finished test in the background for several minutes.

**Why:** the dev PC is also his daily-work laptop (i5-12450HX). Busy-wait benchmarks, virtual
controllers and multi-minute builds make it laggy and can steal his input.

**How to apply:** before any benchmark, probe, virtual-device test or long build, say what it will do
and how long it takes, and get a yes. Prefer short runs, never spin-wait loops, and never leave a
background run going. Kill everything that was started when the test ends. Research that can be done
by reading and writing files needs no permission. Related: [[gamepados-final-update-1-4-6]].

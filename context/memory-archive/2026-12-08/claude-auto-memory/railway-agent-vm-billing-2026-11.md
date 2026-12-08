---
name: railway-agent-vm-billing-2026-11
description: "Railway bill $5.69 (2026-11-02) was mostly a leftover Railway Agent VM ($3.86); real backend usage projects only ~$3/month, so the Hobby bill is a flat $5 once the VM is gone"
metadata:
  node_type: memory
  type: project
  originSessionId: c4b4e104-150f-4b04-a2b0-af0bb67f7898
  modified: 2026-11-02T13:33:25.937Z
---

On 2026-11-02 Akhil's Railway bill read $5.69 (forecast $6.83). Of that, VM CPU + VM Memory = $3.86, from the Railway **Agent** chat "resilient-generosity" (used ~10 days earlier for a redeploy during [[railway-incident-rotate-secrets-2026-10]]). VM pricing is 5x normal memory. The real backend (one service) projects ~$2.97/month (memory $2.28, egress $0.67).

**Why:** Hobby includes $5 usage, so with the VM gone the bill is a flat $5.00 and further optimising (moving /downloads off Railway, trimming memory) saves $0 until usage nears $5.

**How to apply:** Do not suggest backend cost optimisation as a priority. If the bill rises again, check Settings > Usage for VM lines first (Railway Agent panel left open or chat not deleted). Cheapest later move if usage grows: serve APK/installer downloads from GitHub Releases instead of /downloads on Railway.

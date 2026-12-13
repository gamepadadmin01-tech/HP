---
name: feedback-check-query-cost
description: Owner rule (2026-12-13) — every backend/database change must be checked for query count, sequential round trips and page speed before and after; slow pages get investigated, not guessed at
metadata:
  type: feedback
---

When I change the backend or database, I check what it costs the pages the owner uses (analytics, portal, app-config) and I never leave a slower page behind.

**Why:** On 2026-12-13 the owner said the analytics page had become "very very slow" after my database work and told me to check queries like that every time. The cause was structural: `analyticsData` made 3 database reads one after another (users, appSeen, then Device which I added = 4). Each read is a round trip through the Supabase pooler (0.25 s good day, 1–2 s bad day), so sequential reads multiply it. The database itself was fast (scan of 3.8k rows = 4 ms); the time was round trips.

**How to apply:**
- Count database round trips of any page I touch; reads that don't depend on each other go in ONE `Promise.all` (analytics.js has the pattern, with a `soft()` helper so a missing table gives zeros).
- Never add an `await prisma…` on its own line inside a hot or page-building function without asking "can this ride in the existing batch?".
- Before and after a deploy, read Railway `http-response-time` for the route (path filter, `hoursBack` 48–168) and compare p50/p90; Supabase `execute_sql` with `explain (analyze)` shows whether the database or the round trip is slow.
- The analytics route now has a 30 s cache per range and logs `[analytics] slow database reads: N ms` when reads take over 1.5 s: search the Railway logs for `analytics` to see it.
- Server-wide baseline (7 days): p50 ≈ 130 ms, p90 0.5–1.5 s, p99 2–3 s, rare 30 s outliers since Dec 6 (not from my changes). Analytics page baseline before the problem: 1.1–1.5 s.
- Related: [[project-website-and-backend]]

---
name: project-signup-drop-2026-12-31
description: Sign-ups fell from about 19 to 0-6 a day when 2.2.0 went live; cause is the removed "Sign in and join the beta" pop-up of 2.1.3 (3 days unlimited), not a fault; sales per new phone hardly depend on it
metadata:
  type: project
  updated: 2026-12-31
---

Owner's question 31 Dec 2026. Read-only totals from Supabase + Railway request log (UTC days):

| Period | New phones | Sign-ups | Buyers |
|---|---|---|---|
| 20 Nov - 4 Dec, before the pop-up | 1,074 | 83 (7.7%) | 17 (1.6%) |
| 9 - 28 Dec, 2.1.3 with the pop-up | 2,190 | 380 (17.4%) | 40 (1.8%) |
| 29 Dec / 30 Dec, 2.2.0 | 103 / about 70 | 6 / 0 | 2 / 0 |

2.1.3 (Play) showed it 1.6 s after the first start with a big "Sign in" button; removed with the tester kit in code 81 (his decision).
Sign-in itself works (server log has no errors, people signed in on 29 and 31 Dec). 0 on 30 Dec is lower than the old 5-6 a day: keep watching.

**How to apply:** a new sign-in invitation needs an honest reward; which one is his decision (asked 31 Dec: a card after the first game, 1 day unlimited once).
Not in the crash-fix version. See [[project-who-buys-2026-12-28]], [[project-crash-samsung-touch-window]].

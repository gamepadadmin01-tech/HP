---
name: reference-playtime-clock
description: "How free players' play time is counted (phone + server), the faults found and fixed on 24 Dec 2026 (yesterday charged again, lock after an ad, unlimited sessions cut), the rule that old app versions keep getting the old answers, the leftovers, and the simulator to run before any change"
metadata:
  type: reference
  updated: 2026-12-24
---

**How it works:** the phone counts (`controller-ui/src/app/store/playtime.ts`, saved as `gp_playtime`) and so does the server
(`website/backend/billing/playtime.js`); the larger count is charged. The day changes 04:00 India. Time comes from a bank that never expires: 20 minutes once
as a welcome, 30 per ad. Google Play ads: Google tells our server, the phone holds the 30 minutes until then.

**Found 2026-12-24 (all in code 86, 24 checks in `playtime-clock.test.mjs`; the live 2.1.3 fails 20):**
- The phone brought yesterday's count along into a new day: charged again (45 players, about 70 hours since September) or locked with time left.
- Locked for good under "+30 minutes added" when Google's call came later than the phone's question (only in 2.2.0 before 86).
- A session that ran out was never opened again; play begun without internet was never reported; a second account paid for the first one's play.
- A pass that ends during play started no countdown, so no 15/10/5 minute warning. A late answer lifted the lock for a minute.
- Server: sessions of unlimited plans were cut after 90 s (1,090 in 30 days), so the play times shown for Lifetime players were far too low.

**Rule: old app versions must keep getting the answers they always got.** The phone names the day (`day`) from 2.2.0; only then the server compares days and
says "session gone". My first server version helped nobody on 2.1.3: it locked them out or charged a third more. 2.1.3 players are helped only by updating.

**Unlimited play is not in `UsageLedger` any more** (website 54961c3): how long they play is in `PlaySession`; `tools/player-check.sql` reads it there.

**Left, rare:** an ad Google never confirms (that day's next ad then pays); two lost answers in a row right at a lock; a Unity claim lost when the app is killed
or offline over 7 minutes right after the ad; the "out of time" screen left open over 04:00 stays until reopened; no second round of warnings after an ad the
same day.

**Before any change:** `node projects/gamepados/tools/playtime-sim.mjs` (random players against the real server code; its header lists the known answers), also with
2.1.3's files and with the live server's code.
Related: [[project-payments-and-plans]], [[project-ads-setup]], [[project-website-and-backend]].

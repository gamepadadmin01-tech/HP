-- Player check (owner, 2026-12-24): how many click install, how many really play. Last 7 full days (UTC).
-- Read-only, a few small tables, stops itself after 5 s. Run by hand on the live database, never from a page or a timer.
--
-- What the numbers mean
--   clicks            different people who used a download button on our website (Play Store installs made inside Google Play are not in here)
--   new_phones        phones that opened the app for the first time (this is what a Play install looks like to us; installed but
--                     never opened is only in Play Console). A reinstall counts as a new phone
--   came_back         of the phones that were new in the 7 days BEFORE, how many opened the app again on another day within 7 days
--   signed_in_*       longest single stretch with the controller open, from the time ledger. PlaySession.lastBilledAt is NOT usable
--                     for this: a normal stop does not move it, so it undercounts.
--                     Unlimited plans are not in the ledger once website 54961c3 is live: their time comes from the session itself
--                     (before that, the server cut every session of theirs after 90 seconds, so their numbers were far too low)
--   length_unknown    unlimited players under 5 minutes with a session the server closed as expired: the controller was still open.
--                     The real 5-minute number lies between signed_in_5_min and signed_in_5_min + length_unknown. About 0 once
--                     that fix has been live for 7 days
--   guests_ad         guests who watched an ad to the end for more time. Guests leave no other trace of playing, so a guest who
--                     stops inside the first free minutes is invisible
--   pcs_started       PCs whose PC server started. Up to 2.3.0 a PC is known by its internet address, so one PC can count twice;
--                     exact from 2.4.0 on
-- Nothing here knows whether a phone was really connected to a PC: the app counts time whenever the controller is open.
begin read only; set local statement_timeout = '5s';
with w as (select (now() at time zone 'utc')::date - 7 a, (now() at time zone 'utc')::date b),
gp as (select "deviceHash" h, "firstSeen"::date f, channel, "versionCode" vc from "Device", w where app = 'gamepados' and "firstSeen" >= w.a - 7 and "firstSeen" < w.b),
seen as (select "deviceHash" h, day::date d from "AppSeen", w where app = 'gamepados' and day >= (w.a - 7)::text and day < w.b::text),
active as (select h, count(*) days from seen, w where d >= w.a group by h),
back as (select distinct gp.h from gp join seen on seen.h = gp.h and seen.d > gp.f and seen.d <= gp.f + 7, w where gp.f < w.a),
stretch as (select "userId" u, "sessionId" sid, sum("secondsDelta") s from "UsageLedger", w
            where "createdAt" >= w.a and "createdAt" < w.b and reason in ('heartbeat', 'close', 'reap') and "secondsDelta" > 0 group by 1, 2
            union all select "userId", id, extract(epoch from (case when state = 'CLOSED' then "closedAt" else "lastBilledAt" end) - "startedAt")::int from "PlaySession", w
            where unlimited and app = 'gamepados' and "startedAt" >= w.a and "startedAt" < w.b),
ply as (select u, max(s) longest from stretch group by u)
select json_build_object(
  'days', (select a || ' to ' || (b - 1) from w),
  'clicks', (select json_object_agg(asset, n) from (select asset, count(distinct "ipHash") n from "Download", w where kind = 'install' and "createdAt" >= w.a and "createdAt" < w.b group by 1) x),
  'new_phones', (select count(*) from gp, w where f >= w.a),
  'new_phones_play_store', (select count(*) from gp, w where f >= w.a and channel = 'playstore'),
  'new_phones_without_version', (select count(*) from gp, w where f >= w.a and vc is null),
  'phones_opened', (select count(*) from active),
  'phones_opened_2_days_or_more', (select count(*) from active where days >= 2),
  'new_phones_week_before', (select count(*) from gp, w where f < w.a),
  'came_back', (select count(*) from back),
  'signed_in_opened_controller', (select count(*) from ply),
  'signed_in_5_min', (select count(*) from ply where longest >= 300),
  'signed_in_30_min', (select count(*) from ply where longest >= 1800),
  'length_unknown', (select count(*) from ply where longest < 300 and u in (select "userId" from "PlaySession", w
                     where unlimited and app = 'gamepados' and "closeReason" = 'lease expired' and "startedAt" >= w.a and "startedAt" < w.b)),
  'guests_ad', (select count(distinct "deviceHash") from "AdOutcome", w where app = 'gamepados' and result = 'rewarded' and "userId" is null and "createdAt" >= w.a and "createdAt" < w.b),
  'pcs_started', (select count(*) from "PcInstall", w where "lastSeen" >= w.a and not (version = '2.4.1' and "firstSeen" between '2026-12-23 14:01' and '2026-12-23 14:04'))
) as player_check;

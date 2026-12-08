---
name: reference-tester-accounts-list
description: "The owner's tester/family/owner account list for excluding from user/revenue queries lives in keys/user-data/tester-accounts.sql (private)"
metadata:
  node_type: memory
  type: reference
  originSessionId: a99eb014-70f5-4444-b3d8-25648360e2b8
  modified: 2026-11-19T18:24:39.275Z
---

Saved 2026-11-19 at the owner's request: `D:\AKHIL\HP\keys\user-data\tester-accounts.sql` holds a `WITH testers(email)`
block (23 tester, family and owner emails) plus two ready queries: real paying Lifetime users (PLAY + RAZORPAY only,
no MANUAL/PROMO) and the count per payment method. Always exclude these accounts when counting real users or revenue.
Google Play tester purchases are also marked in `Entitlement.meta` as `"test":true` (billing/routes.googleplay.js) —
filter them too. The file is personal data: never commit, upload, or copy emails out of it (keys/ is git-ignored).
The owner runs queries in Railway's database query tab.

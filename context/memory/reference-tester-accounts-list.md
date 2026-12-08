---
name: reference-tester-accounts-list
description: "The tester/family/owner account list for excluding from user and revenue queries is keys/user-data/tester-accounts.sql (private; never copy emails out)"
metadata:
  type: reference
  updated: 2026-12-08
---

> Kept from the older note `reference-tester-accounts-list.md` (archive: `context/memory-archive/2026-12-08/claude-auto-memory/reference-tester-accounts-list.md`). Its dates and version numbers are from when it was written - check the code before relying on them.

Saved 2026-11-19 at the owner's request: `D:\AKHIL\HP\keys\user-data\tester-accounts.sql` holds a `WITH testers(email)`
block (23 tester, family and owner emails) plus two ready queries: real paying Lifetime users (PLAY + RAZORPAY only,
no MANUAL/PROMO) and the count per payment method. Always exclude these accounts when counting real users or revenue.
Google Play tester purchases are also marked in `Entitlement.meta` as `"test":true` (billing/routes.googleplay.js) —
filter them too. The file is personal data: never commit, upload, or copy emails out of it (keys/ is git-ignored).
The owner runs queries in Railway's database query tab.

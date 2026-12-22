---
name: project-tester-program-2026-12
description: "The Dec 2026 tester program (GamepadOS Play build 2.1.3 + CamOS closed test): Play email for guests, Activate = 3 days unlimited once (until 31 Dec), CamOS Premium for Added testers, 3-button notifications, testers page/portal"
metadata:
  type: project
  updated: 2026-12-09
---

**CamOS only. New apps use [[project-app-kit]] instead; the GamepadOS screens were removed in 2.2.0 code 81, and CamOS takes no new testers (owner, 2026-12-22).**

**Why:** Google Play's closed test for CamOS (new personal account rule: testers for 14 days) and more engaged GamepadOS
users. Built 2026-12-06/07.

**App (GamepadOS 2.1.3, Google Play build only — HP f47ee9b):** tester invitation at sign-in; guests confirm their Gmail
(Play email); **Activate** card = 72 h unlimited play, once per account; "Tester status" button under Rate/Feedback;
first rating card on Play after 20 minutes of total play; notifications can carry up to **3 buttons** (new "testers"
button kind); 51 new strings in all 19 languages. Fix 82d12eb: the app tolerates an older server's `/api/testers/me`
(no offer/stage) — it used to blank the screen for signed-in players.

**Server/portal/website (website 0d6de88, 312dbff, privacy 4ab0ab2 — pushed 2026-12-08):** guests + Play email,
Activate (3 days unlimited, once, until 31 Dec 2026), **CamOS Premium free for Added testers until 31 December**; portal
Testers section (counts, Play email, source, import); notification editor with up to 3 buttons; `gamepad.space/testers`
page with guest join, status and Activate; CamOS card on the account page; privacy policy has a tester section.

**CamOS sign-in lock (2026-12-09, owner idea):** CamOS 1.1.3+ calls `/api/billing/me?app=camos` → `TesterRequest.camosSignedInAt`.
Portal switch (Setting `testersNeedCamos`, default Off): On = `/api/testers/activate` answers `needcamos` until that stamp
exists; already-activated people unaffected.
**Auto-approve (2026-12-09, website commit after 3aa1dd6):** the same CamOS sign-in marks a WAITING request Added (+ links a
guest's row to the account, audit `testers.autoapprove`). Setting `testersAutoApprove`, On by default (portal switch).
Never creates a row for someone who didn't ask. Play's tester list is still manual unless it becomes a self-join Google Group. GamepadOS shows the server's English message; the testers page explains it.

**Remind button (owner, 2026-12-12):** mails only Added testers with no CamOS sign-in (`camosSignedInAt` empty), 3 days not
started, no live LIFETIME entitlement (any source, matched by account id or email), never reminded. The portal list shows a
"💎 Lifetime" pill. Website commit 6cbfb04 — owner pushes (website repo).

**Excluding testers from numbers:** see [[reference-tester-accounts-list]].

Related: [[project-camos-status]], [[project-gamepados-status]].

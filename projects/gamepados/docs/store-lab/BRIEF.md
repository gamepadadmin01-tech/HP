# Anekbit Store: developer console, verification, safety check and review

Brief from the owner (Akhil, Anekbit Labs), 30 December 2026. You are ChatGPT/Codex, working on his PC.
He is not a programmer. Talk to him in plain English, short, one new term at a time.

## 1. What he wants, in one paragraph

Today gamepad.space is a store with only our own apps (GamepadOS, CamOS, Loopi, OSapp Server), and `/staff` is our private
admin portal. He wants the same thing Google has with Google Play and Play Console: **other developers sign up, prove who
they are, move up level by level, list their app, our system checks the file for safety, the owner approves it, and only then
it appears in the store.** A subscription for developers pays for it. People who visit the store get every detail they need to
decide whether to trust an app.

## 2. Hard rules. Breaking one of these is worse than not finishing

1. Work only in `D:\AKHIL\HP\projects\anekbit-store-lab`. It is a separate copy made for this job, on branch `anekbit-store`,
   with no GitHub remote. **Never edit `D:\AKHIL\HP\projects\gamepados\website`.** That is the live site.
2. Never push, never add a remote, never deploy, never change Railway, Vercel, Supabase, Cloudflare, Razorpay or Google settings.
3. Never connect to the live database, and never copy `.env` files, keys or customer data into this folder. Never read `D:\AKHIL\HP\keys`.
   Use a local throwaway Postgres that lives inside this folder (this PC has no Docker and no Postgres; an npm package that brings
   its own Postgres is fine). Fill it with invented people and apps.
4. Everything that would talk to an outside service (ID check, malware scanner, payments, email, SMS, storage) goes behind a small
   adapter with a **fake version for the lab**. Do not sign up for services, accept terms or spend money. List what must be bought.
5. The existing site, portal, app APIs, payments and downloads must keep working exactly as now. All existing tests must stay green.
   Database changes only add tables or optional columns. Nothing is renamed or removed.
6. Commit in small steps as the existing git user. No `Co-Authored-By` lines. His name must not appear in public pages or mails.
7. Ask before deleting files you did not create.

## 3. Read first

- `VERSIONS.md`, `frontend/STYLEGUIDE.md`, `frontend/store/apps.mjs`, `frontend/scripts/build-store.mjs`, `frontend/css/store.css`
- `backend/server.js` (Express), `backend/prisma/schema.prisma` (Postgres), `backend/portal/`, `backend/portalApps.js`, `backend/staff.js`
  (roles: owner, co-owner, agent), `backend/auth.js`, `backend/sessionToken.js`, `backend/appList.js`, `backend/releaseAssets.js`,
  `backend/storeFeed.js`, `backend/cdnDownload.js` (Cloudflare R2), `backend/privateApks.js`, `backend/billing/`
- Tests are plain Node files (`node x.test.js`), listed in `backend/package.json`. Follow that style.

What hurts today: a new app needs code in several files, and a new version needs a website push, because the portal only knows files in
`backend/downloads`. In the new design **adding an app or a version needs no code and no push**: the database says what exists, private
storage holds the uploaded file, and public R2 holds only approved files.

## 4. Three places, kept apart

| Place | Who | What |
|---|---|---|
| **Store** (public site) | everyone | find, judge, download and report apps |
| **Console** (`/console`, new) | developers | sign up, verify, list apps, upload versions, see results and numbers of **their own** apps |
| **Portal** (`/staff`, exists) | owner and staff | new pages: Developers, Review queue, Safety reports, Reports from users |

A developer must never reach a portal page, another developer's data, or our users, payments and tickets. Use separate accounts, sessions and
routes for developers. Every console query is limited to the signed-in developer on the server, not in the page.

## 5. Levels: show only what the person needs now

The server decides the level. The page shows the current step, why it is needed, and what it opens. Locked things are not shown as a
wall of grey buttons. Going to a locked address by hand is refused by the server too.

| Level | To reach it | What it opens |
|---|---|---|
| 0 Visitor | nothing | read how listing works, the rules and the prices |
| 1 Account | confirmed email, a human check (privacy-friendly, such as Turnstile), strong password or Google sign-in | console home, own profile |
| 2 Profile | person or company, public developer name, country, contact email, phone confirmed, website if any, developer agreement accepted (store which version and when) | save app drafts, no upload |
| 3 Verified | identity check passed (section 6) | choose a plan, upload files for testing |
| 4 Ready | plan active, two-step sign-in on, the app's listing complete | send the app for review |
| 5 Published | first app passed the safety check **and** the owner approved it | public page, updates, statistics |
| 6 Trusted | time without problems, set by the owner | faster review. Never skips the safety check |

Verification comes **before** payment, so nobody pays and is then refused. Levels can go down (expired plan, failed re-check, strikes, suspension).
Say clearly what happens to a published app in each case. The owner can always see why somebody has a level, and change it with a written reason.

## 6. Are developers real people?

- Person: legal name, date of birth (18 or older), country, address, government ID checked together with a live selfie. Company: registered name, number, address,
  and the person who acts for it.
- **We never store ID pictures or ID numbers.** A specialised ID provider does the check. We keep only: passed or failed, provider reference, date, country, whether the
  name matches. In the lab: a fake provider with pass, fail, unclear and timeout.
- **Android developer verification:** Google requires that apps installed on certified Android phones come from registered, verified developers, also outside Google Play.
  It is rolling out worldwide in 2027, and Google's page for app distributors names 1 March 2027 as the target date. Read the current pages first:
  https://developer.android.com/developer-verification and https://developer.android.com/developer-verification/guides/distributor-resources
  Ask each developer for this, per package name, and explain it simply. Find out what a store like ours must do, and write it down for the owner.
- One person, one developer account: warn the owner about the same phone, payment method, signing certificate or device across accounts. Warn only; a person decides.
- Collect only what is needed, say why next to every field, and offer export and deletion. Write down which laws need a lawyer's look (India's data protection law and
  intermediary rules, tax on subscriptions, EU trader rules). Do not give legal conclusions.

## 7. Listing an app: every detail

Name, short line, full description, category, language, icon, screenshots, optional video, contact and support address, privacy policy link, price (free only at first),
ads yes/no, age group, countries, what data it collects, shares and why, account deletion link, **a reason for every sensitive permission**, test login for reviewers,
proof of rights for names and content, release notes. Save drafts as they type. Show what is missing as a short checklist.

## 8. Safety checker for APK files (only the owner and staff see the full report)

Upload goes to **private quarantine storage**. No public link exists until approval. Check in the background, in a separate process with time, memory and disk limits and without
network. **Never install or run the APK.** Treat it as hostile: broken archives, zip bombs, path tricks, huge manifests.

1. **File:** size, SHA-256, valid archive, really an APK, same file seen before (also from another developer).
2. **Signature:** valid modern signature, not a debug key, same certificate as this app's earlier versions. A changed certificate is a stop.
3. **Identity:** package name free and owned by this developer, not one of ours, version code higher than before. Name, icon or package that imitates a known app or bank.
4. **Permissions:** list all, mark dangerous ones (SMS, calls, Accessibility, screen overlay, install other apps, device admin, all files, background location), compare with
   the reasons given and with the previous version.
5. **Inside:** target Android version, debuggable, exported components, unencrypted traffic, code loaded from the internet, packed or hidden code, native libraries, known SDKs,
   addresses found in the file, secrets left in the app.
6. **Malware scan:** adapter for a real engine. Lab: fake engine plus the harmless EICAR test text. ClamAV may be offered as a free basic engine. **Do not use the free VirusTotal API:
   its terms forbid commercial use.** Compare paid options in a table for the owner.
7. **Difference to the last version** in plain words: "asks for the microphone now, did not before".

Result: **green** (nothing found), **yellow** (a person must look) or **red** (blocked). Each finding has: what, where, why it matters in simple words, how sure we are.
Never write "safe" or "100 % safe"; write "no known problems found". A scanner that failed or timed out is never green. The developer sees only what they must repair, not how
detection works. Public users see nothing before approval, and no warning about files in review. Scan published files again regularly; a new red finding warns the owner at once and
the owner can hide the app with one press.

## 9. Review by the owner

Queue with oldest first. One page per submission: safety report, listing, permissions with reasons, developer's level and history, difference to the last version, checklist for a test on a real phone.
Buttons: **Approve, Ask for changes, Reject, Suspend developer.** A reason is required and is sent to the developer in friendly words. Approve needs the owner to confirm again (the same idea as today's
release key). What is published is exactly the checked file (compare SHA-256), copied to public R2. Everything goes into the history. Also: go back to the previous version, appeal, strikes.
Nothing is ever published automatically.

## 10. What store visitors see

A page per app, made from the database, in the look of the existing store and good for search engines: developer name with a "Verified developer" mark (say what it means), version, size, date, Android version,
permissions in simple words, what data it collects, privacy policy, contact, what's new, SHA-256, **Report this app**. A page per developer. Clear mark that an app comes from another developer and not from
Anekbit Labs. Our own four apps keep their addresses, pages and buttons. Ratings come later; leave room for them, but do not build them now.

## 11. Subscription

Assumption: **developers** pay to list; people who download pay nothing. Plans, prices, limits (number of apps, uploads per month, file size) and a possible free start are settings the owner fills in. Do not choose prices.
Handle: active, failed payment with a few days of grace, cancelled, refunded. In the lab: fake payments only; study `backend/billing/` for the existing Razorpay rules. Never touch the existing plans (The Pack, Lifetime).
Selling apps through us is not part of this job. Write down what it would need.

## 12. Security you must prove with tests

Developer A cannot read, change, guess or download anything of developer B. A developer cannot reach `/staff` routes. Level checks happen on the server. Unapproved files have no public address. Approving needs the owner.
Descriptions cannot carry scripts. Pictures are re-encoded. Upload links are short-lived and limited in size and type. Limits on sign-up, sign-in, codes and uploads. Two-step sign-in. No personal data in logs. History cannot be edited.

## 13. Look

Follow `STYLEGUIDE.md`: warm dark, one orange accent, no blur, calm motion. The console should feel like the store, not like a spreadsheet: one clear next step on every page, works on a phone, keyboard and screen reader friendly.
He once rejected a whole redesign, so **show one page first** and wait for his opinion.

## 14. Order of work. Stop after every phase and wait for his "go on"

- **Phase 0, plan and pictures (no backend yet):** `docs/store/PLAN.md` (one page, simple words), a drawing of the flow, the new tables, the list of questions for him, the list of services with costs to be checked by him, and
  clickable pages with invented data: first only the console home for a new developer. After his OK: the level steps, the app form, the review page and the public app page.
- **Phase 1:** developer accounts, levels, profile, fake ID check, the Developers page in the portal.
- **Phase 2:** app drafts, listing form, checklist.
- **Phase 3:** private upload, safety checker, report. Include a set of small test files: good, broken, debug-signed, changed certificate, many permissions, EICAR.
- **Phase 4:** review, publish, store pages from the database, reports, suspend, going back.
- **Phase 5:** subscription with fake payments, limits, grace period.
- **Phase 6:** security round (try to break it yourself), speed, phone sizes, `docs/store/HANDOVER.md`.

After each phase: run all tests, start the local preview, open it yourself and check it, commit, then tell him in a few lines what he can try, where to click, and what is fake or not finished. Never say something works if you did not try it.

## 15. Questions he should answer in phase 0 (give your suggestion with each)

1. Anyone may sign up, or only invited people at first? (Suggestion: invited first.)
2. Which countries first? (Suggestion: India first.)
3. Android only at the start? (Suggestion: yes.)
4. What do developers pay, and is the first app free to list?
5. Which kinds of apps are never allowed (gambling, adult, loans, spying, copies)?
6. How long do people keep a published app when the plan ends?
7. Who answers the reports from users, and within which time?

## 16. Finished means

A new person can go from sign-up to a published app in the lab with all fake services, every level stops them when it should, a bad file never gets a public address, the owner understands each report without technical knowledge, all old and new
tests pass, and `HANDOVER.md` lists: new tables, new settings, services to buy, what is still fake, risks, and the exact steps to bring it to the live site. **Claude reviews it and moves it to the live site after the owner says yes. You never do.**

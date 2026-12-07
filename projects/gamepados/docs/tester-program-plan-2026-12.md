# Tester program + app polish: build plan (written 2026-12-07)

Status: PLAN ONLY. Nothing is built. Build starts when Akhil says "go".

## 1. The rules (all agreed with Akhil)

**Who gets what**

| Person | GamepadOS unlimited playtime | CamOS Premium |
|---|---|---|
| Signed in, not a tester | no | no extra (site-wide free switch stays as it is) |
| Tester, waiting | no | no |
| Tester, Added by Akhil | 3 days (72 h), one time per account, starts when the player taps **Activate** | until 31 December |

- The reward is tied to the account. It works on any build where the player signs in.
- The account's sign-in email must equal the email given for testing. Exception: a non-Gmail account gives a separate Gmail for Play. The reward then goes to the account they are signed in with.
- A guest sees only "request received". To see the real status they sign in with the same email (Google or emailed code). Signing in with a different email is not valid.
- No slot counter. The text says slots are limited. Everyone who asks is accepted. Never mention the 100 Play limit.
- Tester means: installing beta versions of new apps from Anekbit Labs, with Premium features.

**Activate overlay**
- After Added, when the matching account is signed in, the app opens an overlay: "You got 3 days unlimited" with an Activate button and a Later button.
- It returns on every app open until Activate is tapped. Back button = Later. It stops on 31 December.
- The same Activate button is on the website. Same account, same one-time rule.

## 2. First-launch order (Play build only, first launch of the new version)

1. **First launch:** sign-in overlay (signed-out only), then the tester prompt (also for existing signed-in accounts that update).
2. **Second launch:** the existing feature intro and Android notification permission, unchanged.
3. **After the first 20 minutes of play (counted across sessions):** the rate card.
4. **Priority:** if the player is Added and has not activated, the Activate overlay goes first, then the rest on a later open.

## 3. Tester prompt flow

- Signed-in Gmail: "Use this email for testing?" Yes / change.
- Signed-in non-Gmail: "Please give a Google account for testing in Play Store."
- Guest (skipped sign-in): asked for a Gmail, then "confirm the email". The same email is entered again later and gets the same status.
- Declined: the Tester status button shows "Join as a tester" and restarts the flow.
- The prompt explains what a Tester is, and says slots are limited.
- Reinstalling does not restore a guest's status. They enter the email again. A signed-in account restores its status automatically.

## 4. Phase 1: server (website repo, backend)

Work in `projects/gamepados/website/backend`. Use unique anchors. Respect CRLF files. Add tests for each piece, and run the full suite.

- **TesterRequest:** add `playEmail`, `source` (app / web / import), `userId` (linked when the matching account signs in), `activatedAt`. Match emails case-insensitively. A person from the app and the website is one record.
- **Endpoints:**
  - `POST /api/testers/join` (works signed in or as a guest, rate-limited).
  - `GET /api/testers/me` (signed in: waiting / added / activated, Play link, dates).
  - `POST /api/testers/activate` (only when Added and the account matches; sets the 72 h window once).
- **Entitlement:** `/api/billing/me` returns `testerOffer { state: none|available|active|expired, endsAt }`. While active, the account has unlimited playtime on every build.
- **Added mail:** keep the current mail. Add the text about unlimited playtime applying within 1 to 8 hours and the Activate step.
- **Account delete:** include guest tester records by email, and keep `accountPurge` tests green.
- **Notifications:** change the single button into a list of up to 3 buttons, each with a label, an action (open link or open Tester status), a link, and translations. The first button also fills the old fields, so older apps show it. Test the old format still works.

## 5. Phase 2: website and portal (push separate from the app)

- **Portal Testers section:** paste-in import of the first list; the Play email column; source column; counts (waiting / added / activated). Marking Added does not start any clock.
- **Notification editor in the portal:** up to 3 buttons, action dropdown, link, translations.
- **Website:** testers page gets join, status, rewards and the Activate button, with the same wording as the app. Signed-out visitors see only "request received".
- **Account page:** a short CamOS card with tester status, Premium end date, the 3-day end date if active, and the Play link when Added. It links to the testers page.
- The website is pushed by Akhil only, after "push the website".

## 6. Phase 3: app (controller-ui + Android, Play bundle `dist-play`)

Tester screens live only in the Play bundle (`dist-play`). Website and Uptodown get the same version without them. Follow the animation rules in memory: motion.ts presets, animate one layer, request 120 Hz, no backdrop blur, `AnimatePresence` for exit.

- **Sign-in overlay:** themed, smooth in and out, "Sign in" and "Continue as guest". Wording: "Join our testers. Sign in and join the beta. Once you're added, you get 3 days of unlimited playtime and free CamOS Premium until 31 December."
- **Tester prompt and Activate overlay:** as in sections 1 to 3. Text in all 20 languages.
- **Tester status button:** in the Play section, centred below Rate GamepadOS and Submit feedback. It opens with a "tissue from the box" effect (a panel pulled up from the button with a slight stretch, reversing on close), and shows the status and the Play button when Added.
- **Rate and Feedback buttons:** 80% of the visual size. The tap area stays 48 dp with invisible padding.
- **Notification with up to 3 buttons:** equal-width side by side; long labels wrap to two lines; the portal warns about long labels.
- **Plans:** Contact us and Privacy policy side by side, centred at 1/3 and 2/3 of the width, "Support" label stays left.
- **Ads text** under playtime: shown only at 1 hour or more; hidden for unlimited players.
- **Connect to PC:** Auto, Tethering and Debugging switch uses the same sliding animation as Wi-Fi and USB.
- **Settings:** section groups with a slightly lighter fill, like the Plans cards. I'll make two looks for Akhil to choose.
- Before building the sign-in step: read the app's current sign-in flow (Google and emailed code both exist).

## 7. Phase 4: release

- Same version number for Play, website and Uptodown. The Play build has the tester screens.
- Update the privacy policy page with a "Play version only" paragraph (email for testing, guest emails, reward). Akhil updates the Play Data Safety form himself.
- Run `docs/REGRESSION_CHECKLIST.md`. Build both bundles and all flavours as needed. Archive the release with `archive-release.py`. Commit the HP repo and push it with tags.

## 8. Order of work and checks

1. Server and tests, then boot the real server and test the endpoints.
2. Portal and website, check in the browser pane.
3. App screens, test on the phone with test accounts (ask Akhil before heavy builds).
4. Small UI items.
5. Release steps.

**Risks:** the date is tight (31 December end date, Play review time, the 1 to 8 h delay); guests typing other people's emails (accepted; they see only "request received"); large change, so ship server and website first.

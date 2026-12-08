# GamepadOS 2.1.3 (code 76): drafts for you to edit (2026-12-08)

Nothing here has been sent, uploaded or published. These are drafts only.

Facts used (all from the app strings, the privacy page and the server code, not from memory):
- The tester screens exist **only in the Google Play build**. The website and Uptodown downloads do not have them.
- Only testers **we add** get the reward: 3 days of unlimited GamepadOS playtime (starts when they tap Activate, once per account) and free CamOS Premium until 31 December.
- The app itself says "Slots are limited".
- A tester needs the Gmail address they use in the Play Store. Guests can ask to join by typing it twice.

## 1. In-app notification (portal: Notifications)

Limits: the notification text up to 800 characters; each button label up to 30 characters; up to 3 buttons.

**Text (English, 275 characters):**

> Join our testers! Try beta versions of new apps from Anekbit Labs, with Premium features. Testers we add get 3 days of unlimited GamepadOS playtime and free CamOS Premium until 31 December. Slots are limited. Update GamepadOS from Google Play, then tap Tester status to join.

**Buttons:**
1. `Tester status` (kind: testers). It opens the app's tester screen. Apps older than 2.1.3 ignore this button.
2. Optional second button: `Open settings` (kind: settings). One button is enough.

**Settings to pick:** apps = GamepadOS (and CamOS if you want it shown there too); clearable (not pinned); show from the moment it is saved; "Remove at" 31 December so it disappears with the offer. Use the portal's **Translate** button for the other languages (Google translates, you can correct).

Shorter version (173 characters), if you want a smaller card:

> Beta testers wanted! Get 3 days of unlimited GamepadOS and free CamOS Premium until 31 Dec if we add you. Slots are limited. Update from Google Play, then tap Tester status.

## 2. Google Play "What's new" for 2.1.3 (English, limit 500 characters)

```
<en-US>
• Join our testers: try beta apps from Anekbit Labs with Premium features. Testers we add get 3 days of unlimited GamepadOS playtime and free CamOS Premium until 31 December.
• Rate and Feedback buttons are now on the Play tab.
• Neater Settings.
• Settings now tells you why vibration may not work on your phone (battery saver, silent mode) and opens the right page.
• If a screen ever fails, you see Reopen instead of a blank page.
</en-US>
```

(433 characters.) All 20 languages are in `projects/gamepados/marketing/store-listing-2.0/release-notes-2.1.3.txt` (use that file; it also has an `<en-IN>` copy because your default listing language is en-IN).

## 3. The order that avoids confusing people

1. **Push the website repo first** (3 commits: tester program server side, portal and website, privacy policy). The new app's tester screens need the new server routes, and the privacy page must be live before anyone is asked for a Gmail address.
2. Upload the 2.1.3 `.aab` and mapping file to Google Play.
3. **Send the notification only after Google approves and 2.1.3 is live**, because the notification tells people to update and tap a button that older versions do not have.
4. Add testers in Play Console as people ask, and keep within the slot limit you promised.

## 4. Things to decide

- "Slots are limited": how many slots, and what happens when they are full? The app text already says limited, so keep the notification the same.
- Website and Uptodown users cannot join through the app. The notification text says "from Google Play" so they are not misled. If you want them included, they would need the testers page on the website (it exists in the website commits).
- 31 December is close: after that the CamOS Premium part of the offer ends, so remove or edit the notification then.

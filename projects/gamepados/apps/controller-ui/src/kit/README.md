# The app kit

The parts every app of ours shares. Add it once; after that the portal controls everything.

| Part | What people see | Controlled from |
|---|---|---|
| `<TesterCards />` | "Try <new app> before anyone else": join, wait, install | Portal → Apps & tests |
| `useTesterAccess()` | In the NEW app: testers have Premium until the end date | Portal → Apps & tests |
| `<Banners onAction />` | The Home banner strip | Portal → App control |
| `useServer().notes` | The list for `NotificationsBell` | Portal → App control |
| `<KillLock />` | Full-screen "Update this app" for one switched-off version | Portal → Apps & tests |
| `<UpdateCard />` | "Update available", only when Google Play says so | Google Play |
| `goodSession(ms)` | Google's rating card, at a fair moment | pacing in `play.tsx` |

Nothing is drawn when there is nothing to show. Without internet the last answer is used.

## Finding testers for a new app (no code)

1. Portal → **Apps & tests** → **Add an app**: name, short id, Google Play package.
2. Tick **Invite people to test this app**, write one line about it, pick the last day, tick which apps show the invite.
3. When people join: copy their emails into Play Console → Closed testing → Testers, then **Mark added & email link**.
   With a Google Group that anyone may join, this step disappears: people add themselves.

Google Play then needs 12 testers who stay opted in for 14 days in a row.

## Adding the kit to an app

**1. The page.** Once, before the first screen (`src/camos/main.tsx` is the working example):

```tsx
setupKit({
  app: "mynewapp",                       // the short id from the portal
  name: "My New App",
  channel, versionCode, version,         // from the phone side; versionCode 0 = unknown, never switched off
  session: () => ...,                    // { token, userId, email } or null
  onSession: onSessionChange,
  signIn: () => ...,                     // open the app's sign-in screen
  openUrl: (url) => ...,
  lang, t,                               // optional: the app's language and translator
});
```

Then put `<KillLock />` beside the app's root, and `<UpdateCard />`, `<TesterCards />`, `<Banners />` on its Home.
Call `goodSession(ms)` only when the person ends something that went well, never after an error.
Colours come from the app's own `--calm-*` names.

**2. The new app's Premium check:** `const premium = paid || useTesterAccess().premium;`
This also tells the server the tester signed in. (CamOS does not use it: its older tester program already does this.)

**3. The Android side, Google Play build only:**

```kotlin
// build.gradle.kts
sourceSets.getByName("playstore").kotlin.srcDir("<path to>/gamepados/apps/kit-android")
"playstoreImplementation"("com.google.android.play:app-update:2.1.0")
"playstoreImplementation"("com.google.android.play:review:2.0.2")
// before loadUrl
PlayKit.attach(activity, webView)
```

A website build must not include it: give that flavour an empty stand-in, as CamOS does (`StoreKit.kt`).

## Languages

English + 19 languages, shared by every app (`src/kit/i18n`). An app only brings the sentences nobody else has.

| Where | What |
|---|---|
| `kit/i18n/common/*.json` | words of the shared screens: sign in, plans, notifications, errors, ads |
| `<app>/i18n/locales/*.json` | the app's own sentences, English text -> translation |
| `<LanguageList open onPick />` | the "Change language" list for Settings |
| `node i18n-source-scan.test.mjs` | lists every sentence without a translation, for each app |

A new app: copy `src/camos/i18n`, call `startScreenTranslation(document.body)` in its entry, add the list to Settings, and
teach the scan its name (`--app=`). A shared screen imports `kit/i18n`, never `app/i18n`: that pulls all of GamepadOS's
words into the other app. A sentence is in the shared words or in the app's, never in both (the scan checks).
`npm run build`, `build:play`, `build:all` and `build:camos` stop when a sentence has no translation.
An app without any translations yet stays in English and shows no language list (CamOS today).

## Rules

- Never write an app's name inside the kit. It comes from `setupKit` or the server.
- Never ask "do you like the app?" before the rating card. Google forbids it.
- A guest is told only "we have your request", never a status.
- Tests: `node kit-dom.test.mjs` here, `node appTests.test.js` in `website/backend`.

# حلالي (Halalii) — couple game

A question/party game for married couples. One web app that runs as a PWA and is
wrapped by Capacitor into iOS and Android apps (bundle/package id `com.halalii.app`).

## Layout

- `index.html` — the whole game: markup, CSS and JS in one file (~3,400 lines). Almost every change lands here.
- `stats.html` — admin stats page. `privacy.html` — privacy policy (linked from the store listings via GitHub Pages).
- `manifest.json`, `service-worker.js`, `icon-*.png` — PWA files.
- `database.rules.json` — Firebase Realtime Database security rules. Treat changes as security-sensitive: rooms must stay readable/writable only by their `hostId`/`guestId`.
- `scripts/build-www.mjs` — copies the web files into `www/` (the Capacitor `webDir`). When adding a new web file, add it to `FILES` there.
- `scripts/check-web.mjs` — parses every inline `<script>` and the JSON config files (`npm run check`).
- `android/`, `ios/` — native Capacitor projects. `android/upload-key.jks.enc` is the encrypted Play upload key; never touch it.
- `store/` — App Store / Google Play listing text, review notes and screenshots. `fastlane/` — screenshot upload config.
- `IOS.md`, `ANDROID.md` — build/release docs (written in Arabic).

Generated, not committed, never edit: `www/`, `ios/App/App/public/`, `android/app/src/main/assets/public/`.

## Commands

```bash
npm run check          # syntax-check inline JS + JSON (also run by CI and the Claude hooks)
npm run build          # copy web files into www/
npm run android:sync   # build + npx cap sync android
npm run ios:sync       # build + npx cap sync ios (needs a Mac to open/run)
```

There is no bundler, framework or test suite. To try the game, serve the repo root
(e.g. `npx serve .`) and open `index.html`; add `?debug` to show the in-page error bar.

## Code conventions in index.html

- Plain browser JS, no modules or build step. Firebase is loaded from the gstatic CDN (compat SDK 10.12.2) and used as `firebase.auth()` / `firebase.database()`.
- Bilingual: Arabic is the default (RTL), English is optional. Every user-facing string goes through `L('نص عربي', 'English text')`; content objects use `name` + `name_en`. Add both languages for any new text.
- `{أ|ب}` in card text switches by whose turn it is (أ = husband, ب = wife).
- Local storage keys are prefixed `cg_` (`cg_lang`, `cg_theme`, …).
- Comments are written in Arabic; match the surrounding style.
- Google sign-in is hidden inside the native apps (Google blocks it in web views); email and guest sign-in must keep working there.

## Releases

All store builds run from GitHub Actions by hand ("Run workflow"):
`Android app` (signed .aab → GitHub release, and uploaded to the chosen Play track when `PLAY_SERVICE_ACCOUNT_JSON` is set), `iOS app` (→ TestFlight), `iOS screenshots` (fastlane deliver).
`Checks` (`.github/workflows/ci.yml`) runs automatically on PRs: `npm run check` plus an Android debug build.

The service worker cache name (`CACHE_NAME` in `service-worker.js`) is fixed, so bump it
when shipping changes that installed PWA users must pick up.

## Commits

Short imperative sentence describing the user-visible change, e.g.
"Add a show-password button and remember the last email on the sign-in screen".

## Project memory

Context that is not in the code, kept here so a new session does not have to rediscover it.
Store states change outside the repo: treat the dated lines below as a starting point and
confirm the current state (App Store Connect, Play Console, recent commits) before acting on them.
This repo is public, so never write passwords, keys, phone numbers, addresses or personal emails here.

### Working with the owner

- Reply in Arabic (Gulf/Saudi dialect), short and step by step. Code, commits and PRs stay in English.
- The owner works from an iPhone, usually in Safari's desktop mode, and has no Mac or PC. Builds and store
  uploads go through GitHub Actions; for App Store Connect / Play Console, guide them screen by screen from
  their screenshots, and give text to paste inside code blocks.
- App Store Connect rejects emoji in the description and promotional text, so give emoji-free text there.
- Never ask for secrets in chat. Keys live in GitHub Actions secrets, Firebase Secret Manager, or are
  entered by the owner directly in the store consoles.

### Stores (as of 2026-12-13)

- **App Store**: app id `6839286196`, team `6QA3V3PT7U`. 1.0 was submitted on 2026-11-26 and App Review
  asked for more information (answered in `store/REVIEW_NOTES.md`). The website links to the App Store
  listing since 1.0.2. Excluded countries: China mainland and Korea (Korea needs a game rating number).
  Age rating overridden to 18+.
- **Google Play**: package `com.halalii.app`. Closed testing (Alpha track) with PrimeTestLab testers ran
  2026-11-25 to 2026-12-09; next step is Dashboard > Apply for production. Tester report #1 (Xiaomi POCO X3 Pro)
  failed M-01 (phone Back button on the join screen) and M-02 (new game with an empty name); both were
  fixed in #34 and shipped in Android builds 10 and later.
- Store texts and review answers: `store/APPSTORE.md`, `store/LISTING.md`, `store/REVIEW_NOTES.md`.

### Product decisions

- For married couples, 18+. Content is romantic but never explicit; every dare can be skipped.
- No ads: both store listings and privacy answers say so. Adding ads means updating them first.
- Paid features inside the apps must use the stores' own billing (RevenueCat, `functions/` webhook writes
  `subscribers/{uid}/until`, entitlement `premium`). The website's own subscription flow must stay hidden in
  the native apps (`IS_NATIVE`, `applyStoreVisibility()`).
- Data the privacy answers declare: name, email, user id, product interaction, gameplay content (own cards),
  customer support (feedback form). No tracking. Collecting anything new means updating `privacy.html`
  and both stores' privacy forms.
- Arabic is the default language; the app follows the device language and has an EN / عربي switch.
- "Question of the day" (سؤال اليوم): partners link accounts once with an 8-character code (`couples/`, `coupleOf/`);
  answers live in `coupleAnswers/` and the rules hide a partner's answer until you have answered (`coupleDays/` only says who
  answered). Free for everyone, needs a signed-in account; unlinking or deleting the account removes the answers for both.

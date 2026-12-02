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

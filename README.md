# DayRater

Rate your day from 1 to 10 and see how your days go over time. One web app that installs on both iPhone and Android and works offline.

**Open:** https://its333.github.io/DayRater/

## Install
- **iPhone:** open the link in Safari → Share → **Add to Home Screen**.
- **Android:** open the link in Chrome → menu (⋮) → **Install app** (or "Add to Home screen").

It then opens full screen from its own icon, like any app.

## Features
- **Today:** today's date, a big score with a mood word, and a 1–10 picker. Tap to save instantly, tap another to change, "Clear" to undo, or "Leave today blank". The background takes on the rating's color.
- **Missed days:** a "N days need a rating" card; "Catch up" walks through them newest-first (rate, leave blank, or blank all).
- **Graph:** 1W / 1M / 3M / 1Y / All chart (tap or drag to inspect a day; long ranges show a 7-day average), average with change vs the previous period, best day, days rated, and a month calendar colored by rating. Tap any past day to rate / blank / clear it.
- **Settings (gear):** "Show past week on Today" (off by default); Export CSV / Import.

## Your data
Stored only on the phone (browser storage for this site); nothing is sent anywhere. Each phone keeps its own data.
- Home-screen web apps keep their data as long as the icon stays installed. Removing the icon (or clearing Safari/Chrome website data) deletes it, so export now and then.
- **Export** gives `dayrater-YYYY-MM-DD.csv` (`date,rating,status`; rating empty for blank days). Opens in Excel / Google Sheets. On iPhone it opens the share sheet → "Save to Files".
- **Import** reads the same file and merges it in (days in the file replace the same days on the phone). It also accepts CSVs exported by the old native Android app.

## Development
Plain HTML/CSS/JS, no build step. Files: `index.html`, `styles.css`, `app.js` (all logic), `sw.js` (offline cache), `manifest.webmanifest`, `icons/` (PNGs exported from `icons/icon.svg`), `fonts/` (Roboto, Apache 2.0).
- Run locally: `python3 -m http.server 8080` in this folder, open http://localhost:8080.
- GitHub Pages publishes from the `gh-pages` branch: after pushing `main`, also run `git push origin main:gh-pages`.
- When changing files, bump `VERSION` in `sw.js` so phones pick up the update (they refresh in the background and show it on the next launch).
- Colors are the Material 3 tonal palette generated from seed `#3F51B5`.

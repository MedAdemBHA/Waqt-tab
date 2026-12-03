# Waqt · وقت

Your new tab, built around prayer. Prayer times with the athan, the Quran as a book, a daily wird, app launchers, a journal of what you save from the web, separate spaces for work and home, and a focus timer that pauses for prayer. English, French and Arabic (right to left).

![Today: launchers, prayer times, daily wird and the verse of the day](screenshots/today.png)

| Journal | Projects |
| --- | --- |
| ![Journal with calendar and saved pages](screenshots/journal.png) | ![Project cards](screenshots/projects.png) |
| **Ideas** | **Dark mode** |
| ![Ideas board](screenshots/ideas.png) | ![Dark theme](screenshots/dark.png) |

![Arabic, right to left](screenshots/arabic.png)

## Install it (2 minutes)

1. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this folder.
3. Open a new tab. Pick your language and city.
4. Optional: Settings → Your data → **Import** a setup file (a JSON export from another Waqt) to add spaces, projects, launchers and ideas at once. Importing only adds; it never deletes.

After changing files, click the reload arrow on the Waqt card in `chrome://extensions`.

## What it does

- **Prayer times + athan**: calculated on your computer (12 methods, Hanafi Asr, per-prayer minute adjustments). At prayer time the athan plays, choose from 10 voices, and a notification offers **✓ I prayed** or **Remind me in 5 min**. Closing the notification, or tapping "I prayed", stops the athan. Tap a prayer to mark it prayed.
- **The Quran as a book**: the verse of the day on a mushaf-style page with the surah name, meaning, Meccan or Medinan, and where it sits: juz, hizb, page and ayah. Go to the previous or next ayah, and listen to one of 7 reciters.
- **Daily wird**: pages per day, +1/+5 logging, "Open page N" on quran.com, a streak, and a 40-day path. An evening reminder offers "Open page N" or "Done for today".
- **Launchers**: one tap opens a set of apps (Gmail, ClickUp, Cliq, Calendar, Zoom…) as one named, colored Chrome tab group. Start from a template or blank, and optionally get a reminder at a time and on chosen days.
- **Journal**: on any website, click the Waqt toolbar button or press **Alt+Shift+S** to save the link, the time, a note and a screenshot. The Journal view shows a calendar (dots on days with notes) and a timeline of the chosen day, with search and screenshots you can zoom.
- **Spaces**: Work, Personal or your own, each with its own shortcuts, launchers, projects, ideas, tasks and notes. `Alt+1…9` switches.
- **Projects and ideas**: project cards with their links and **Open all**. An ideas board (Ideas → Next → Building → Shipped) with drag and drop.
- **Focus timer**: Pomodoro that keeps running with the tab closed and pauses for prayer. Optional rain, waves or brown noise while you focus.
- Keys: `/` search · `T` `P` `I` `J` views · `Alt+1…9` spaces · `Esc` close.

## Privacy

Everything stays in `chrome.storage.local` on your computer: no account, no analytics, no server. Network requests: the verse from `api.alquran.cloud`, recitations from `cdn.islamic.network`, and the athan from `cdn.aladhan.com` (only when one plays). Screenshots are taken only when you press the Waqt button on a page, and are stored locally. The YouTube script reads only the playlist title, video ID and play position on youtube.com.

## Publish on the Chrome Web Store

1. Zip the folder's contents: `zip -r ../waqt.zip . -x "*.DS_Store" "README.md"`.
2. Register at the [developer dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5).
3. Upload, then fill in the listing: description, 1280×800 screenshots, a 440×280 tile, and privacy. Permissions: `storage` + `unlimitedStorage` (your data and journal screenshots), `alarms` + `notifications` (prayer, athan, wird, timer), `offscreen` (plays the athan and focus sounds), `activeTab` (screenshot of the page you choose to save), `tabGroups` (launchers), `geolocation` (optional "use my location"), `search`, `favicon`, and youtube.com (playlist progress).
4. Submit for review.

## Files

| File | What it is |
| --- | --- |
| `manifest.json` | Extension setup and permissions |
| `newtab.html`, `newtab.css`, `newtab.js` | The new tab page |
| `popup.html`, `popup.css`, `popup.js` | "Save to Waqt" toolbar popup (journal) |
| `background.js` | Timer, prayer + athan, wird reminder, launchers, focus sounds, YouTube |
| `sound.html`, `sound.js` | Plays the athan and focus noise |
| `prayer.js` | Prayer time calculation |
| `defaults.js`, `quotes.js`, `i18n.js` | Defaults and launcher templates, reminders, EN/FR/AR text |
| `youtube.js` | Playlist progress on youtube.com |
| `screenshots/` | Screenshots for this README (demo data) |

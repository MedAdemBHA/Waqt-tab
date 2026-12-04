# Waqt · وقت

**A new tab built around prayer.** Every new tab shows your prayer times with the athan, the verse of the day as a mushaf page, your daily wird and athkar, your apps one tap away, and a focus timer that pauses for prayer. Works in English, French and Arabic (right to left), in light and dark, in Chrome and Firefox.

![Today: launchers, prayer times, athkar, daily wird and the verse of the day, over a painted landscape](screenshots/today.png)

<sub>All screenshots use demo data.</sub>

## Watch it (2 minutes)

A 2-minute walkthrough of the real app, with Arabic captions and music: prayer times, the verse, launchers, spaces, the Pomodoro timer, focus mode with its scenes and rain, the journal, the sketch board, tools and setting up with AI.

- [Waqt.mp4](promo/Waqt.mp4): 16:9, for YouTube ([chapters](promo/Waqt-chapters.txt))
- [Waqt-9x16.mp4](promo/Waqt-9x16.mp4): vertical, for Reels, TikTok and Shorts

## A look around

| Dark mode | Arabic, right to left |
| --- | --- |
| ![Dark theme with the night scene](screenshots/dark.png) | ![The page in Arabic](screenshots/arabic.png) |

### Focus view

One click on the focus button hides everything else: prayer times, the verse, athkar and the timer fill the screen. On a short screen the page scrolls instead of cutting cards off.

![Focus view](screenshots/focus.png)

### Full-screen timer

Press **F** for a full-screen timer over a painted scene that follows the time of day: dawn, golden fields, a city at dusk, a crescent over the mosque at night. The scenery drifts past while the timer runs and rests when it's paused.

![Full-screen timer over golden fields](screenshots/fullscreen.jpg)

| Flip clock | Hourglass |
| --- | --- |
| ![Flip-clock face over the midnight scene](screenshots/fs-flip.jpg) | ![Hourglass face over the forest scene](screenshots/fs-sand.jpg) |
| **Look**: 8 scenes or your own photo, and 3 clock faces | **Sound**: nature sounds and 5 calm music loops |
| ![Look panel](screenshots/fs-look.jpg) | ![Sound panel](screenshots/fs-sound.jpg) |

### Journal, projects and ideas

![Journal with calendar and saved pages](screenshots/journal.png)

| Projects | Ideas |
| --- | --- |
| ![Project cards](screenshots/projects.png) | ![Ideas board](screenshots/ideas.png) |

### Easy to set up

Three short steps the first time: say hello, set your city (or tap **Use my location**), and pick what to show. Everything can be changed later; Settings has a row of shortcuts to jump to any section.

| First run | Settings |
| --- | --- |
| ![Three onboarding steps](screenshots/onboarding.png) | ![Settings with section shortcuts](screenshots/settings.png) |

## Install it (2 minutes)

**From the zip**

1. Download [`release/waqt-chrome-1.3.0.zip`](release/waqt-chrome-1.3.0.zip) (or run `python3 tools/build.py` to build it into `dist/`), and unzip it into a folder.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Open a new tab and follow the three steps.

**From this folder (for development)**: do steps 2–3 and choose this folder. After changing files, click the reload arrow ↻ on the Waqt card in `chrome://extensions`.

**Firefox**: open `about:debugging` → This Firefox → Load Temporary Add-on, and pick [`release/waqt-firefox-1.3.0.zip`](release/waqt-firefox-1.3.0.zip).

**Set it up in 2 minutes with AI**: Settings → ✨ **Set up with AI** → *Copy prompt*. Paste it into Claude, ChatGPT, Gemini or any free AI chat, answer its few questions (what you do, your projects, the sites you use daily, your city), then paste its reply back into Waqt. You see what will be added before anything changes. It fills your spaces, shortcuts, projects, launchers, tasks, ideas and prayer city. It only adds, never deletes, and Waqt itself sends nothing anywhere.

Optional: Settings → Your data → **Import** a setup file (a JSON export from another Waqt) to add spaces, projects, launchers and ideas at once. Importing only adds; it never deletes.

## What it does

- **Prayer times and athan**: calculated on your computer (12 methods, Hanafi Asr, per-prayer minute adjustments). At prayer time the athan plays (10 voices) and a notification offers **✓ I prayed** or **Remind me in 5 min**. Tap a prayer to mark it prayed.
- **The Quran as a book**: the verse of the day on a mushaf-style page with the surah name, meaning, Meccan or Medinan, and its juz, hizb, page and ayah. Step to the previous or next ayah and listen to one of 7 reciters, or let it continue ayah by ayah.
- **Athkar and tasbih**: morning, evening and after-prayer athkar that follow the time of day, with a streak, plus a sebha counter for salawat, istighfar or your own dhikr.
- **Daily wird**: pages per day, quick logging, "Open page N" on quran.com, a streak, and a 40-day path that also tracks prayers and athkar.
- **Launchers**: one tap opens a set of apps (Gmail, ClickUp, Calendar, Zoom…) as one named, colored tab group, optionally with a reminder on chosen days.
- **Focus timer**: Pomodoro that keeps running with the tab closed, pauses for prayer, and lowers its music for the athan and recitation. Focus levels with a small mascot; a full-screen mode with painted scenes and three clock faces (ring, flip clock, hourglass); rain, waves, brown noise and 5 seamless music loops.
- **Painted page background**: the same time-of-day landscape rises softly behind the page, dimmed in dark mode. Settings → Page background can switch it to plain.
- **Journal**: on any website, click the Waqt toolbar button or press **Alt+Shift+S** to save the link, the time, a note and a screenshot. The Journal view shows a calendar and a timeline of the chosen day, with search.
- **Spaces**: Work, Personal or your own, each with its own shortcuts, launchers, projects, ideas, tasks and notes. `Alt+1…9` switches.
- **Sketch board**: a small hand-drawn whiteboard for ideas, with pen, shapes, arrows, text and sticky notes.
- **Tools**: a scratchpad that saves as you type and a colour picker with a saved palette, in a drawer on the new tab and in the toolbar popup.
- **Body breaks**: log glasses of water and take short stretch breaks from a small dock on the page.
- **Projects and ideas**: project cards with their links and **Open all**, and an ideas board (Ideas → Next → Building → Shipped) with drag and drop.
- **Keys**: `/` search · `F` full-screen timer · `T` `P` `I` `J` views · `Alt+1…9` spaces · `Esc` close.

## Privacy

Everything stays in `chrome.storage.local` on your computer: no account, no analytics, no server. Network requests: the verse from `api.alquran.cloud`, recitations from `cdn.islamic.network`, and the athan from `cdn.aladhan.com` (only when one plays). Site icons come from the web unless you choose letter icons. Screenshots are taken only when you press the Waqt button on a page, and are stored locally. The YouTube script reads only the playlist title, video ID and play position on youtube.com.

## Publish on the Chrome Web Store

1. Run `python3 tools/build.py`. It writes `dist/waqt-chrome-<version>.zip` and `dist/waqt-firefox-<version>.zip`, leaving out the README, screenshots and tools.
2. Register at the [developer dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5).
3. Upload the Chrome zip, then fill in the listing: description, 1280×800 screenshots, a 440×280 tile, and privacy. Permissions: `storage` + `unlimitedStorage` (your data and journal screenshots), `alarms` + `notifications` (prayer, athan, wird, timer), `offscreen` (plays the athan, focus sounds and music), `activeTab` (screenshot of the page you choose to save), `tabGroups` (launchers), `geolocation` (optional "use my location"), `search`, `favicon`, and youtube.com (playlist progress).
4. Submit for review.

## Files

| File | What it is |
| --- | --- |
| `manifest.json` | Extension setup and permissions |
| `newtab.html`, `newtab.css`, `newtab.js` | The new tab page |
| `scenes.js` | The painted scenes for the timer and the page background |
| `athkar.js` | Athkar and tasbih texts |
| `sketch.js` | The sketch board |
| `kit.js` | Tools: scratchpad and colour picker |
| `popup.html`, `popup.css`, `popup.js` | "Save to Waqt" toolbar popup (journal) |
| `background.js` | Timer, prayer and athan, wird reminder, launchers, sounds, YouTube |
| `sound.html`, `sound.js` | Plays the athan, focus noise and music |
| `music/` | The focus music loops |
| `prayer.js` | Prayer time calculation |
| `defaults.js`, `quotes.js`, `i18n.js` | Defaults and launcher templates, reminders, EN/FR/AR text |
| `youtube.js` | Playlist progress on youtube.com |
| `tools/build.py` | Builds the Chrome and Firefox zips |
| `screenshots/` | Images for this README (demo data) |
| `release/` | Ready-to-install Chrome and Firefox zips |
| `promo/` | The walkthrough videos |

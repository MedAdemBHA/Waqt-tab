/* Shared defaults for the page and the worker. */
(function (root) {
  const emptySpace = () => ({ links: [], tasks: [], notes: "", projects: [], ideas: [], mixes: [] });
  root.MZ_DEFAULTS = {
    settings: {
      setup: false, name: "", city: "Tunis", lat: 36.8065, lng: 10.1815, method: "tunisia", asr: 1,
      offsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, alertMin: 10, prayerAlerts: true, pauseForPrayer: true,
      focus: 25, short: 5, long: 15, longEvery: 4, autoStart: true,
      inspiration: "quran", translation: "en.sahih", reciter: "ar.alafasy", theme: "auto", clock24: true, digits: "latn", dateShow: "both", dateLang: "auto", zen: false, lang: "en",
      space: "personal", view: "today",
      wird: { on: true, goal: 10, remindAt: "21:00", days: 40 },
      sound: { volume: 0.8, ambient: "off", chime: true, tick: false }, fsTheme: "journey", jrView: "auto", fsFace: "ring", pageBg: "journey", music: { url: "" },
      athan: { on: true, voice: "a1" },
      widgets: { links: true, mixes: true, verse: true, timer: true, today: true, wird: true, youtube: false, athkar: true, body: true },
      waterGoal: 8, waterEvery: 60, stretchEvery: 45,
      // Prayer by prayer: play the athan, send the alert.
      perPrayer: { fajr: { athan: true, notify: true }, dhuhr: { athan: true, notify: true }, asr: { athan: true, notify: true }, maghrib: { athan: true, notify: true }, isha: { athan: true, notify: true } },
      athkar: { remind: true, morningAfter: 15, eveningAfter: 15 },
      layout: { main: ["hero", "verse"], side: ["athkar", "wird", "pomo", "today", "yt"], sideAt: "end", sideW: "normal" },
      siteIcons: "web", timerDock: "drawer", timerSide: "right",
    },
    spaces: [
      { id: "personal", name: "Personal", emoji: "🏡", color: "pink" },
      { id: "work", name: "Work", emoji: "💼", color: "blue" },
    ],
    sp: { personal: emptySpace(), work: emptySpace() },
  };
  // Ready-made launchers: one tap opens every app in its own Chrome tab group.
  const L = (label, url) => ({ label, url });
  root.MZ_MIX_TEMPLATES = [
    { name: "Start my workday", emoji: "☀️", color: "coral", at: "09:00", days: [1, 2, 3, 4, 5],
      links: [L("Gmail", "https://mail.google.com"), L("ClickUp", "https://app.clickup.com"), L("Cliq", "https://cliq.zoho.com"), L("Calendar", "https://calendar.google.com")] },
    { name: "Deep work", emoji: "🧠", color: "blue", at: "", days: [],
      links: [L("ClickUp", "https://app.clickup.com"), L("GitLab", "https://gitlab.com"), L("Claude", "https://claude.ai")] },
    { name: "Meetings", emoji: "📞", color: "lilac", at: "", days: [],
      links: [L("Calendar", "https://calendar.google.com"), L("Zoom", "https://app.zoom.us"), L("Meet", "https://meet.google.com"), L("Cliq", "https://cliq.zoho.com")] },
    { name: "Inbox zero", emoji: "📬", color: "yellow", at: "", days: [],
      links: [L("Gmail", "https://mail.google.com"), L("Outlook", "https://outlook.office.com/mail"), L("ClickUp inbox", "https://app.clickup.com/inbox")] },
    { name: "Learn", emoji: "🎓", color: "pink", at: "", days: [],
      links: [L("YouTube", "https://www.youtube.com"), L("Claude", "https://claude.ai"), L("MDN", "https://developer.mozilla.org")] },
    { name: "Quran time", emoji: "📖", color: "mint", at: "", days: [],
      links: [L("Quran.com", "https://quran.com"), L("Tafsir", "https://quran.com/1/1/tafsirs")] },
  ];
  // Next time a scheduled launcher should remind you, or 0.
  root.mzNextMixAt = (mix, from = new Date()) => {
    if (!mix || !/^\d\d:\d\d$/.test(mix.at || "") || !Array.isArray(mix.days) || !mix.days.length) return 0;
    const [h, m] = mix.at.split(":").map(Number);
    for (let i = 0; i < 8; i++) {
      const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0);
      if (d > from && mix.days.includes(d.getDay())) return d.getTime();
    }
    return 0;
  };
  // Full athan recordings (Islamic Network / Aladhan CDN), streamed only when one plays.
  root.MZ_ATHANS = Array.from({ length: 10 }, (_, i) => `a${i + 1}`);
  root.mzAthanUrl = v => `https://cdn.aladhan.com/audio/adhans/${/^a([1-9]|10)$/.test(v) ? v : "a1"}.mp3`;
  root.MZ_EMPTY_SPACE = emptySpace;
  root.MZ_POMO = { mode: "focus", status: "idle", endsAt: 0, remaining: 0, cycle: 0, task: "" };
  root.MZ_WIRD = { page: 1, log: {}, start: "" };
  root.mzDayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
})(typeof self !== "undefined" ? self : this);

// Water and stretch: when is the next reminder due? Timestamps live in storage ("body"),
// so opening a new tab never restarts the countdown. A gap of more than 4 h (sleep, away)
// starts fresh, and nothing rings at night (23:00 to 07:00).
function mzBodyNext(body, s, kind, now = Date.now()) {
  const last = kind === "water" ? body.lastWater : body.lastStretch, snooze = kind === "water" ? body.snoozeW : body.snoozeS;
  const every = (Number(kind === "water" ? s.waterEvery : s.stretchEvery) || (kind === "water" ? 60 : 45)) * 60000;
  let at = Math.max((last || 0) + every, snooze || 0);
  const quiet = t => { const d = new Date(t), h = d.getHours(); if (h >= 7 && h < 23) return t; const m = new Date(d); if (h >= 23) m.setDate(m.getDate() + 1); m.setHours(7, 0, 0, 0); return m.getTime(); };
  return quiet(at);
}
function mzBodyFresh(body, now = Date.now()) {
  let changed = false;
  for (const k of ["lastWater", "lastStretch"]) if (!body[k] || now - body[k] > 4 * 3600000) { body[k] = now; changed = true; }
  return changed;
}

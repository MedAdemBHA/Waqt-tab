/* Waqt background worker: focus timer, prayer alerts + athan, wird reminder, launchers, focus sounds, YouTube progress. */
// Chrome runs this as a service worker (importScripts); Firefox loads it as an event page with prayer.js, defaults.js and sound.js listed first.
if (typeof importScripts === "function") importScripts("prayer.js", "defaults.js");
try { if (globalThis.browser?.runtime?.id) globalThis.chrome = globalThis.browser; } catch {} // Firefox: promise-based API

const load = async () => {
  const r = await chrome.storage.local.get(["mz", "pomo"]);
  const mz = r.mz || structuredClone(MZ_DEFAULTS);
  mz.settings = { ...MZ_DEFAULTS.settings, ...(mz.settings || {}) };
  for (const k of ["wird", "sound", "athan", "athkar"]) mz.settings[k] = { ...MZ_DEFAULTS.settings[k], ...(mz.settings[k] || {}) };
  mz.settings.perPrayer = Object.fromEntries(Object.keys(MZ_DEFAULTS.settings.perPrayer).map(k => [k, { ...MZ_DEFAULTS.settings.perPrayer[k], ...(mz.settings.perPrayer?.[k] || {}) }]));
  mz.spaces ||= []; mz.sp ||= {};
  return { mz, pomo: { ...MZ_POMO, ...(r.pomo || {}) } };
};
const minutesFor = (mode, s) => Number(mode === "focus" ? s.focus : mode === "short" ? s.short : s.long) || 25;
// ---------- notifications ----------
// Each has its own retro icon (icons/n-*.png), the Arabic name, a short line and real actions.
// Alerts use the system's own notification sound; prayer time plays the athan instead.
// If a notification fails (for example a bad icon), try again plainly so it still shows.
const notify = async (id, o) => {
  const nid = `${id}|${Date.now()}`, base = { type: "basic", priority: 2, iconUrl: "icons/icon128.png", ...o };
  try { return await chrome.notifications.create(nid, base); }
  catch (e) {
    console.warn("Waqt notification:", e?.message);
    const { buttons, requireInteraction, ...plain } = base;
    try { return await chrome.notifications.create(nid, { ...plain, iconUrl: "icons/icon128.png" }); } catch (e2) { console.warn("Waqt notification (plain):", e2?.message); }
  }
};

// ---------- sound: athan + focus noise (offscreen page, since a worker can't play audio) ----------
let offscreenReady = null;
async function ensureOffscreen() {
  if (!chrome.offscreen) return false;
  if (await chrome.offscreen.hasDocument?.()) return true;
  offscreenReady ||= chrome.offscreen.createDocument({ url: "sound.html", reasons: ["AUDIO_PLAYBACK"], justification: "Plays the athan at prayer time and optional focus sounds (rain, waves)." })
    .catch(() => {}).finally(() => { offscreenReady = null; });
  await offscreenReady; return true;
}
// The sound page may still be loading right after it's created: retry until it answers.
async function toSound(msg) {
  // Firefox: the background page can play audio itself (no offscreen documents there).
  if (!chrome.offscreen && globalThis.MZSound) {
    if (msg.type === "athan") MZSound.athan(msg.url, msg.volume); else if (msg.type === "athan-stop") MZSound.stopAthan();
    else if (msg.type === "ambient") MZSound.ambient(msg.kind, msg.volume);
    else if (msg.type === "chime") MZSound.chime(msg.kind, msg.volume);
    else if (msg.type === "volume") MZSound.setVolume(msg.volume);
    else if (msg.type === "duck") MZSound.duck(msg.why, msg.on);
    return { ambient: MZSound.playing(), athan: MZSound.athanPlaying() };
  }
  if (!(await ensureOffscreen())) return null;
  for (let i = 0; i < 8; i++) {
    try { const r = await chrome.runtime.sendMessage({ target: "offscreen", ...msg }); if (r) return r; } catch {}
    await new Promise(r => setTimeout(r, 150 * (i + 1)));
  }
  return null;
}
const playAthan = s => toSound({ type: "athan", url: mzAthanUrl(s.athan.voice), volume: s.sound.volume });
// Broadcast: reaches the sound page and any open new tab playing the backup athan.
const stopAthan = () => { if (!chrome.offscreen && globalThis.MZSound) MZSound.stopAthan(); return chrome.runtime.sendMessage({ target: "offscreen", type: "athan-stop" }).catch(() => {}); };
async function syncAmbient(pomo, s) {
  const want = pomo.status === "running" && pomo.mode === "focus" ? s.sound.ambient || "off" : "off";
  if (want === "off" && chrome.offscreen && !(await chrome.offscreen.hasDocument?.())) return;
  toSound({ type: "ambient", kind: want, volume: s.sound.volume });
}
const PR = Object.fromEntries(PrayCalc.PRAYERS.map(([k, n, ar]) => [n, { key: k, ar }]));
const LINES = {
  fajr: ["Prayer is better than sleep. Begin the day with Fajr.", "A quiet start: two rak'ahs before the world wakes up."],
  dhuhr: ["Step away from the screen. Your work will wait ten minutes.", "Midday reset: wudu, Dhuhr, then back with a clear head."],
  asr: ["Guard the middle prayer. Save your work and go.", "The afternoon slips by fast. Catch Asr on time."],
  maghrib: ["The sun has set. Close the laptop and pray Maghrib.", "Maghrib's window is short. Go now, finish later."],
  isha: ["End the day with Isha, then rest well.", "Last prayer of the day. Pray Isha and let the to-do list sleep."],
};
const pick = arr => arr[Math.floor(Date.now() / 864e5) % arr.length];
async function getPrayed() { return (await chrome.storage.local.get("prayed")).prayed || {}; }
async function setPrayed(key, on, day = mzDayKey()) {
  const p = await getPrayed(); (p[day] ||= {})[key] = on;
  const days = Object.keys(p).sort(); while (days.length > 60) delete p[days.shift()];
  await chrome.storage.local.set({ prayed: p });
}

// ---------- focus timer ----------
async function setBadge(pomo, s) {
  syncAmbient(pomo, s);
  if (pomo.status === "running") {
    const left = Math.max(0, Math.ceil((pomo.endsAt - Date.now()) / 60000));
    await chrome.action.setBadgeText({ text: String(left) });
    await chrome.action.setBadgeBackgroundColor({ color: pomo.mode === "focus" ? "#7C4DCC" : "#1F9D57" });
  } else if (pomo.status === "paused") {
    await chrome.action.setBadgeText({ text: "II" });
    await chrome.action.setBadgeBackgroundColor({ color: "#6C6C67" });
  } else await chrome.action.setBadgeText({ text: "" });
}
async function startPomo(pomo, s) {
  const ms = pomo.status === "paused" && pomo.remaining > 0 ? pomo.remaining : minutesFor(pomo.mode, s) * 60000;
  pomo.status = "running"; pomo.endsAt = Date.now() + ms; pomo.remaining = 0;
  await chrome.alarms.create("pomo-end", { when: pomo.endsAt });
  await chrome.alarms.create("pomo-tick", { periodInMinutes: 0.5 });
  return pomo;
}
async function stopAlarms() { await chrome.alarms.clear("pomo-end"); await chrome.alarms.clear("pomo-tick"); }
async function finishPomo(skipped) {
  const { mz, pomo } = await load(); const s = mz.settings;
  if (pomo.status === "idle" && !skipped) return;
  await stopAlarms();
  const was = pomo.mode;
  let sessionsToday = 0;
  if (was === "focus" && !skipped) {
    const stats = (await chrome.storage.local.get("stats")).stats || {};
    const k = mzDayKey(); const st = (stats[k] ||= { focusMin: 0, sessions: 0 });
    st.focusMin += minutesFor("focus", s); st.sessions += 1;
    const keys = Object.keys(stats).sort(); while (keys.length > 180) delete stats[keys.shift()];
    await chrome.storage.local.set({ stats }); sessionsToday = st.sessions;
    pomo.cycle += 1;
  }
  pomo.mode = was === "focus" ? (pomo.cycle % (Number(s.longEvery) || 4) === 0 ? "long" : "short") : "focus";
  pomo.status = "idle"; pomo.remaining = 0; pomo.endsAt = 0;
  if (!skipped && s.sound?.chime !== false) toSound({ type: "chime", kind: was === "focus" ? "focus" : "break", volume: s.sound?.volume });
  if (!skipped && was === "focus") {
    const brk = pomo.mode === "long" ? `${minutesFor("long", s)}-minute long break` : `${minutesFor("short", s)}-minute break`;
    notify("pomo|focus", {
      iconUrl: "icons/n-focus.png", title: `Focus done · ${minutesFor("focus", s)} min ✓`,
      message: `${pomo.task ? `Nice work on “${pomo.task}”.` : "Nice work."} ${s.autoStart ? `Your ${brk} has started.` : `Time for a ${brk}.`}`,
      contextMessage: `${sessionsToday} session${sessionsToday === 1 ? "" : "s"} today`,
      buttons: s.autoStart ? [{ title: "Skip break" }] : [{ title: "Start break" }, { title: "Skip break" }],
    });
  } else if (!skipped) {
    notify("pomo|break", {
      iconUrl: "icons/n-break.png", title: "Break's over",
      message: s.autoStart ? "Focus has started again. Stretch, sip water, keep going." : "Stretch, sip some water, and pick up where you left off.",
      ...(s.autoStart ? {} : { buttons: [{ title: "Start focus" }] }),
    });
  }
  if (s.autoStart && !skipped) await startPomo(pomo, s);
  await chrome.storage.local.set({ pomo });
  await setBadge(pomo, s);
}

// ---------- prayer alerts ----------
async function schedulePrayers() {
  const { mz } = await load(); const s = mz.settings;
  const all = await chrome.alarms.getAll();
  await Promise.all(all.filter(a => a.name.startsWith("prayer|")).map(a => chrome.alarms.clear(a.name)));
  const now = Date.now();
  await Promise.all(all.filter(a => a.name.startsWith("athkar|")).map(a => chrome.alarms.clear(a.name)));
  if (s.setup) {
    for (const off of [0, 1]) {
      const d = new Date(); d.setDate(d.getDate() + off);
      const t = PrayCalc.compute(d, Number(s.lat), Number(s.lng), s.method, Number(s.asr) || 1, s.offsets);
      for (const [k, name] of PrayCalc.PRAYERS) {
        const pp = s.perPrayer[k], alert = s.prayerAlerts && pp.notify, athan = s.athan.on && pp.athan;
        const at = t[k].getTime(), hm = t[k].toTimeString().slice(0, 5);
        if ((alert || athan) && at > now) await chrome.alarms.create(`prayer|at|${name}|${hm}`, { when: at });
        const pre = at - (Number(s.alertMin) || 0) * 60000;
        if (alert && s.alertMin > 0 && pre > now) await chrome.alarms.create(`prayer|pre|${name}|${hm}`, { when: pre });
      }
      // Athkar: morning after Fajr, evening after Asr.
      if (s.athkar.remind && s.widgets?.athkar !== false) {
        const m = t.fajr.getTime() + (Number(s.athkar.morningAfter) || 0) * 60000, e = t.asr.getTime() + (Number(s.athkar.eveningAfter) || 0) * 60000;
        if (m > now) await chrome.alarms.create(`athkar|morning|${mzDayKey(d)}`, { when: m });
        if (e > now) await chrome.alarms.create(`athkar|evening|${mzDayKey(d)}`, { when: e });
      }
    }
  }
  const mid = new Date(); mid.setHours(24, 1, 0, 0);
  await chrome.alarms.create("prayer-refresh", { when: mid.getTime() });
}
async function prayerAlarm(name) {
  const [, kind, prayer, hm] = name.split("|");
  const info = PR[prayer]; if (!info) return;
  const { mz, pomo } = await load(); const s = mz.settings;
  const where = s.city ? ` · ${s.city}` : "";
  if (kind === "pre") {
    return notify(`pre|${info.key}`, {
      iconUrl: `icons/n-${info.key}.png`, title: `${prayer} in ${s.alertMin} min · ${info.ar}`,
      message: "Finish what you're on, save your work and get ready for wudu.", contextMessage: `${hm}${where}`,
    });
  }
  if ((await getPrayed())[mzDayKey()]?.[info.key]) return;
  let paused = false;
  if (kind === "at" && s.pauseForPrayer && pomo.status === "running" && pomo.mode === "focus") {
    await stopAlarms(); pomo.remaining = Math.max(0, pomo.endsAt - Date.now()); pomo.status = "paused";
    await chrome.storage.local.set({ pomo }); await setBadge(pomo, s); paused = true;
  }
  const pp = s.perPrayer[info.key] || {}, athan = kind === "at" && s.athan.on && pp.athan;
  if (athan) playAthan(s);
  // With the alert off but the athan on, one quiet notification still lets you stop it.
  if (!(s.prayerAlerts && pp.notify) && !athan) return;
  notify(`at|${info.key}|${prayer}|${hm}`, {
    iconUrl: `icons/n-${info.key}.png`, title: `It's time for ${prayer} · ${info.ar}`,
    message: pick(LINES[info.key]), contextMessage: `${hm}${where}${paused ? " · focus timer paused" : ""}${athan ? " · close to stop the athan" : ""}`,
    buttons: [{ title: "✓ I prayed" }, { title: "Remind me in 5 min" }], requireInteraction: true, silent: athan,
  });
}
chrome.notifications.onButtonClicked.addListener(async (id, i) => {
  const [kind, key, prayer, hm] = id.split("|");
  chrome.notifications.clear(id);
  if (kind === "mix") { if (i === 0) { const { mz } = await load(); const m = mz.sp[key]?.mixes?.find(x => x.id === prayer); if (m) await openMix(m, mz, key); } return; }
  if (kind === "wird") {
    const w = await getWird();
    if (i === 0) return chrome.tabs.create({ url: `https://quran.com/page/${w.page}` });
    const { mz } = await load(); const goal = Number(mz.settings.wird.goal) || 10, day = mzDayKey(), before = w.log[day] || 0;
    if (before < goal) { w.log[day] = goal; w.page += goal - before; if (w.page > 604) w.page = 1; await chrome.storage.local.set({ wird: w }); }
    return;
  }
  if (kind === "athkar") { if (i === 0) openAthkar(key); return; }
  if (kind === "body") return bodyAct(key, i === 1);
  if (kind === "at") {
    stopAthan();
    if (hm === "test") return;
    if (i === 0) return setPrayed(key, true);
    return chrome.alarms.create(`prayer|snooze|${prayer}|${hm}`, { when: Date.now() + 5 * 60000 });
  }
  if (kind === "pomo") {
    const { mz, pomo } = await load(); const s = mz.settings;
    const acts = s.autoStart ? (key === "focus" ? ["skip"] : []) : (key === "focus" ? ["start", "skip"] : ["start"]);
    if (acts[i] === "skip") return finishPomo(true);
    if (acts[i] === "start" && pomo.status !== "running") { await startPomo(pomo, s); await chrome.storage.local.set({ pomo }); await setBadge(pomo, s); }
  }
});
chrome.notifications.onClosed.addListener(id => { if (id.startsWith("at|")) stopAthan(); });
chrome.notifications.onClicked.addListener(id => { if (id.startsWith("at|")) stopAthan(); chrome.notifications.clear(id); if (id.startsWith("athkar|")) return openAthkar(id.split("|")[1]); chrome.tabs.create({}); });

// ---------- daily wird reminder ----------
const getWird = async () => ({ ...MZ_WIRD, ...((await chrome.storage.local.get("wird")).wird || {}) });
const nextAt = hm => { const [h, m] = String(hm || "21:00").split(":").map(Number), d = new Date(); d.setHours(h || 0, m || 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d.getTime(); };
async function scheduleWird(s) {
  await chrome.alarms.clear("wird");
  if (s.setup && s.wird.on && s.widgets?.wird !== false) await chrome.alarms.create("wird", { when: nextAt(s.wird.remindAt) });
}
async function wirdAlarm() {
  const { mz } = await load(); const s = mz.settings; await scheduleWird(s);
  const w = await getWird(), goal = Number(s.wird.goal) || 10, read = w.log[mzDayKey()] || 0;
  if (read >= goal) return;
  notify("wird|r", {
    iconUrl: "icons/n-quran.png", title: read ? `Your wird: ${read}/${goal} pages · وِردك` : `Your daily wird · وِردك اليومي`,
    message: read ? `Just ${goal - read} more page${goal - read === 1 ? "" : "s"} to keep your streak.` : `${goal} pages today keeps the streak alive. You stopped at page ${w.page}.`,
    contextMessage: "The most loved deeds are the regular ones, even if small.",
    buttons: [{ title: `📖 Open page ${w.page}` }, { title: "✓ Done for today" }], requireInteraction: true,
  });
}

// ---------- launchers ----------
const GROUP_COLOR = { coral: "red", blue: "blue", yellow: "yellow", mint: "green", lilac: "purple", pink: "pink", peach: "orange", ink: "grey" };
async function openMix(m, mz, spaceId) {
  const ids = [];
  for (const [i, l] of (m.links || []).entries()) {
    if (!/^https?:\/\//i.test(l.url || "")) continue;
    try { ids.push((await chrome.tabs.create({ url: l.url, active: i === 0 })).id); } catch {}
  }
  if (ids.length > 1 && chrome.tabs.group) {
    try { const g = await chrome.tabs.group({ tabIds: ids }); await chrome.tabGroups?.update(g, { title: `${m.emoji || ""} ${m.name}`.trim(), color: GROUP_COLOR[m.color] || "blue" }); } catch {}
  }
  if (mz && spaceId) { const x = mz.sp[spaceId]?.mixes?.find(y => y.id === m.id); if (x) { x.lastPlay = Date.now(); await chrome.storage.local.set({ mz }); } }
}
async function scheduleMixes(mz) {
  const all = await chrome.alarms.getAll();
  await Promise.all(all.filter(a => a.name.startsWith("mix|")).map(a => chrome.alarms.clear(a.name)));
  if (!mz.settings.setup) return;
  for (const sp of mz.spaces) for (const m of mz.sp[sp.id]?.mixes || []) {
    const at = mzNextMixAt(m); if (at) await chrome.alarms.create(`mix|${sp.id}|${m.id}`, { when: at });
  }
}
async function mixAlarm(name) {
  const [, spaceId, id] = name.split("|");
  const { mz } = await load(); await scheduleMixes(mz);
  const m = mz.sp[spaceId]?.mixes?.find(x => x.id === id); if (!m || !m.links?.length) return;
  notify(`mix|${spaceId}|${id}`, {
    title: `${m.emoji || "▶"} ${m.name}`, message: `Ready when you are: ${m.links.map(l => l.label).join(" · ")}`,
    contextMessage: `${m.links.length} tabs, grouped · Waqt`, buttons: [{ title: "Open all" }, { title: "Not now" }], requireInteraction: true,
  });
}
async function scheduleAll() { const { mz } = await load(); await schedulePrayers(); await scheduleWird(mz.settings); await scheduleMixes(mz); await scheduleBody(mz.settings); }
// ---------- water + stretch ----------
const getBody = async () => (await chrome.storage.local.get("body")).body || {};
async function scheduleBody(s) {
  await chrome.alarms.clear("body|water"); await chrome.alarms.clear("body|stretch");
  if (!s.setup || s.widgets?.body === false) return;
  const body = await getBody(), now = Date.now();
  if (mzBodyFresh(body, now)) await chrome.storage.local.set({ body });
  const goal = Number(s.waterGoal) || 8;
  if ((body[mzDayKey()]?.water || 0) < goal) await chrome.alarms.create("body|water", { when: Math.max(now + 5000, mzBodyNext(body, s, "water", now)) });
  await chrome.alarms.create("body|stretch", { when: Math.max(now + 5000, mzBodyNext(body, s, "stretch", now)) });
}
async function bodyAlarm(kind) {
  const { mz } = await load(); const s = mz.settings, body = await getBody(), now = Date.now();
  if (now < mzBodyNext(body, s, kind, now) - 2000) return scheduleBody(s); // moved on since (drank, stretched, snoozed)
  const day = body[mzDayKey()] || {}, goal = Number(s.waterGoal) || 8;
  if (kind === "water" && (day.water || 0) >= goal) return;
  if (s.sound?.chime !== false) toSound({ type: "chime", kind: kind + "-remind", volume: s.sound?.volume });
  notify(`body|${kind}`, kind === "water"
    ? { title: "Time for a glass of water · وقت كوب ماء", message: `${day.water || 0} of ${goal} glasses today.`, contextMessage: "Waqt · water", buttons: [{ title: "💧 I drank a glass" }, { title: "In 10 min" }], silent: true }
    : { title: "Stand up and stretch · قم وتمدد", message: "One minute: roll your shoulders, stretch your back, look far away.", contextMessage: "Waqt · stretch", buttons: [{ title: "✓ Done" }, { title: "In 10 min" }], silent: true });
  // ring again later if nothing happens
  await chrome.alarms.create(`body|${kind}`, { when: now + (Number(kind === "water" ? s.waterEvery : s.stretchEvery) || 45) * 60000 });
}
async function bodyAct(kind, snooze) {
  const body = await getBody(), now = Date.now(), k = mzDayKey(), d = (body[k] ||= { water: 0, stretch: 0 });
  if (snooze) body[kind === "water" ? "snoozeW" : "snoozeS"] = now + 10 * 60000;
  else { d[kind] = (d[kind] || 0) + 1; body[kind === "water" ? "lastWater" : "lastStretch"] = now; delete body[kind === "water" ? "snoozeW" : "snoozeS"]; }
  await chrome.storage.local.set({ body });
}
let schedT, bodyT;
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.body && !ch.mz) { clearTimeout(bodyT); bodyT = setTimeout(async () => scheduleBody((await load()).mz.settings), 400); return; }
  if (area !== "local" || !ch.mz) return;
  clearTimeout(schedT); schedT = setTimeout(async () => { await scheduleAll(); const { mz, pomo } = await load(); syncAmbient(pomo, mz.settings); }, 600);
});

// ---------- YouTube ----------
// Playlists live in their own "yt" key so the new tab page never overwrites them.
let ytQueue = Promise.resolve();
const ytUpdate = fn => (ytQueue = ytQueue.then(async () => {
  const yt = (await chrome.storage.local.get("yt")).yt || {};
  if (fn(yt) !== false) await chrome.storage.local.set({ yt });
}).catch(() => {}));
const cleanList = v => { const l = String(v || "").slice(0, 64); return /^[\w-]+$/.test(l) ? l : ""; };
const newList = list => ({ id: list, title: "", total: 0, watched: [], tracked: false, dismissed: false, added: Date.now() });
function ytEvent(msg) {
  const list = cleanList(msg.list); if (!list) return;
  return ytUpdate(yt => {
  const p = (yt[list] ||= newList(list));
  if (msg.title) p.title = String(msg.title).slice(0, 140);
  if (msg.total > p.total) p.total = Math.min(5000, Number(msg.total) || 0);
  if (msg.video) p.last = { video: String(msg.video).slice(0, 20), title: String(msg.videoTitle || "").slice(0, 160), at: Date.now() };
  if (msg.type === "yt-watched" && msg.video && !p.watched.includes(msg.video)) p.watched.push(String(msg.video).slice(0, 20));
  });
}
function ytManage(msg) {
  const list = cleanList(msg.list); if (!list) return;
  return ytUpdate(yt => {
    if (msg.type === "yt-remove") { if (!yt[list]) return false; yt[list].tracked = false; yt[list].dismissed = true; return; }
    const p = (yt[list] ||= newList(list));
    if (msg.type === "yt-dismiss") p.dismissed = true; else { p.tracked = true; p.dismissed = false; }
  });
}

// ---------- wiring ----------
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await scheduleAll();
  if (reason === "install") chrome.tabs.create({});
});
chrome.runtime.onStartup.addListener(scheduleAll);
// ---------- athkar ----------
const openAthkar = kind => chrome.tabs.create({ url: chrome.runtime.getURL(`newtab.html#athkar-${kind === "evening" ? "evening" : "morning"}`) });
async function athkarAlarm(kind) {
  const { athkar } = await chrome.storage.local.get("athkar");
  if (athkar?.day === mzDayKey() && athkar?.done?.[kind]) return;
  const m = kind === "morning";
  notify(`athkar|${kind}`, { iconUrl: m ? "icons/n-fajr.png" : "icons/n-asr.png",
    title: m ? "Morning athkar · أذكار الصباح" : "Evening athkar · أذكار المساء",
    message: m ? "A few minutes of remembrance to start the day protected." : "Wind down the day with the evening remembrance.",
    buttons: [{ title: "Open athkar" }, { title: "Later" }] });
}
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name === "pomo-end") return finishPomo(false);
  if (a.name === "pomo-tick") { const { mz, pomo } = await load(); if (pomo.status === "running" && pomo.endsAt <= Date.now()) return finishPomo(false); return setBadge(pomo, mz.settings); }
  if (a.name === "prayer-refresh") return schedulePrayers();
  if (a.name.startsWith("prayer|")) return prayerAlarm(a.name);
  if (a.name === "wird") return wirdAlarm();
  if (a.name.startsWith("mix|")) return mixAlarm(a.name);
  if (a.name.startsWith("athkar|")) return athkarAlarm(a.name.split("|")[1]);
  if (a.name.startsWith("body|")) return bodyAlarm(a.name.split("|")[1]);
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.target === "offscreen" || msg?.target === "page") return; // meant for sound.html / the new tabs
  (async () => {
    if (msg?.type === "yt-seen" || msg?.type === "yt-watched") { if (sender.tab) await ytEvent(msg); return {}; }
    const extOrigin = chrome.runtime.getURL("");
    if (sender.tab && !(sender.url || "").startsWith(extOrigin) && !(sender.origin && extOrigin.startsWith(sender.origin))) return {};
    if (["yt-track", "yt-dismiss", "yt-remove", "yt-add"].includes(msg?.type)) { await ytManage(msg); return {}; }
    const { mz, pomo } = await load(); const s = mz.settings;
    switch (msg?.type) {
      case "pomo-start": if (msg.task != null) pomo.task = String(msg.task).slice(0, 120); await startPomo(pomo, s); break;
      case "pomo-pause": if (pomo.status === "running") { await stopAlarms(); pomo.remaining = Math.max(0, pomo.endsAt - Date.now()); pomo.status = "paused"; } break;
      case "pomo-reset": await stopAlarms(); Object.assign(pomo, { status: "idle", remaining: 0, endsAt: 0 }); break;
      case "pomo-skip": await chrome.storage.local.set({ pomo }); return finishPomo(true);
      case "pomo-mode": await stopAlarms(); Object.assign(pomo, { mode: ["focus", "short", "long"].includes(msg.mode) ? msg.mode : "focus", status: "idle", remaining: 0, endsAt: 0 }); break;
      case "pomo-task": pomo.task = String(msg.task || "").slice(0, 120); break;
      case "settings-changed": setTimeout(scheduleAll, 500); syncAmbient(pomo, s); return {};
      case "sound-duck": if (!chrome.offscreen || (await chrome.offscreen.hasDocument?.())) toSound({ type: "duck", why: "quran", on: !!msg.on }); return {};
      case "sound-volume": if (!chrome.offscreen || (await chrome.offscreen.hasDocument?.())) toSound({ type: "volume", volume: msg.volume }); return {};
      case "athan-play": playAthan(s); return {};
      case "test-prayer": {
        if (s.athan.on) playAthan(s);
        const level = await Promise.resolve(chrome.notifications.getPermissionLevel?.()).catch(() => "");
        await notify(`at|isha|Isha|test`, { iconUrl: "icons/n-isha.png", title: "Test · It's time for Isha · العشاء", message: "This is how Waqt tells you it's time to pray.", contextMessage: s.athan.on ? "close to stop the athan" : "", buttons: [{ title: "✓ I prayed" }, { title: "Remind me in 5 min" }], requireInteraction: true, silent: s.athan.on });
        return { level: level || "granted" };
      }
      case "athan-stop": stopAthan(); return {};
      case "athan-status": { if (!chrome.offscreen) return { athan: !!globalThis.MZSound?.athanPlaying() }; const has = await chrome.offscreen.hasDocument?.(); const r = has ? await toSound({ type: "status" }) : null; return { athan: !!r?.athan }; }
      case "mix-play": { const m = mz.sp[msg.space]?.mixes?.find(x => x.id === msg.id); if (m) await openMix(m); return {}; }
      default: return {};
    }
    await chrome.storage.local.set({ pomo }); await setBadge(pomo, s); return {};
  })().then(reply, () => reply({}));
  return true;
});

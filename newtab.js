try { if (globalThis.browser?.runtime?.id) globalThis.chrome = globalThis.browser; } catch {} // Firefox: promise-based API
"use strict";
/* Waqt: new tab page.
   Storage keys: mz (settings, spaces and their data; written here), pomo / yt / stats (written by the worker),
   prayed (both), wird (here, and the worker's reminder buttons), verse (today's cached verse). */

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const isHttp = u => /^https?:\/\/[^\s/]+\.[^\s]+/i.test(String(u || ""));
const fixUrl = u => { u = String(u || "").trim(); if (u && !/^[a-z]+:/i.test(u)) u = "https://" + u; return isHttp(u) ? u : ""; };
const P = self.PrayCalc;
const EXT = !!(self.chrome && chrome.storage && chrome.runtime && chrome.runtime.id);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  play: svg('<path class="fill" d="M8 5.5v13l10.5-6.5z"/>'),
  pause: svg('<rect class="fill" x="6.5" y="5" width="4" height="14" rx="1.2"/><rect class="fill" x="13.5" y="5" width="4" height="14" rx="1.2"/>'),
  prev: svg('<path class="fill" d="M17 6v12l-8.5-6z"/><path d="M6.5 6v12"/>'),
  next: svg('<path class="fill" d="M7 6v12l8.5-6z"/><path d="M17.5 6v12"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5"/>'),
  skip: svg('<path d="M6 5l9 7-9 7zM18 5v14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  pin: svg('<path d="M12 17v5M8 3h8l-1 6 3 3H6l3-3z"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  open: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
  chev: svg('<path d="M15 5l-7 7 7 7"/>'),
  loop: svg('<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>'),
};

const store = {
  async get(keys) {
    if (EXT) return chrome.storage.local.get(keys);
    const o = {}; for (const k of keys) { try { const v = localStorage.getItem("mz:" + k); if (v) o[k] = JSON.parse(v); } catch {} } return o;
  },
  async remove(keys) {
    if (EXT) return chrome.storage.local.remove(keys);
    for (const k of [].concat(keys)) { try { localStorage.removeItem("mz:" + k); } catch {} }
  },
  async set(obj) {
    if (EXT) return chrome.storage.local.set(obj);
    for (const [k, v] of Object.entries(obj)) { try { localStorage.setItem("mz:" + k, JSON.stringify(v)); } catch {} }
  },
};

// ---------- state ----------
let body = {}; // { [day]: { water, stretch }, lastWater, lastStretch, snoozeW, snoozeS }
let mz, pomo, yt = {}, stats = {}, prayed = {}, wird, verse = null, notes = [], myWrite = "", saveT;
let todayTab = "tasks", addingLink = false, reminderShift = 0;
const S = () => mz.settings, W = () => mz.settings.widgets;
const SPACE = () => mz.spaces.find(s => s.id === S().space) || mz.spaces[0];
const SP = () => mz.sp[SPACE().id];
const T = (k, v) => { let s = (MZ_I18N[S()?.lang] || MZ_I18N.en)[k] ?? MZ_I18N.en[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = s.split(`{${a}}`).join(b); return s; };
const COLORS = ["coral", "blue", "yellow", "mint", "lilac", "pink", "peach", "ink"];
const TAGS = { Artifact: "lilac", App: "blue", Work: "coral", Learn: "mint", Life: "pink" };
const COLS = ["ideas", "next", "building", "shipped"];
const RECITERS = [["ar.alafasy", "Mishary Alafasy", 128], ["ar.husary", "Mahmoud Al-Husary", 128], ["ar.minshawi", "Al-Minshawi", 128], ["ar.abdulbasitmurattal", "Abdul Basit", 64], ["ar.mahermuaiqly", "Maher Al-Muaiqly", 128], ["ar.abdurrahmaansudais", "As-Sudais", 64], ["ar.saoodshuraym", "Ash-Shuraym", 64], ["ar.hudhaify", "Ali Al-Hudhaify", 128], ["ar.muhammadayyoub", "Muhammad Ayyub", 128], ["ar.ahmedajamy", "Ahmed Al-Ajamy", 128], ["ar.shaatree", "Abu Bakr Ash-Shatri", 128], ["ar.abdullahbasfar", "Abdullah Basfar", 192], ["ar.hanirifai", "Hani Ar-Rifai", 64], ["ar.muhammadjibreel", "Muhammad Jibreel", 128]];

const RECITER_AR = {"ar.alafasy": "مشاري العفاسي", "ar.husary": "محمود خليل الحصري", "ar.minshawi": "محمد صديق المنشاوي", "ar.abdulbasitmurattal": "عبد الباسط عبد الصمد", "ar.mahermuaiqly": "ماهر المعيقلي", "ar.abdurrahmaansudais": "عبد الرحمن السديس", "ar.saoodshuraym": "سعود الشريم", "ar.hudhaify": "علي الحذيفي", "ar.muhammadayyoub": "محمد أيوب", "ar.ahmedajamy": "أحمد العجمي", "ar.shaatree": "أبو بكر الشاطري", "ar.abdullahbasfar": "عبد الله بصفر", "ar.hanirifai": "هاني الرفاعي", "ar.muhammadjibreel": "محمد جبريل"};
const reciterName = (id, name) => (S().lang === "ar" && RECITER_AR[id]) || name;
// Hours and minutes in the page language: 1h 05m · 1 h 05 · ١ س ٠٥ د
const hm = min => {
  min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60, l = S().lang;
  const hs = l === "ar" ? `${h} س` : `${h}h`, ms = l === "ar" ? `${m} د` : l === "fr" ? `${m} min` : `${m}m`;
  return digits(!h ? ms : !m ? hs : `${hs} ${ms}`);
};
// Today's focus minutes, counting the session that's running right now.
function todayFocus() {
  const done = stats[mzDayKey()]?.focusMin || 0;
  if (pomo.mode !== "focus" || pomo.status === "idle") return done;
  return done + Math.max(0, Math.floor((minutesFor("focus") * 60000 - pomoLeft()) / 60000));
}

const CARDS = ["hero", "verse", "athkar", "wird", "pomo", "today", "yt"];
function cleanLayout(l) {
  const D = MZ_DEFAULTS.settings.layout, seen = new Set(), keep = a => (Array.isArray(a) ? a : []).filter(id => CARDS.includes(id) && !seen.has(id) && seen.add(id));
  const out = { ...D, ...(l || {}), main: keep(l?.main || D.main), side: [] }; out.side = keep(l?.side || D.side);
  for (const id of CARDS) if (!seen.has(id)) (D.main.includes(id) ? out.main : out.side).push(id);
  if (!["start", "end"].includes(out.sideAt)) out.sideAt = "end";
  if (!["narrow", "normal", "wide"].includes(out.sideW)) out.sideW = "normal";
  return out;
}
function normalize(m) {
  const D = MZ_DEFAULTS;
  m = m || structuredClone(D);
  m.settings = { ...D.settings, ...(m.settings || {}) };
  // 1.3: Arabic pages read the Arabic tafsir instead of the English translation (once).
  if (!m.settings.jrV) { m.settings.fsTheme = "journey"; m.settings.jrV = 1; }
  if (!m.settings.trV) { if (m.settings.lang === "ar" && m.settings.translation === "en.sahih") m.settings.translation = "ar.muyassar"; m.settings.trV = 1; }
  m.settings.widgets = { ...D.settings.widgets, ...(m.settings.widgets || {}) };
  m.settings.wird = { ...D.settings.wird, ...(m.settings.wird || {}) };
  m.settings.sound = { ...D.settings.sound, ...(m.settings.sound || {}) };
  m.settings.athan = { ...D.settings.athan, ...(m.settings.athan || {}) };
  m.settings.athkar = { ...D.settings.athkar, ...(m.settings.athkar || {}) };
  m.settings.perPrayer = Object.fromEntries(Object.keys(D.settings.perPrayer).map(k => [k, { ...D.settings.perPrayer[k], ...(m.settings.perPrayer?.[k] || {}) }]));
  m.settings.layout = cleanLayout(m.settings.layout);
  if (!Array.isArray(m.spaces) || !m.spaces.length) m.spaces = structuredClone(D.spaces);
  m.sp ||= {};
  for (const sp of m.spaces) m.sp[sp.id] = { ...MZ_EMPTY_SPACE(), ...(m.sp[sp.id] || {}) };
  if (m.tasks || m.links || m.notes) { // older versions kept these at the top level
    const f = m.sp[m.spaces[0].id];
    f.tasks = [...(m.tasks || []), ...f.tasks]; f.links = [...(m.links || []), ...f.links];
    if (m.notes) f.notes = m.notes + (f.notes ? "\n" + f.notes : "");
    delete m.tasks; delete m.links; delete m.notes;
  }
  if (!m.sp[m.settings.space]) m.settings.space = m.spaces[0].id;
  return m;
}
function save() { clearTimeout(saveT); saveT = setTimeout(() => { myWrite = newId(); mz._w = myWrite; store.set({ mz }); }, 250); }
const saveWird = () => store.set({ wird });
async function send(msg) {
  if (EXT) { try { return await chrome.runtime.sendMessage(msg); } catch { return {}; } }
  localWorker(msg);
}
let toastT;
function toast(m) {
  const t = $("#toast"); t.textContent = m; t.classList.remove("out"); t.hidden = false; clearTimeout(toastT);
  toastT = setTimeout(() => { t.classList.add("out"); toastT = setTimeout(() => { t.hidden = true; t.classList.remove("out"); }, 200); }, 2800);
}
// ---------- motion ----------
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let enterT;
function enter() { document.body.classList.add("enter"); clearTimeout(enterT); enterT = setTimeout(() => document.body.classList.remove("enter"), 1100); }
const vt = fn => (document.startViewTransition && !calm() ? document.startViewTransition(fn) : fn());
const flash = (sel, cls) => { const el = typeof sel === "string" ? $(sel) : sel; if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
let fresh = "";

// ---------- time & prayer ----------
// Numbers can be Western (123) or Arabic-Indic (١٢٣); the 12-hour mark follows the language.
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const digits = str => (S().digits === "arab" ? String(str).replace(/\d/g, n => AR_DIGITS[n]) : String(str));
const fmt = d => digits(S().clock24 ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`);
const ampm = d => (S().clock24 ? "" : ({ ar: ["ص", "م"], fr: ["mat.", "soir"] }[S().lang] || ["AM", "PM"])[d.getHours() < 12 ? 0 : 1]);
const prayerDay = (d = new Date()) => P.compute(d, Number(S().lat), Number(S().lng), S().method, Number(S().asr) || 1, S().offsets);
const pName = k => { const p = P.PRAYERS.find(x => x[0] === k); return S().lang === "ar" ? p[2] : p[1]; };
function nextPrayer(now = new Date()) {
  const t = prayerDay(now);
  for (const [k] of P.PRAYERS) if (t[k] > now) return { key: k, at: t[k], times: t };
  const tm = new Date(now); tm.setDate(tm.getDate() + 1);
  return { key: "fajr", at: prayerDay(tm).fajr, times: t, tomorrow: true };
}
const countText = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? hm(m) : digits(`${m} ${T("min_short")}`); };
const lang2 = () => ({ en: "en", fr: "fr", ar: "ar" }[S().lang] || "en");
const numSys = () => (S().digits === "arab" ? "arab" : "latn");
const locale = () => `${lang2()}-u-nu-${numSys()}`;
// The date line can use its own language (some prefer an English or French date on an Arabic page).
const dateLang = () => (["en", "fr", "ar"].includes(S().dateLang) ? S().dateLang : lang2());
const dateLocale = () => `${dateLang()}-u-nu-${numSys()}`;
const hijri = d => { try { return new Intl.DateTimeFormat(`${dateLang()}-u-ca-islamic-umalqura-nu-${numSys()}`, { day: "numeric", month: "long", year: "numeric" }).format(d); } catch { return ""; } };
const dayNum = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const arNum = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
const TINT = { fajr: "blue", dhuhr: "yellow", asr: "mint", maghrib: "coral", isha: "lilac" };
function rel(ts) {
  if (!ts) return "";
  const s = (ts - Date.now()) / 1000, f = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  for (const [u, n] of [["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(s) >= n) return f.format(Math.round(s / n), u);
  return f.format(0, "minute");
}
const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); return mzDayKey(new Date(y, m - 1, d + n)); };

// ---------- theme, language, layout ----------
function applyTheme() {
  const t = S().theme;
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  applyPageBg();
  const b = $("#themeBtn"); if (b) { if (b.dataset.t && b.dataset.t !== (t || "auto")) flash(b, "spin"); b.dataset.t = t || "auto"; }
}
function applyLang() {
  document.documentElement.lang = locale();
  document.documentElement.dir = S().lang === "ar" ? "rtl" : "ltr";
}
// Which widget switch shows each card (the clock + prayers always show).
const CARD_WIDGET = { verse: "verse", athkar: "athkar", wird: "wird", pomo: "timer", today: "today", yt: "youtube" };
let editing = false;
function slotFor(id) {
  const el = document.getElementById(id); if (!el) return null;
  if (el.parentElement?.classList.contains("slot")) return el.parentElement;
  const slot = document.createElement("div"); slot.className = "slot"; slot.dataset.card = id;
  el.before(slot); slot.append(el);
  slot.insertAdjacentHTML("beforeend", `<div class="edit-bar" role="toolbar">
    <span class="grip" aria-hidden="true">⠿</span><b class="edit-name"></b>
    <button class="icon-btn small" data-act="lay-up" data-card="${id}">↑</button>
    <button class="icon-btn small" data-act="lay-down" data-card="${id}">↓</button>
    <button class="icon-btn small" data-act="lay-col" data-card="${id}">⇄</button>
    ${CARD_WIDGET[id] ? `<button class="icon-btn small" data-act="lay-hide" data-card="${id}">👁</button>` : ""}</div>`);
  return slot;
}
// The wird is part of the Quran card and tasks/notes are part of Projects, so their own home cards stay hidden.
const HOME_MERGED = ["wird", "today"];
function applyLayout() {
  const w = W(), today = S().view === "today" || !!S().zen, L = S().layout;
  document.body.classList.toggle("zen", !!S().zen);
  requestAnimationFrame(() => zenFit());
  $("#zenBtn").setAttribute("aria-pressed", String(!!S().zen));
  if ($("#zenLbl")) $("#zenLbl").textContent = T(S().zen ? "zen_exit" : "zen_short");
  $("#v-today").hidden = !today; $("#v-projects").hidden = today || S().view !== "projects"; $("#v-ideas").hidden = today || S().view !== "ideas"; $("#v-journal").hidden = today || S().view !== "journal";
  $("#links").hidden = !w.links;
  const ZEN_CARDS = ["hero", "verse", "athkar", "pomo"];
  const main = $(".col-main"), side = $(".col-side"), shown = id => (!CARD_WIDGET[id] || w[CARD_WIDGET[id]]) && (!S().zen || ZEN_CARDS.includes(id));
  const docked = S().timerDock !== "page" && !S().zen; // the simple view shows the timer in the page
  if (docked) { const ps = slotFor("pomo"); if (ps && ps.parentElement !== $("#timerDock")) $("#timerDock").append(ps); if (ps) { ps.hidden = false; ps.classList.remove("is-off"); } }
  $("#timerBtn").hidden = true; $("#timerDrawer").hidden = !docked || !w.timer; // the island pill is always on screen
  $("#timerDrawer").classList.toggle("left", S().timerSide === "left"); $("#timerDrawer").classList.toggle("right", S().timerSide !== "left");
  for (const [col, ids] of [[main, L.main], [side, L.side]]) for (const id of ids) {
    if (id === "pomo" && docked) continue;
    if (HOME_MERGED.includes(id)) { const el = document.getElementById(id); if (el && !el.closest("#v-projects")) { el.hidden = true; if (el.parentElement.classList.contains("slot")) el.parentElement.hidden = true; } continue; }
    const slot = slotFor(id); if (!slot) continue;
    if (slot.parentElement !== col || col.lastElementChild !== slot) col.append(slot);
    const on = shown(id); slot.hidden = !on && !editing; slot.classList.toggle("is-off", !on);
    const nm = $(".edit-name", slot); if (nm) nm.textContent = T("card_" + id);
    const hb = $('[data-act="lay-hide"]', slot); if (hb) { hb.textContent = on ? "👁" : "🚫"; hb.title = on ? T("hide") : T("show"); }
    $('[data-act="lay-up"]', slot).title = T("move_up"); $('[data-act="lay-down"]', slot).title = T("move_down"); $('[data-act="lay-col"]', slot).title = T("move_col");
  }
  const vis = col => [...col.children].some(c => !c.hidden);
  const sideEmpty = !vis(side), mainEmpty = !vis(main);
  side.hidden = sideEmpty && !editing; main.hidden = mainEmpty && !editing;
  const cv = $(".canvas");
  cv.classList.toggle("single", (sideEmpty || mainEmpty) && !editing);
  cv.classList.toggle("side-start", L.sideAt === "start");
  cv.dataset.sw = L.sideW;
  document.body.classList.toggle("editing", editing);
  renderLayoutDock();
}
function renderLayoutDock() {
  let d = $("#layoutDock");
  if (!editing) { if (d) d.hidden = true; return; }
  if (!d) { d = document.createElement("div"); d.id = "layoutDock"; d.className = "layout-dock"; d.setAttribute("role", "toolbar"); document.body.append(d); }
  d.hidden = false;
  const L = S().layout;
  d.innerHTML = `<b>✥ ${esc(T("edit_layout"))}</b><span class="muted">${esc(T("layout_hint"))}</span>
    <div class="seg">${[["start", T("side_start")], ["end", T("side_end")]].map(([v, l]) => `<button data-act="lay-side" data-v="${v}" aria-pressed="${L.sideAt === v}">${esc(l)}</button>`).join("")}</div>
    <div class="seg">${["narrow", "normal", "wide"].map(v => `<button data-act="lay-width" data-v="${v}" aria-pressed="${L.sideW === v}">${esc(T("sw_" + v))}</button>`).join("")}</div>
    <button class="btn small ghost" data-act="lay-reset">${esc(T("reset"))}</button>
    <button class="btn small primary" data-act="lay-done">${esc(T("done"))}</button>`;
}
// Focus timer as a panel that slides in from the side.
document.addEventListener("pointerdown", e => {
  const d = $("#timerDrawer"); if (!d?.classList.contains("open")) return;
  if (!d.contains(e.target) && !e.target.closest("#timerBtn, .dd-menu")) timerDrawer(false);
}, true);
// The island grows out of its corner and shrinks back into it.
function timerDrawer(open) {
  const d = $("#timerDrawer"), on = open ?? !d.classList.contains("open");
  if (on === d.classList.contains("open")) return;
  const first = d.getBoundingClientRect();
  d.classList.toggle("open", on);
  $("#islandMini").setAttribute("aria-expanded", String(on));
  const last = d.getBoundingClientRect();
  if (first.width && last.width && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    d.animate([{ transform: `scale(${first.width / last.width}, ${first.height / last.height})` }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(.2, 1.25, .35, 1)" });
  if (!on) setTimeout(() => $("#islandMini")?.focus({ preventScroll: true }), 50);
  $("#timerTitle").textContent = T("card_pomo");
  d.classList.toggle("left", S().timerSide === "left"); d.classList.toggle("right", S().timerSide !== "left");
  if (on) setTimeout(() => $("#timerDrawer .pomo button, #timerDrawer button")?.focus(), 250);
}
function layMove(id, fn) {
  const L = S().layout, col = L.main.includes(id) ? "main" : "side", arr = L[col], i = arr.indexOf(id);
  fn(L, col, arr, i); S().layout = cleanLayout(L); save(); vt(applyLayout);
}
function setEditing(on) {
  editing = on; document.querySelectorAll(".slot").forEach(sl => { sl.draggable = on; });
  vt(applyLayout);
}
// Drag and drop between and within the two columns.
let layDrag = null;
document.addEventListener("dragstart", e => { const sl = e.target.closest?.(".slot"); if (!editing || !sl) return; layDrag = sl.dataset.card; sl.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", layDrag); });
document.addEventListener("dragend", () => { $$(".slot.dragging").forEach(x => x.classList.remove("dragging")); $$(".col.drop").forEach(c => c.classList.remove("drop")); layDrag = null; });
document.addEventListener("dragover", e => {
  if (!editing || !layDrag) return; const col = e.target.closest?.(".col"); if (!col) return;
  e.preventDefault(); $$(".col.drop").forEach(c => { if (c !== col) c.classList.remove("drop"); }); col.classList.add("drop");
  const after = [...col.querySelectorAll(":scope > .slot:not(.dragging)")].find(sl => e.clientY < sl.getBoundingClientRect().top + sl.offsetHeight / 2);
  const me = $(`.slot[data-card="${layDrag}"]`); if (after) { if (me.nextElementSibling !== after) col.insertBefore(me, after); } else if (col.lastElementChild !== me) col.append(me);
});
document.addEventListener("drop", e => {
  if (!editing || !layDrag) return; e.preventDefault();
  const L = S().layout; L.main = [...$(".col-main").children].map(c => c.dataset.card).filter(Boolean); L.side = [...$(".col-side").children].map(c => c.dataset.card).filter(Boolean);
  S().layout = cleanLayout(L); save(); applyLayout();
});

// ---------- header & switchers ----------
function renderTop() {
  const now = new Date(), name = S().name.trim(), h = now.getHours();
  const g = T(h < 5 ? "greet_night" : h < 12 ? "greet_morning" : h < 18 ? "greet_afternoon" : "greet_evening");
  const dl = dateLocale(), greg = now.toLocaleDateString(dl, { weekday: "long", day: "numeric", month: "long" }), hj = hijri(now);
  const wd = now.toLocaleDateString(dl, { weekday: "long" });
  $("#date").textContent = { greg, hijri: hj ? `${wd} · ${hj}` : greg, hijri_first: hj ? `${wd} · ${hj} · ${now.toLocaleDateString(dl, { day: "numeric", month: "long" })}` : greg }[S().dateShow] || (hj ? `${greg} · ${hj}` : greg);
  { const el = $("#date"), txt = el.textContent, b = document.createElement("bdi"); b.lang = dateLang(); b.dir = dateLang() === "ar" ? "rtl" : "ltr"; b.textContent = txt; el.replaceChildren(b); }
  $("#greet").textContent = `${g}${name ? (S().lang === "ar" ? " يا " : ", ") + name : ""}`;
  $("#q").placeholder = T("search_ph"); $("#q").setAttribute("aria-label", T("search_ph"));
  for (const [id, k] of [["timerBtn", "card_pomo"], ["toolsBtn", "tools"], ["themeBtn", "theme"], ["settingsBtn", "settings"]]) { $("#" + id).setAttribute("aria-label", T(k)); $("#" + id).title = T(k); }
  $("#zenBtn").title = T("focus_mode"); $("#zenBtn").removeAttribute("aria-label"); if ($("#zenLbl")) $("#zenLbl").textContent = T(S().zen ? "zen_exit" : "zen_short");
}
function renderSubbar() {
  $("#spaces").innerHTML = mz.spaces.map((s, i) => `<button role="tab" class="space-pill" data-color="${esc(s.color)}" data-act="space" data-id="${esc(s.id)}" aria-selected="${s.id === SPACE().id}" title="Alt+${i + 1}"><span aria-hidden="true">${esc(s.emoji)}</span>${esc(s.name)}</button>`).join("")
    + `<button class="space-pill add" data-act="space-new" aria-label="${esc(T("space_add"))}" title="${esc(T("space_add"))}">+</button>`;
  const sp = SP(), views = [["today", T("view_today"), "T"], ["projects", T("view_projects"), "P", sp.projects.length], ["ideas", T("view_ideas"), "I", sp.ideas.length], ["journal", T("view_journal"), "J", notes.filter(n => mzDayKey(new Date(n.at)) === mzDayKey()).length]];
  $("#views").innerHTML = views.map(([id, l, key, n]) => `<button role="tab" data-act="view" data-id="${id}" aria-selected="${S().view === id}" title="${key}">${esc(l)}${n ? `<b>${n}</b>` : ""}</button>`).join("");
}
function setView(v) { if (S().view === v) return; vt(() => { S().view = v; save(); applyLayout(); renderSubbar(); renderView(); enter(); }); }
function setSpace(id) { if (!mz.sp[id] || S().space === id) return; vt(() => { S().space = id; addingLink = false; save(); renderSubbar(); renderView(); enter(); }); }
function renderView() {
  const v = S().view;
  if (v === "projects") renderProjects();
  else if (v === "ideas") renderIdeas();
  else if (v === "journal") renderJournal();
  // shortcuts, launchers and tasks always follow the current space, even while another tab is open,
  // so focus mode (which shows them whatever the tab) never shows the previous space
  renderLinks(); renderMixes(); renderToday();
}

// ---------- hero: clock + prayers ----------
// Each prayer gets its own small sky: dawn, high sun, golden afternoon, sunset, night.
const PSKY = (() => {
  const hill = c => `<svg class="phill" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20V10q18-7 36-2t36-2q14-3 28 1v13z" fill="${c}"/></svg>`;
  const body = b => `<svg class="pbody" viewBox="0 0 40 40" aria-hidden="true">${b}</svg>`;
  const sun = (c, glow) => `<circle cx="20" cy="20" r="17" fill="${glow}" opacity=".45"/><circle cx="20" cy="20" r="9.5" fill="${c}"/>`;
  return {
    fajr: body(sun("#ffd9a8", "#ffb9a0")) + hill("rgba(28,20,58,.6)"),
    dhuhr: body(`<g stroke="#ffcf2e" stroke-width="2.4" stroke-linecap="round"><path d="M20 2v4M20 34v4M2 20h4M34 20h4M7.5 7.5l2.8 2.8M29.7 29.7l2.8 2.8M32.5 7.5l-2.8 2.8M10.3 29.7l-2.8 2.8"/></g><circle cx="20" cy="20" r="8.5" fill="#ffd23f"/>`) + hill("rgba(255,255,255,.6)"),
    asr: body(sun("#fff1b8", "#fff3c4")) + hill("rgba(120,52,10,.3)"),
    maghrib: body(sun("#ffcf6b", "#ffb067")) + hill("rgba(58,16,58,.65)"),
    isha: body(`<mask id="pmoon"><rect width="40" height="40" fill="#fff"/><circle cx="26" cy="14" r="9.5" fill="#000"/></mask><circle cx="20" cy="20" r="10" fill="#f4ecd0" mask="url(#pmoon)"/>`) + hill("rgba(0,0,0,.35)"),
  };
})();
const isPrayed = k => !!prayed[mzDayKey()]?.[k];
function currentPrayer(now, t) { let cur = null; for (const [k] of P.PRAYERS) if (t[k] <= now) cur = { key: k, at: t[k] }; return cur; }
function renderHero() {
  const now = new Date(), np = nextPrayer(now), t = np.times, cur = currentPrayer(now, t);
  const since = cur ? Math.floor((now - cur.at) / 60000) : 0;
  const isNow = cur && since < 40 && !isPrayed(cur.key);
  $("#next").className = `next${isNow ? " now" : ""}`;
  $("#next").innerHTML = isNow ? `
    <span class="sticker s-mint">${esc(T("its_time"))}</span>
    <div class="next-name">${esc(pName(cur.key))}</div>
    <div class="row"><button class="next-count pray-now" data-act="pray" data-key="${cur.key}">${esc(T("i_prayed"))}</button>${S().athan.on && since < 6 ? `<button class="chip-btn" data-act="athan-stop">${esc(T("stop_athan"))}</button>` : ""}</div>
    <span class="mono-label">${esc(since ? T("started_ago", { n: since }) : T("started_now"))} · ${esc(T("then_at", { name: pName(np.key), time: fmt(np.at) }))}</span>` : `
    <span class="sticker s-yellow">${esc(T("next_prayer"))}${np.tomorrow ? ` · ${esc(T("tomorrow"))}` : ""}</span>
    <div class="next-name">${esc(pName(np.key))}</div>
    <div class="next-count"><bdi>${countText(np.at - now)}</bdi></div>
    <span class="mono-label">${esc(T("at_time", { time: `${fmt(np.at)} ${ampm(np.at)}` }))}</span>`;
  $("#prayers").innerHTML = P.PRAYERS.map(([k, en, ar]) => {
    const started = t[k] <= now, done = isPrayed(k), isNext = k === np.key && !np.tomorrow;
    const cls = `pcell ${started && !done ? "past" : ""} ${done ? "prayed" : ""} ${isNext ? "is-next" : ""}`;
    const inner = `${PSKY[k] || ""}<span class="dot" data-color="${TINT[k]}">${done ? "✓" : ""}</span><span class="pname"><b>${S().lang === "ar" ? ar : en}</b><span class="arabic">${S().lang === "ar" ? "" : ar}</span></span><span class="ptime"><bdi>${fmt(t[k])}</bdi><small>${ampm(t[k])}</small></span>`;
    return started
      ? `<button class="${cls}" data-act="pray" data-key="${k}" data-k="${k}" aria-pressed="${done}" title="${esc(done ? T("prayed_undo") : T("mark_prayed"))}">${inner}</button>`
      : `<div class="${cls}" data-k="${k}">${inner}</div>`;
  }).join("");
  const count = P.PRAYERS.filter(([k]) => isPrayed(k)).length;
  $("#heroFoot").innerHTML = `<button class="chip-btn" data-act="settings" title="${esc(T("change_location"))}">📍 ${esc(S().city || T("set_location"))}</button>
    <span class="mono-label">${esc(T("prayed_count", { n: count }))}</span>
    <span class="mono-label">${esc(T("sunrise", { time: `${fmt(t.sunrise)} ${ampm(t.sunrise)}` }))}</span>
    <span class="hero-links" id="heroLinks"></span>`;
  heroLinks();
}
async function togglePrayed(key) {
  const day = mzDayKey(); prayed[day] ||= {};
  prayed[day][key] = !prayed[day][key];
  await store.set({ prayed }); renderHero(); renderWird(); flash(`.pcell[data-key="${key}"] .dot`, "pop");
  if (prayed[day][key]) A["athan-stop"]();
  if (prayed[day][key]) toast(T("prayed_toast", { name: pName(key) }));
}

// ---------- Quran player ----------
const player = { n: 0, data: null, audio: null, loop: true, cache: new Map() };
const dayAyah = () => 1 + ((dayNum() * 7919) % 6236);
const reciter = () => RECITERS.find(r => r[0] === S().reciter) || RECITERS[0];
async function fetchAyah(n) {
  const ed = S().translation, key = `${n}|${ed}`;
  if (player.cache.has(key)) return player.cache.get(key);
  if (n === dayAyah() && verse && verse.day === mzDayKey() && verse.ed === ed && verse.n === n && verse.page) return verse;
  const eds = ["quran-uthmani"].concat(ed !== "none" ? [ed] : []);
  const j = await (await fetch(`https://api.alquran.cloud/v1/ayah/${n}/editions/${eds.join(",")}`)).json();
  if (j.code !== 200 || !Array.isArray(j.data)) throw new Error("bad response");
  const a = j.data[0], tr = j.data[1];
  const v = { day: mzDayKey(), ed, n, ar: String(a.text || ""), tr: String(tr?.text || ""), surahEn: String(a.surah?.englishName || ""), surahAr: String(a.surah?.name || ""), surahNum: Number(a.surah?.number) || 0, ayah: Number(a.numberInSurah) || 0, ayahs: Number(a.surah?.numberOfAyahs) || 0,
    surahTr: String(a.surah?.englishNameTranslation || ""), rev: String(a.surah?.revelationType || ""), juz: Number(a.juz) || 0, page: Number(a.page) || 0, hq: Number(a.hizbQuarter) || 0, sajda: !!a.sajda };
  player.cache.set(key, v);
  if (n === dayAyah()) { verse = v; store.set({ verse }); }
  return v;
}
async function loadVerse(n) {
  if (!W().verse) return;
  const s = S(), useQuran = s.inspiration === "quran" || (s.inspiration === "both" && dayNum() % 2 === 0);
  if (!useQuran) { stopAudio(); renderReminder(); return; }
  n = ((n || player.n || dayAyah()) - 1 + 6236) % 6236 + 1;
  player.n = n;
  if (!player.data) $("#verse").innerHTML = `<p class="muted" style="margin:0">${esc(T("loading_verse"))}</p>`;
  try { player.data = await fetchAyah(n); } catch { if (player.data) toast(T("verse_failed")); }
  if (player.data) renderPlayer(); else renderReminder();
}
// Jump to any surah and ayah; the daily verse is one tap away.
let versePick = false;
function versePicker(v, isDay) {
  const ar = S().lang === "ar", s = v.surahNum || 1, max = MZ_SURAHS[s - 1][2];
  const QUICK = [18, 36, 55, 56, 67, 1];
  return `<form class="verse-pick" data-form="verse-go">
    <div class="vp-row">
      <label class="vp-box vp-s"><span class="vp-lbl">${esc(T("vp_surah"))}</span><select id="vpS">${MZ_SURAHS.map(([a, e], i) => `<option value="${i + 1}" ${i + 1 === s ? "selected" : ""}>${digits(i + 1)}. ${esc(ar ? a : `${e} · ${a}`)}</option>`).join("")}</select></label>
      <div class="vp-box vp-a"><span class="vp-lbl">${esc(T("vp_ayah"))} <small id="vpMax">/ ${digits(max)}</small></span>
        <div class="vp-step"><button type="button" data-act="vp-step" data-d="-1" aria-label="−">−</button><input id="vpA" type="number" min="1" max="${max}" value="${v.ayah || 1}" inputmode="numeric" aria-label="${esc(T("vp_ayah"))}"><button type="button" data-act="vp-step" data-d="1" aria-label="+">+</button></div></div>
      <button class="btn primary vp-go">${esc(T("vp_go"))}</button>
    </div>
    <div class="vp-quick">${QUICK.map(n => `<button type="button" class="vp-chip" data-act="vp-quick" data-s="${n}" aria-pressed="${n === s}">${esc(ar ? MZ_SURAHS[n - 1][0] : MZ_SURAHS[n - 1][1])}</button>`).join("")}${isDay ? "" : `<button type="button" class="vp-chip vp-today" data-act="verse-today">↺ ${esc(T("vp_today"))}</button>`}</div>
  </form>`;
}
function renderPlayer() { // the verse as a mushaf page: surah band, details, where it sits in the Quran
  const v = player.data, a = player.audio, reciting = a && !a.paused, isDay = v.n === dayAyah(), ar = S().lang === "ar";
  const n = x => digits(x), hizb = Math.ceil((v.hq || 0) / 4);
  const fact = (label, val, of, pct) => `<div class="fact"><span>${esc(label)}</span><b>${n(val)}<small> / ${n(of)}</small></b><i style="--p:${Math.max(3, Math.min(100, pct))}%"></i></div>`;
  const el = $("#verse"); el.className = `card verse mushaf${reciting ? " reciting" : ""}`;
  el.innerHTML = `
    <header class="surah-band"><button type="button" class="band-btn" data-act="verse-pick" aria-expanded="${versePick}" title="${esc(T("vp_pick"))}"><h2 lang="ar" dir="rtl">${esc(v.surahAr)}</h2><span class="band-caret" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></span></button></header>
    ${versePick ? versePicker(v, isDay) : ""}
    <div class="mushaf-meta">
      <span class="sticker ${isDay ? "s-lilac" : "s-mint"}">${esc(isDay ? T("verse_day") : T("reading"))}</span>
      <span class="meta-line">${ar ? `<b lang="ar">${esc(v.surahAr)}</b> · ${esc(digits(v.surahNum))}` : `<b>${esc(v.surahEn)}</b>${v.surahTr ? ` · ${esc(v.surahTr)}` : ""}`}${v.rev ? ` · ${esc(T(v.rev === "Medinan" ? "medinan" : "meccan"))}` : ""}${v.sajda ? ` · <span class="sajda">۩ ${esc(T("sajda"))}</span>` : ""}</span>
      <span class="row">
        <button class="icon-btn small" data-act="verse-pick" aria-label="${esc(T("vp_pick"))}" title="${esc(T("vp_pick"))}" aria-expanded="${versePick}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h10M5 18h6"/><circle cx="18" cy="17" r="3"/><path d="M20.2 19.2L22 21"/></svg></button>
        <button class="icon-btn small" data-act="verse-fs" aria-label="${esc(T("vf_open"))}" title="${esc(T("vf_open"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
        <button class="icon-btn small" data-act="verse-copy" aria-label="${esc(T("copy"))}" title="${esc(T("copy"))}">${ICON.copy}</button>
        <a class="icon-btn small" href="https://quran.com/${v.surahNum}/${v.ayah}" target="_blank" rel="noopener" aria-label="${esc(T("read"))}" title="${esc(T("read"))}">${ICON.open}</a>
      </span>
    </div>
    <p class="ar${v.ar.length > 520 ? " xlong" : v.ar.length > 260 ? " long" : ""}" lang="ar" dir="rtl">${ayahWords(v)} <span class="ayah-no">${arNum(v.ayah)}</span></p>
    ${v.tr ? `<p class="tr" dir="auto" lang="${esc(v.ed.split(".")[0])}">${esc(v.tr)}</p>` : ""}
    <div class="facts">
      ${fact(T("juz", { n: "" }).trim(), v.juz || 1, 30, ((v.juz || 1) / 30) * 100)}
      ${fact(T("hizb", { n: "" }).trim(), hizb || 1, 60, ((hizb || 1) / 60) * 100)}
      ${fact(T("page_n", { n: "" }).trim(), v.page || 1, 604, ((v.page || 1) / 604) * 100)}
      ${fact(T("ayah_of", { n: "", t: "" }).replace(/\s*(of|sur|من)?\s*$/, "").trim(), v.ayah, v.ayahs, (v.ayah / Math.max(1, v.ayahs)) * 100)}
    </div>
    <footer class="recite">
      <button class="icon-btn nav" data-act="ayah-prev" aria-label="${esc(T("prev_ayah"))}" title="${esc(T("prev_ayah"))}">${ICON.chev}</button>
      <button class="listen-pill ${reciting ? "on" : ""}" data-act="verse-play"><span class="fill" id="plBar"></span><span class="lbl">${reciting ? ICON.pause : ICON.play}<span>${esc(reciting ? T("pause") : T("listen"))}</span></span></button>
      <select class="mini-select reciter-pick" data-set="reciter" aria-label="${esc(T("reciter"))}" title="${esc(T("reciter"))}">${RECITERS.map(([id, n]) => opt(id, S().reciter, reciterName(id, n))).join("")}</select>
      <button class="icon-btn nav fwd" data-act="ayah-next" aria-label="${esc(T("next_ayah"))}" title="${esc(T("next_ayah"))}">${ICON.chev}</button>
      <label class="keep" title="${esc(T("keep_playing"))}"><input type="checkbox" data-act="ayah-loop" ${player.loop ? "checked" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg><span>${esc(T("keep_playing"))}</span></label>
    </footer>
    <div class="wird-row" id="wirdRow"></div>`;
  updateProgress();
  renderWird();
  if (verseFs) renderVerseFs();
  requestAnimationFrame(fitVerse);
}
// Focus view: a short ayah grows to use the card's free space instead of leaving it empty.
function fitVerse() {
  const card = $("#verse"), p = card?.querySelector(":scope > .ar"); if (!p) return;
  p.style.fontSize = "";
  if (!document.body.classList.contains("zen") || !card.clientHeight) return;
  const cs = getComputedStyle(card), gap = parseFloat(cs.rowGap) || 0;
  let used = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  for (const k of card.children) if (k !== p && k.offsetParent !== null && getComputedStyle(k).position !== "absolute") { const m = getComputedStyle(k); used += k.offsetHeight + gap + parseFloat(m.marginTop) + parseFloat(m.marginBottom); }
  const room = Math.min(card.clientHeight, innerHeight - card.getBoundingClientRect().top - 14);
  const free = room - used - 8, base = parseFloat(getComputedStyle(p).fontSize);
  if (free < 80) return;
  if (p.scrollHeight > free) { // too long for the card: shrink until it fits (down to a readable minimum)
    let lo = 20, hi = base;
    for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; p.style.fontSize = mid + "px"; if (p.scrollHeight <= free) lo = mid; else hi = mid; }
    p.style.fontSize = Math.floor(lo) + "px"; return;
  }
  if (free < 80) return;
  let lo = base, hi = 104;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; p.style.fontSize = mid + "px"; if (p.scrollHeight <= free && p.scrollWidth <= p.clientWidth + 1) lo = mid; else hi = mid; }
  p.style.fontSize = lo > base + 2 ? Math.floor(lo) + "px" : "";
}
function updateProgress() { paintFollow(); }
// Follow along: the word being recited lights up. The audio has no word timings, so each word gets
// a share of the clip by its letter count (a close estimate, not exact). Click a word to jump there.
function ayahWords(v) { return v.ar.split(/\s+/).filter(Boolean).map((w, i) => `<span class="vw" data-w="${i}">${esc(w)}</span>`).join(" "); }
function wordCuts(v) {
  if (v._cuts) return v._cuts;
  const ws = v.ar.split(/\s+/).filter(Boolean);
  const wt = ws.map(w => { const letters = w.replace(/[ً-ٰٟۖ-ۭـ]/g, "").length; return letters + 1.5 + (/[ۖ-ۜ]/.test(w) ? 4 : 0); });
  const tot = wt.reduce((a, b) => a + b, 0) || 1; let acc = 0;
  return (v._cuts = wt.map(x => (acc += x) / tot));
}
const ayahSpan = d => { const lead = Math.min(0.6, d * 0.05), tail = Math.min(1, d * 0.07); return [lead, Math.max(0.1, d - lead - tail)]; };
function wordAt(v, t, d) {
  const [lead, len] = ayahSpan(d), f = (t - lead) / len, cuts = wordCuts(v);
  if (f <= 0) return 0;
  const i = cuts.findIndex(c => f < c); return i < 0 ? cuts.length - 1 : i;
}
function wordStart(v, i, d) { const [lead, len] = ayahSpan(d), cuts = wordCuts(v); return lead + (i ? cuts[i - 1] : 0) * len; }
let followRaf = 0, followCur = -2;
function paintFollow() {
  const a = player.audio, v = player.data;
  if (a && v && a._n === v.n) segTick(a);
  let pct = 0, cur = -1;
  if (a && v && a._n === v.n && !a._done) {
    if (a._seg) {
      const q = a._seg, t = a.currentTime * 1000;
      pct = Math.max(0, Math.min(1, (t - q.from) / (q.to - q.from)));
      if (t > 0 && (t >= q.from - 50 || !a.paused)) {
        let k = -1; for (let i = 0; i < q.segs.length; i++) if (q.segs[i][1] <= t + 40) k = i;
        cur = k >= 0 ? segTokens(v, q)[k] : -1;
      }
    } else if (a.duration) {
      pct = a.currentTime / a.duration;
      if (!a.ended && (a.currentTime > 0 || !a.paused)) cur = wordAt(v, a.currentTime, a.duration);
    }
  }
  for (const b of $$("#plBar, #vfBar")) b.style.inlineSize = `${pct * 100}%`;
  const ring = $("#vfRing"); if (ring) ring.style.strokeDashoffset = String(1 - pct);
  if (!v) return;
  for (const p of $$(".verse .ar, .vf-ar")) {
    p.classList.toggle("following", cur >= 0);
    for (const w of p.querySelectorAll(".vw")) { const i = Number(w.dataset.w); w.classList.toggle("on", i === cur); w.classList.toggle("done", cur >= 0 && i < cur); }
  }
  if (cur !== followCur && cur >= 0) { const w = $(`#verseFs .vw[data-w="${cur}"]`); w?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  followCur = cur;
}
function follow() {
  cancelAnimationFrame(followRaf);
  const step = () => { paintFollow(); const a = player.audio; if (a && !a.paused && !a._dead) followRaf = requestAnimationFrame(step); };
  step();
}
// play / pause only touch the buttons, so a selection in the verse is not lost
function syncPlayUI() {
  const a = player.audio, on = !!(a && !a.paused);
  $("#verse")?.classList.toggle("reciting", on);
  for (const b of $$('[data-act="verse-play"]')) {
    b.classList.toggle("on", on);
    const l = b.querySelector(".lbl");
    if (l) l.innerHTML = `${on ? ICON.pause : ICON.play}<span>${esc(T(on ? "pause" : "listen"))}</span>`;
    else { b.innerHTML = on ? ICON.pause : ICON.play; b.setAttribute("aria-label", T(on ? "pause" : "listen")); }
  }
  paintFollow();
}
document.addEventListener("click", e => {
  const w = e.target.closest?.(".vw"); if (!w) return;
  const sel = getSelection(); if (sel && !sel.isCollapsed) return;
  const a = player.audio, v = player.data;
  if (!a || !v || a._n !== v.n || !(a._seg || a.duration)) return;
  const i = Number(w.dataset.w);
  if (a._seg) { const k = segTokens(v, a._seg).indexOf(i); if (k < 0) return; a._done = false; a.currentTime = a._seg.segs[k][1] / 1000; }
  else a.currentTime = wordStart(v, i, a.duration);
  paintFollow();
});
// Full screen: one ayah, large, on the home photo or the mushaf paper.
let verseFs = false, vfFull = false;
function renderVerseFs() {
  const v = player.data; if (!verseFs || !v) return;
  let el = $("#verseFs"), fresh = false;
  if (!el) { el = document.createElement("div"); el.id = "verseFs"; el.className = "verse-fs"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); document.body.append(el); fresh = true; }
  const pb = document.documentElement.classList.contains("photo-bg") ? $(".page-bg")?.style.backgroundImage || "" : "";
  el.classList.toggle("photo", !!pb); el.style.setProperty("--vf-img", pb || "none");
  const a = player.audio, on = !!(a && !a.paused && a._n === v.n), ar = S().lang === "ar", n = x => digits(x);
  el.setAttribute("aria-label", `${v.surahEn} ${v.surahNum}:${v.ayah}`);
  const size = v.ar.length > 520 ? " xlong" : v.ar.length > 260 ? " long" : "";
  const exact = !!QDC[S().reciter];
  el.innerHTML = `
    <header class="vf-top">
      <button class="vf-btn vf-x" data-act="verse-fs" aria-label="${esc(T("vf_close"))}" title="${esc(T("vf_close"))} (Esc)">${ICON.x}</button>
      <div class="vf-title">
        <span class="vf-surah" lang="ar" dir="rtl"><i aria-hidden="true">۞</i>${esc(v.surahAr)}<i aria-hidden="true">۞</i></span>
        <span class="vf-meta">${ar ? "" : `${esc(v.surahEn)} · `}${esc(T("ayah_of", { n: n(v.ayah), t: n(v.ayahs || "") }))} · ${esc(T("juz", { n: n(v.juz || 1) }))}</span>
      </div>
      <span class="vf-sp" aria-hidden="true"></span>
    </header>
    <main class="vf-body">
      <p class="ar vf-ar${size}" lang="ar" dir="rtl">${ayahWords(v)} <span class="ayah-no">${arNum(v.ayah)}</span></p>
      ${v.tr ? `<p class="tr vf-tr" dir="auto" lang="${esc(v.ed.split(".")[0])}">${esc(v.tr)}</p>` : ""}
    </main>
    <footer class="vf-bar">
      <span class="vf-rec">${esc(reciterName(reciter()[0], reciter()[1]))}${exact ? ` <b title="${esc(T("vf_exact"))}">● ${esc(T("vf_exact"))}</b>` : ""}</span>
      <div class="vf-ctl">
        <button class="vf-btn vf-nav" data-act="ayah-prev" aria-label="${esc(T("prev_ayah"))}" title="${esc(T("prev_ayah"))}">${ICON.prev}</button>
        <button class="vf-btn vf-play ${on ? "on" : ""}" data-act="verse-play" aria-label="${esc(T(on ? "pause" : "listen"))}">${on ? ICON.pause : ICON.play}</button>
        <svg class="vf-ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37" pathLength="1"/><circle id="vfRing" cx="40" cy="40" r="37" pathLength="1"/></svg>
        <button class="vf-btn vf-nav fwd" data-act="ayah-next" aria-label="${esc(T("next_ayah"))}" title="${esc(T("next_ayah"))}">${ICON.next}</button>
      </div>
      <button class="vf-loop" data-act="vf-loop" aria-pressed="${!!player.loop}" title="${esc(T("keep_playing"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg><span>${esc(T("keep_playing"))}</span></button>
    </footer>`;
  paintFollow();
  if (fresh) { el.tabIndex = -1; el.focus(); }
}
function verseFsOpen(open) {
  verseFs = open;
  if (open) {
    renderVerseFs();
    document.documentElement.requestFullscreen?.().then(() => { vfFull = true; }).catch(() => {});
  } else {
    $("#verseFs")?.remove();
    if (vfFull && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    vfFull = false; $('#verse [data-act="verse-fs"]')?.focus();
  }
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && verseFs && vfFull) { vfFull = false; verseFsOpen(false); } });
// Exact word timings: quran.com publishes, for these reciters, the whole-surah recording with the start and end of
// every word. We play that recording from the ayah's start, so the highlight follows the voice word by word.
const QDC = { "ar.alafasy": 7, "ar.husary": 6, "ar.minshawi": 9, "ar.abdulbasitmurattal": 2, "ar.abdurrahmaansudais": 3, "ar.saoodshuraym": 10, "ar.shaatree": 4, "ar.hanirifai": 5 };
const qdcCache = new Map();
async function qdcVerse(v) {
  const id = QDC[S().reciter]; if (!id || !v?.surahNum) return null;
  const key = id + ":" + v.surahNum;
  let c = qdcCache.get(key);
  if (!c) {
    c = fetch(`https://api.qurancdn.com/api/qdc/audio/reciters/${id}/audio_files?chapter=${v.surahNum}&segments=true`, { signal: AbortSignal.timeout(8000) })
      .then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)))
      .then(d => { const f = d.audio_files?.[0]; if (!f || !/^https:\/\//.test(f.audio_url)) throw new Error("no audio"); return { url: f.audio_url, m: new Map((f.verse_timings || []).map(t => [t.verse_key, t])) }; });
    qdcCache.set(key, c); c.catch(() => qdcCache.delete(key));
  }
  try {
    const { url, m } = await c, t = m.get(`${v.surahNum}:${v.ayah}`);
    if (!t || !(t.timestamp_to > t.timestamp_from)) return null;
    const segs = (t.segments || []).filter(x => x.length >= 3).map(x => [Number(x[0]), Number(x[x.length - 2]), Number(x[x.length - 1])]).filter(x => x.every(Number.isFinite));
    return segs.length ? { url, from: Number(t.timestamp_from), to: Number(t.timestamp_to), segs } : null;
  } catch { return null; }
}
// which word span each timed word lights up (tokens that are only pause marks are skipped; a leading basmala is left out)
function segTokens(v, q) {
  if (q._map && q._v === v) return q._map;
  const li = []; v.ar.split(/\s+/).filter(Boolean).forEach((w, i) => { if (/[ء-يٱ-ۓ]/.test(w)) li.push(i); });
  const maxPos = Math.max(...q.segs.map(x => x[0])), off = Math.max(0, li.length - maxPos);
  q._v = v; return (q._map = q.segs.map(x => li[off + x[0] - 1] ?? -1));
}
let playTok = 0;
function stopAudio() { playTok++; const a = player.audio; if (!a) return; a._dead = true; player.audio = null; a.pause(); a.removeAttribute("src"); a.load(); }
async function playAyah() {
  const v = player.data; if (!v) return;
  const cur = player.audio;
  if (cur && cur._n === v.n) {
    if (cur.paused) { if (cur._seg && cur._done) { cur.currentTime = cur._seg.from / 1000; cur._done = false; } cur.play().catch(() => {}); }
    else cur.pause();
    return;
  }
  stopAudio();
  const tok = playTok;
  $$('[data-act="verse-play"]').forEach(b => b.classList.add("loading"));
  const q = await qdcVerse(v);
  $$('[data-act="verse-play"]').forEach(b => b.classList.remove("loading"));
  if (tok !== playTok || player.data !== v) return;
  const [ed, , br] = reciter();
  const a = new Audio(q ? `${q.url}#t=${(q.from / 1000).toFixed(2)}` : `https://cdn.islamic.network/quran/audio/${br}/${ed}/${v.n}.mp3`);
  a._n = v.n; a._seg = q; a.preload = "auto";
  if (q) a.addEventListener("loadedmetadata", () => { if (Math.abs(a.currentTime * 1000 - q.from) > 300) a.currentTime = q.from / 1000; }, { once: true });
  a.volume = Number(S().sound.volume) || 0.8;
  const live = fn => () => { if (!a._dead) fn(); };
  a.addEventListener("play", live(() => { syncPlayUI(); follow(); })); a.addEventListener("pause", live(syncPlayUI));
  a.addEventListener("play", () => audioFocus("quran", true)); for (const ev of ["pause", "ended", "error"]) a.addEventListener(ev, () => audioFocus("quran", false));
  a.addEventListener("timeupdate", live(updateProgress));
  a.addEventListener("ended", live(async () => { if (a._seg) { a.currentTime = a._seg.to / 1000; return segTick(a, true); } if (player.loop) { await loadVerse(player.n + 1); playAyah(); } else renderPlayer(); }));
  a.addEventListener("error", live(() => { toast(T("audio_failed")); stopAudio(); renderPlayer(); }));
  player.audio = a; a.play().catch(() => {});
}
// The surah recording keeps going past the ayah: stop at its end, or with "keep playing" glide on to the next one.
function segTick(a, force) {
  if (!a._seg || a._dead || a._adv || (a.paused && !force) || a._done) return;
  if (!force && a.currentTime * 1000 < a._seg.to - 60) return;
  a._adv = true;
  (async () => {
    if (player.loop) {
      const ch = player.data?.surahNum;
      await loadVerse(player.n + 1);
      const v = player.data;
      if (!a._dead && v && v.surahNum === ch && !a.ended) {
        const q = await qdcVerse(v);
        if (q && !a._dead) { a._n = v.n; a._seg = q; if (Math.abs(a.currentTime * 1000 - q.from) > 500) a.currentTime = q.from / 1000; a._adv = false; syncPlayUI(); follow(); return; }
      }
      if (!a._dead) { stopAudio(); playAyah(); }
    } else { a._done = true; a._adv = false; a.pause(); paintFollow(); }
  })();
}
function renderReminder() {
  const list = self.MZ_REMINDERS, i = (dayNum() + reminderShift) % list.length, el = $("#verse");
  el.className = "card verse reminder-card";
  el.innerHTML = `<span class="sticker s-yellow tilt">${esc(T("reminder_day"))}</span>
    <p class="reminder"><span class="qmark" aria-hidden="true">“</span>${esc(list[i])}</p>
    <div class="row" style="justify-content:space-between"><span class="mono-label">${esc(T("mizan_reminders"))} · ${pad(i + 1)}</span><button class="btn small" data-act="reminder-next">${esc(T("another"))}</button></div>
    <div class="wird-row" id="wirdRow"></div>`;
  renderWird();
}

// ---------- wird ----------
// A day on the path has four parts: wird, the five prayers, morning + evening athkar, and dhikr (100+ in the day).
const DHIKR_GOAL = 100;
function dayParts(key) {
  const d = wirdDay(key), h = ath.hist?.[key] || {}, pr = P.PRAYERS.filter(([k]) => prayed[key]?.[k]).length;
  const parts = { w: d.met ? 1 : Math.min(1, d.read / (Number(S().wird.goal) || 10)), p: pr / 5, a: ((h.m ? 1 : 0) + (h.e ? 1 : 0)) / 2, d: Math.min(1, (h.t || 0) / DHIKR_GOAL) };
  return { ...parts, read: d.read, pr, ath: (h.m ? 1 : 0) + (h.e ? 1 : 0), dh: h.t || 0, full: parts.w >= 1 && parts.p >= 1 && parts.a >= 1 && parts.d >= 1, score: [parts.w, parts.p, parts.a, parts.d].filter(x => x >= 1).length };
}
function wirdDay(key) { const g = Number(S().wird.goal) || 10, read = wird.log[key] || 0, five = P.PRAYERS.every(([k]) => prayed[key]?.[k]); return { read, met: read >= g, five }; }
function streak() {
  let d = mzDayKey(), n = 0;
  if (!wirdDay(d).met) d = addDays(d, -1);
  while (wirdDay(d).met && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
let wirdOpen = true;
// ---------- body: water + stretch ----------
let bodyMine = false, bodyKey = "", bodyDueAt = {};
function saveBody() {
  const keep = Object.keys(body).filter(k => /^\d{4}-\d\d-\d\d$/.test(k)).sort().slice(0, -60); keep.forEach(k => delete body[k]);
  bodyMine = true; store.set({ body }).finally(() => setTimeout(() => (bodyMine = false), 50));
}
function bodyLog(kind, n) {
  const k = mzDayKey(), d = body[k] ||= { water: 0, stretch: 0 };
  d[kind] = Math.max(0, (d[kind] || 0) + n);
  if (n > 0) { body[kind === "water" ? "lastWater" : "lastStretch"] = Date.now(); delete body[kind === "water" ? "snoozeW" : "snoozeS"]; }
  saveBody(); renderBody(true); renderWird();
  flash(`.bd-tab.${kind} .bd-face`, "bump");
  if (n > 0 && S().sound?.chime !== false) try { globalThis.MZSound?.chime(kind, S().sound?.volume); } catch {}
  if (EXT && n > 0) chrome.notifications?.getAll?.(all => Object.keys(all || {}).filter(id => id.startsWith(`body|${kind}`)).forEach(id => chrome.notifications.clear(id)));
  if (n > 0 && kind === "water" && d.water === (Number(S().waterGoal) || 8)) toast(T("bd_water_goal"));
}
function bodyState() {
  const now = Date.now(), k = mzDayKey(), d = body[k] || {}, s = S();
  if (mzBodyFresh(body, now)) saveBody();
  const sinceS = (now - body.lastStretch) / 60000, nextS = mzBodyNext(body, s, "stretch", now), nextW = mzBodyNext(body, s, "water", now);
  const onBreak = pomo?.status === "running" && pomo.mode !== "focus";
  const dueS = now >= nextS || (onBreak && sinceS >= 15 && now > (body.snoozeS || 0));
  const dueW = now >= nextW && (d.water || 0) < (Number(s.waterGoal) || 8);
  // a due reminder opens for 30 s, then folds back to a pulsing tab
  const peek = (k, due) => { if (!due) { delete bodyDueAt[k]; return false; } bodyDueAt[k] ||= now; return now - bodyDueAt[k] < 30000; };
  return { water: d.water || 0, stretch: d.stretch || 0, goal: Number(s.waterGoal) || 8, inS: Math.max(0, Math.ceil((nextS - now) / 60000)), quiet: (d => d.getHours() === 7 && d.getMinutes() === 0 && nextS - now > 3600000)(new Date(nextS)), nextS, dueS, dueW, peekS: peek("s", dueS), peekW: peek("w", dueW) };
}
const BD_GLASS = p => `<svg class="bd-glass" viewBox="0 0 28 36" aria-hidden="true"><defs><clipPath id="bdCup"><path d="M4 3h20l-2.6 29a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z"/></clipPath></defs><g clip-path="url(#bdCup)"><rect x="0" y="${(34 - 31 * p).toFixed(1)}" width="28" height="36" fill="#5ab8ff"/><path d="M0 ${(34 - 31 * p).toFixed(1)}q3.5-2 7 0t7 0 7 0 7 0v2H0z" fill="#9bd5ff"/></g><path d="M4 3h20l-2.6 29a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const BD_STRETCH = `<svg class="bd-man" viewBox="0 0 32 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="9" r="3.4"/><path d="M16 13v10M16 15l-8-10M16 15l8-10M16 23l-5 10M16 23l5 10"/></svg>`;
// 45 -> "45m", 95 -> "1h 35m" (unit in the page language)
const bdDur = m => m >= 60 ? `${digits(Math.floor(m / 60))}${T("bd_h")}${m % 60 ? ` ${digits(m % 60)}${T("bd_m")}` : ""}` : `${digits(m)}${T("bd_m")}`;
function renderBody(force) {
  let d = $("#bodyDock");
  if (!mz || !W().body) { if (d) d.hidden = true; return; }
  const st = bodyState(), key = JSON.stringify([st, S().lang, S().timerSide]);
  if (d && !force && key === bodyKey) return; bodyKey = key;
  if (!d) { d = document.createElement("aside"); d.id = "bodyDock"; d.className = "body-dock"; d.setAttribute("aria-label", T("bd_title")); document.body.append(d); }
  d.hidden = false;
  d.classList.toggle("left", S().timerSide !== "left"); d.classList.toggle("right", S().timerSide === "left");
  const pct = Math.min(1, st.water / st.goal);
  d.innerHTML = `
    <section class="bd-tab water ${st.dueW ? "due" : ""} ${st.peekW ? "peek" : ""} ${pct >= 1 ? "met" : ""}">
      <button class="bd-face" data-act="bd-water" data-n="1" title="${esc(T("bd_add"))}" aria-label="${esc(T("bd_add"))} · ${esc(T("bd_water_n", { n: st.water, g: st.goal }))}">
        ${BD_GLASS(pct)}<b><bdi>${digits(st.water)}/${digits(st.goal)}</bdi></b><span class="bd-plus" aria-hidden="true">+</span>
      </button>
      <div class="bd-panel" dir="${S().lang === "ar" ? "rtl" : "ltr"}">
        <strong>${esc(st.dueW ? T("bd_drink") : T("bd_water"))}</strong>
        <span>${esc(T("bd_water_n", { n: digits(st.water), g: digits(st.goal) }))}</span>
        <div class="bd-acts"><button class="bd-btn main" data-act="bd-water" data-n="1">${esc(T("bd_add"))}</button><button class="bd-btn" data-act="bd-water" data-n="-1" aria-label="−1">−</button>${st.dueW ? `<button class="bd-btn" data-act="bd-snooze" data-k="water">${esc(T("bd_snooze"))}</button>` : ""}</div>
      </div>
    </section>
    <section class="bd-tab stretch ${st.dueS ? "due" : ""} ${st.peekS ? "peek" : ""}">
      <button class="bd-face" data-act="bd-stretch" title="${esc(T("bd_stand"))}" aria-label="${esc(T("bd_stretch"))} · ${esc(T("bd_done"))}">
        ${BD_STRETCH}<b dir="ltr">${st.dueS ? "!" : st.quiet ? `🌙<br>${fmt(new Date(st.nextS))}` : bdDur(st.inS)}</b>
      </button>
      <div class="bd-panel" dir="${S().lang === "ar" ? "rtl" : "ltr"}">
        <strong>${esc(st.dueS ? T("bd_stand") : T("bd_stretch"))}</strong>
        <span>${esc(st.dueS ? T("bd_stand_sub") : st.quiet ? T("bd_rest", { t: fmt(new Date(st.nextS)) }) : T("bd_stretch_in", { m: bdDur(st.inS) }))} · ${esc(T("bd_stretch_n", { n: digits(st.stretch) }))}</span>
        <div class="bd-acts"><button class="bd-btn main" data-act="bd-stretch">✓ ${esc(T("bd_done"))}</button>${st.dueS ? `<button class="bd-btn" data-act="bd-snooze" data-k="stretch">${esc(T("bd_snooze"))}</button>` : ""}</div>
      </div>
    </section>`;
}
function todayLegend(k) {
  const q = dayParts(k), b = body[k] || {}, goal = Number(S().wird.goal) || 10, wg = Number(S().waterGoal) || 8;
  const item = (cls, ic, label, val, pct) => `<span class="wl ${cls} ${pct >= 1 ? "ok" : ""}" style="--f:${Math.min(1, pct).toFixed(2)}" title="${esc(label)}"><i aria-hidden="true">${ic}</i><span>${esc(label)}</span><b><bdi>${val}</bdi></b></span>`;
  return item("w", "📖", T("dp_wird"), `${digits(q.read)}/${digits(goal)}`, q.w)
    + item("p", "🕌", T("dp_prayers"), `${digits(q.pr)}/${digits(5)}`, q.p)
    + item("a", "☀️", T("dp_athkar"), `${digits(q.ath)}/${digits(2)}`, q.a)
    + item("d", "📿", T("dp_dhikr"), `${digits(q.dh)}/${digits(DHIKR_GOAL)}`, q.d)
    + (W().body ? item("h", "💧", T("bd_water"), `${digits(b.water || 0)}/${digits(wg)}`, (b.water || 0) / wg) : "")
    + `<span class="wl-key"><i class="k full"></i>${esc(T("lg_full"))}<i class="k some"></i>${esc(T("lg_some"))}<i class="k miss"></i>${esc(T("lg_miss"))}</span>`;
}
function renderWird() {
  const el = $("#wirdRow"); if (!el) return;
  if (!W().wird) { el.hidden = true; return; }
  el.hidden = false;
  const w = S().wird, goal = Number(w.goal) || 10, today = mzDayKey();
  if (!wird.start) { wird.start = today; saveWird(); }
  const t = wirdDay(today), days = Number(w.days) || 40, pct = Math.min(1, t.read / goal);
  let dayIdx = 0, good = 0, cells = "";
  for (let i = 0; i < days; i++) {
    const k = addDays(wird.start, i), future = k > today, isToday = k === today;
    if (isToday) dayIdx = i + 1;
    const q = dayParts(k);
    if (!future && q.full) good++;
    if (!wirdOpen) continue;
    const cls = future ? "future" : q.full ? "full" : q.score || q.w + q.p + q.a + q.d > 0 ? "some" : isToday ? "" : "miss";
    const tip = future ? k : `${k} · 📖 ${q.read} · 🕌 ${q.pr}/5 · ☀️🌙 ${q.ath}/2 · 📿 ${q.dh}`;
    cells += `<i class="${cls} ${isToday ? "today" : ""}" style="--s:${future ? 0 : ((q.w + q.p + q.a + q.d) / 4).toFixed(2)}" title="${esc(tip)}"></i>`;
  }
  if (!dayIdx) dayIdx = days;
  el.innerHTML = `
    <div class="wr-main">
      <button type="button" class="wring sm ${t.met ? "met" : ""}" style="--p:${pct.toFixed(3)}" data-act="wird-path" aria-expanded="${wirdOpen}" title="${esc(T("path", { n: digits(days), d: digits(dayIdx) }))}">
        <span class="wring-in"><b><bdi>${digits(t.read)}</bdi></b><small><bdi>/${digits(goal)}</bdi></small></span>
      </button>
      <div class="wr-text"><b>${esc(T("wird"))}${t.met ? " ✓" : ""}</b><span>${esc(T("pages_today"))} · 🔥 ${digits(streak())}</span></div>
      <div class="wr-act">
        <button class="btn small" data-act="wird-log" data-n="1" dir="ltr">+1</button>
        <button class="btn small" data-act="wird-log" data-n="5" dir="ltr">+5</button>
        <button class="btn small" data-act="wird-log" data-n="-1" aria-label="-1">−</button>
        <a class="btn small primary" href="https://quran.com/page/${wird.page}" target="_blank" rel="noopener">${esc(T("open_page", { n: wird.page }))}</a>
      </div>
    </div>
    ${wirdOpen ? `<div class="wird-path">
      <div class="row" style="justify-content:space-between"><span class="mono-label">${esc(T("path", { n: digits(days), d: digits(dayIdx) }))}</span><span class="mono-label">★ ${digits(good)}/${digits(days)} · ${esc(T("good_days"))}</span></div>
      <div class="path-strip" style="--n:${Math.min(20, days)}">${cells}</div>
      <div class="wp-legend">${todayLegend(today)}</div>
    </div>` : ""}`;
}
function logPages(n) {
  const day = mzDayKey(), goal = Number(S().wird.goal) || 10, before = wird.log[day] || 0;
  const after = Math.max(0, before + n); wird.log[day] = after;
  let page = wird.page + (after - before);
  if (page > 604) { page = 1; toast(T("khatm")); } else if (before < goal && after >= goal) toast(T("wird_done"));
  wird.page = Math.max(1, page);
  const keys = Object.keys(wird.log).sort(); while (keys.length > 400) delete wird.log[keys.shift()];
  saveWird(); renderWird(); flash(".wird-stats b", "bump");
}

// ---------- focus timer ----------
const minutesFor = mode => Number(mode === "focus" ? S().focus : mode === "short" ? S().short : S().long) || 25;
function pomoLeft() { return pomo.status === "running" ? Math.max(0, pomo.endsAt - Date.now()) : pomo.status === "paused" ? pomo.remaining || 0 : minutesFor(pomo.mode) * 60000; }
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const R = 62, CIRC = 2 * Math.PI * R;
// Focus levels by today's focus time: a mascot and a caption that get sillier the longer you go.
const LVL = [
  { at: 0, c: "#d9d3ff" }, { at: 25, c: "#bfe8d4" }, { at: 60, c: "#ffd28a" },
  { at: 120, c: "#ff9f7a" }, { at: 180, c: "#c9b6ff" }, { at: 240, c: "#a8e6a1" },
];
const lvlOf = min => LVL.reduce((a, l, i) => (min >= l.at ? i : a), 0);
function mascot(i) {
  const face = LVL[i].c, k = 'stroke="#17171c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const extra = [
    // 0 sleepy: closed eyes, little o, zzz
    `<path ${k} d="M24 37q5 4 10 0M46 37q5 4 10 0"/><circle cx="40" cy="52" r="3.2" ${k}/><text x="58" y="20" font-size="13" font-weight="800" fill="#17171c">z</text><text x="66" y="12" font-size="9" font-weight="800" fill="#17171c">z</text>`,
    // 1 locked in: headband, focused brows, flat mouth
    `<path d="M14 26q26-12 52 0v7q-26-10-52 0z" fill="#ff5a4e" stroke="#17171c" stroke-width="2.6" stroke-linejoin="round"/><path ${k} d="M24 38l9 2M56 38l-9 2"/><circle cx="30" cy="44" r="2.6" fill="#17171c"/><circle cx="50" cy="44" r="2.6" fill="#17171c"/><path ${k} d="M33 56h14"/>`,
    // 2 on fire: flames, wide eyes, big grin
    `<path d="M22 20q2-12 10-14q-2 8 4 10q2-10 10-14q-1 9 5 12q4-6 9-6q-2 7 0 12z" fill="#ff7a3d" stroke="#17171c" stroke-width="2.4" stroke-linejoin="round"/><circle cx="30" cy="40" r="4.5" fill="#fff" stroke="#17171c" stroke-width="2.4"/><circle cx="50" cy="40" r="4.5" fill="#fff" stroke="#17171c" stroke-width="2.4"/><circle cx="31" cy="41" r="1.8" fill="#17171c"/><circle cx="51" cy="41" r="1.8" fill="#17171c"/><path d="M28 51q12 12 24 0z" fill="#17171c"/>`,
    // 3 beast mode: shades, smirk, sweat-free
    `<path d="M18 36h44v4q-2 8-10 8t-10-8h-4q-2 8-10 8t-10-8z" fill="#17171c"/><path d="M24 38l6-2M46 38l6-2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path ${k} d="M32 56q8 4 16-3"/>`,
    // 4 monk mode: halo, calm closed eyes, soft smile
    `<ellipse cx="40" cy="9" rx="16" ry="4.5" fill="none" stroke="#f2b84b" stroke-width="3"/><path ${k} d="M25 40q5-4 10 0M45 40q5-4 10 0"/><path ${k} d="M33 53q7 5 14 0"/><circle cx="24" cy="50" r="3" fill="#ff9fb0" opacity=".7"/><circle cx="56" cy="50" r="3" fill="#ff9fb0" opacity=".7"/>`,
    // 5 touch grass: dizzy eyes, wobbly mouth, sweat, grass
    `<path ${k} d="M25 35l8 8M33 35l-8 8M47 35l8 8M55 35l-8 8"/><path ${k} d="M30 56q3-3 5 0t5 0t5 0t5 0"/><path d="M62 24q4 7 0 10q-4-3 0-10z" fill="#6ec3ff" stroke="#17171c" stroke-width="2"/><path d="M10 78l4-10 3 10 4-12 3 12 4-9 3 9 4-11 3 11 4-10 3 10 4-12 3 12 4-9 3 9 4-10 2 10z" fill="#4cc06a" stroke="#17171c" stroke-width="2" stroke-linejoin="round"/>`,
  ][i];
  return `<svg class="mascot lv${i}" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="44" r="28" fill="${face}" stroke="#17171c" stroke-width="2.6"/>${extra}</svg>`;
}
// ---------- timer details, ticking, volume, music ----------
function pomoDetails() {
  const every = Number(S().longEvery) || 4, n = (pomo.cycle % every) + 1, parts = [];
  if (pomo.status === "running") parts.push(T("pd_ends", { t: fmt(new Date(pomo.endsAt)) }));
  if (pomo.mode === "focus") { const long = n === every; parts.push(T("pd_session", { n: digits(n), m: digits(every) })); parts.push(T("pd_then", { k: T(long ? "long_break" : "brk"), m: digits(minutesFor(long ? "long" : "short")) })); }
  else parts.push(T("pd_then", { k: T("focus"), m: digits(minutesFor("focus")) }));
  return parts.join(" · ");
}
const SVG_VOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SVG_TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l3 18H6z"/><path d="M12 15l4-8"/><circle cx="12" cy="15" r="1.4"/></svg>';
const SVG_MUSIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
function soundRow(id) {
  const s = S();
  return `<div class="pomo-sound">
    <label class="vol" title="${esc(T("volume"))}">${SVG_VOL}<input type="range" class="snd-vol" id="${id}" min="0" max="1" step="0.05" value="${Number(s.sound.volume ?? 0.8)}" aria-label="${esc(T("volume"))}"></label>
    <button class="icon-btn small tick-btn" data-act="tick-toggle" aria-pressed="${!!s.sound.tick}" title="${esc(T("tick"))}" aria-label="${esc(T("tick"))}">${SVG_TICK}</button>
    <button class="icon-btn small music-btn" data-act="music-toggle" aria-pressed="${!!$("#musicDock.open")}" title="${esc(T("music"))}" aria-label="${esc(T("music"))}">${SVG_MUSIC}</button>
  </div>`;
}
let tickCtx = null, tickBuf = null, tickLast = -1;
function tickSound(left) {
  const sec = Math.ceil(left / 1000); if (sec === tickLast) return; tickLast = sec;
  try {
    tickCtx ||= new (window.AudioContext || window.webkitAudioContext)(); if (tickCtx.state === "suspended") tickCtx.resume();
    const c = tickCtx, t = c.currentTime + 0.01, v = Number(S().sound.volume ?? 0.8), tock = sec % 2 === 0;
    if (!tickBuf) { const n = Math.floor(c.sampleRate * 0.025); tickBuf = c.createBuffer(1, n, c.sampleRate); const d = tickBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6); }
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = tickBuf; bp.type = "bandpass"; bp.frequency.value = tock ? 1900 : 2600; bp.Q.value = 7; g.gain.value = 0.55 * v;
    src.connect(bp).connect(g).connect(c.destination); src.start(t);
    const o = c.createOscillator(), og = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(tock ? 480 : 620, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.035);
    og.gain.setValueAtTime(0.05 * v, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(og).connect(c.destination); o.start(t); o.stop(t + 0.06);
  } catch {}
}
let volT;
document.addEventListener("input", e => {
  if (!e.target.classList?.contains("snd-vol")) return;
  const v = Number(e.target.value); S().sound.volume = v; clearTimeout(volT); volT = setTimeout(save, 300);
  $$(".snd-vol").forEach(x => { if (x !== e.target) x.value = v; });
  if (EXT) send({ type: "sound-volume", volume: v }); else globalThis.MZSound?.setVolume?.(v);
});
// Spotify: a small player that keeps playing while you use the page.
let musicEditing = false;
function spotifyEmbed(u) {
  const m = String(u || "").match(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(playlist|album|track|artist|show|episode)[/:]([A-Za-z0-9]{10,})/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0` : "";
}
function renderMusic() {
  const d = $("#musicDock"); if (!d) return;
  const src = spotifyEmbed(S().music?.url);
  d.classList.toggle("left", S().timerSide !== "left"); d.classList.toggle("right", S().timerSide === "left");
  spot.talks = false; spot.playing = false;
  d.innerHTML = `<header><span class="md-title">${SVG_MUSIC}<b>Spotify</b></span><span class="row" style="gap:4px">
      ${src && !musicEditing ? `<button class="icon-btn small" data-act="music-edit" title="${esc(T("edit"))}" aria-label="${esc(T("edit"))}">${ICON.edit}</button>` : ""}
      <button class="icon-btn small" data-act="music-min" title="${esc(T("minimize"))}" aria-label="${esc(T("minimize"))}">−</button>
      <button class="icon-btn small" data-act="music-close" title="${esc(T("close"))}" aria-label="${esc(T("close"))}">✕</button></span></header>
    ${src && !musicEditing ? `<div class="md-frame"><iframe title="Spotify" src="${esc(src)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe></div>`
      : `<form class="md-form" data-form="music"><input id="musicUrl" type="url" inputmode="url" placeholder="${esc(T("music_ph"))}" value="${esc(S().music?.url || "")}" aria-label="${esc(T("music_ph"))}"><button class="btn small primary">${esc(T("save"))}</button><p class="muted">${esc(T("music_hint"))}</p></form>`}`;
}
function musicDock(open) {
  let d = $("#musicDock");
  if (open === false) { if (d) d.remove(); $$(".music-btn").forEach(b => b.setAttribute("aria-pressed", "false")); return; }
  if (!d) { d = document.createElement("aside"); d.id = "musicDock"; d.className = "music-dock"; d.setAttribute("aria-label", "Spotify"); document.body.append(d); renderMusic(); }
  d.classList.add("open"); d.classList.remove("min");
  $$(".music-btn").forEach(b => b.setAttribute("aria-pressed", "true"));
  if (!spotifyEmbed(S().music?.url)) setTimeout(() => $("#musicUrl")?.focus(), 30);
}


// ---------- animated scenes (full screen and the timer card) ----------
let fsPhoto = null; // the person's own photo for the "photo" theme, kept in local storage
const SVG_IMG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-5 4 4 2.5-2.5L20 17"/></svg>';
const SVG_PALETTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.8-1.8 0-1.3-1.1-1.6-1.1-2.7 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="14.5" cy="7" r="1.2"/></svg>';

// ---------- "Journey": a grainy risograph view from a train window ----------
// The scenery follows the time of day (dawn, day, golden hour, dusk, night), rain shows when the rain sound is on,
// and the train only moves while the timer runs.
(function makeGrain() {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 180;
    const x = c.getContext("2d"), d = x.createImageData(180, 180);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() < .55 ? 46 : 0; }
    x.putImageData(d, 0, 0); document.documentElement.style.setProperty("--grain", `url(${c.toDataURL()})`);
  } catch {}
})();
const JR_VIEWS = ["dawn", "day", "golden", "dusk", "night"];
function journeyView(now = new Date()) {
  const pick = S().jrView; if (JR_VIEWS.includes(pick)) return pick;
  let t = null; try { t = prayerDay(now); } catch {}
  const at = (k, d) => (t?.[k] instanceof Date ? t[k].getHours() + t[k].getMinutes() / 60 : d);
  const h = now.getHours() + now.getMinutes() / 60, fajr = at("fajr", 5), sunrise = at("sunrise", 6.5), asr = at("asr", 15.5), maghrib = at("maghrib", 18), isha = at("isha", 19.5);
  if (h >= fajr && h < sunrise + 1) return "dawn";
  if (h >= sunrise + 1 && h < asr) return "day";
  if (h >= asr && h < maghrib) return "golden";
  if (h >= maghrib && h < isha + .5) return "dusk";
  return "night";
}
// Focus sounds: generated noise first, then the instrumental tracks in music/.
const AMB_KINDS = ["off", "rain", "waves", "brown", "lofi", "piano", "pads", "oud", "train"];
const sceneKey = th => th === "photo" ? "photo" + (fsPhoto || "").length : th;
// The painted scenes live in scenes.js; it asks here whether the timer runs, which part of the day it is and if it rains.
if (window.Riso) Riso.opts = () => { try { return { running: pomo.status === "running", view: journeyView(), rain: S().sound.ambient === "rain" }; } catch { return { running: false, view: "day", rain: false }; } };
function journeyScene(where, th = "journey") {
  const glass = where === "fs" ? `<svg class="jr-glass" viewBox="0 0 70 100" aria-hidden="true"><path d="M8 6h54l-6 90H14z" fill="#DCE6F4" opacity=".35"/><path class="water" d="M12 44Q24 40 35 44T58 44L55 94H15z" fill="#9FB4D6" opacity=".8"/><path d="M8 6h54l-6 90H14z" fill="none" stroke="#FBF3E6" stroke-width="2.5"/><path d="M17 14l4 70" stroke="#fff" stroke-width="3" opacity=".6"/></svg>` : "";
  return `<canvas class="riso-cv" data-th="${th}" data-where="${where === "fs" ? "fs" : "card"}" aria-hidden="true"></canvas>${glass}<div class="jr-tex"></div>`;
}
function fsScene(th, where) {
  if (th !== "photo") return journeyScene(where, th);
  return (fsPhoto ? `<div class="fs-photo" style="background-image:url(&quot;${fsPhoto}&quot;)"></div>` : "") + '<div class="fs-shade"></div>';
}
function pickPhoto(forPage) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
  inp.onchange = async () => {
    const file = inp.files?.[0]; if (!file) return;
    try {
      const bmp = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      fsPhoto = c.toDataURL("image/jpeg", 0.85); await store.set({ fsPhoto });
      if (forPage) { S().pageBg = "photo"; save(); applyPageBg(); refreshBgPicker(); } else { S().fsTheme = "photo"; save(); renderFs(); renderPomo(); }
    } catch { toast(T("photo_bad")); }
  };
  inp.click();
}
function loadPhoto() { if (fsPhoto !== null) return; fsPhoto = ""; store.get(["fsPhoto"]).then(o => { const v = String(o.fsPhoto || ""); fsPhoto = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ""; renderFs(); renderPomo(); applyPageBg(); }); }
// Home background: a painted scene (one that follows the time of day, or a fixed one), your own photo, or plain paper.
// Real nature photos (Pexels licence, free to use), bundled in photos/ with small thumbnails in photos/thumbs/.
const PAGE_PHOTOS = ["lake", "forest", "dunes", "ocean", "hills", "milkyway", "sunrise", "snow"];
const PAGE_BGS = ["journey", ...PAGE_PHOTOS.map(p => "ph_" + p), "dawn", "day", "golden", "dusk", "night", "midnight", "aurora", "sunset", "forest", "ocean", "stars", "paper", "photo", "plain"];
const pageBg = () => { const v = S().pageBg; return v === "scene" || !PAGE_BGS.includes(v) ? "journey" : v; };
const pageBgName = v => v.startsWith("ph_") ? T(v) : v === "journey" ? T("page_bg_auto") : v === "plain" ? T("page_bg_plain") : JR_VIEWS.includes(v) ? T("jr_" + v) : T("fst_" + v);
function applyPageBg() {
  const v = pageBg(), root = document.documentElement, photo = v === "photo";
  if (photo && fsPhoto === null) loadPhoto();
  const bundled = v.startsWith("ph_"), has = (photo && !!fsPhoto) || bundled;
  root.classList.toggle("scene-bg", v !== "plain" && !photo && !bundled);
  root.classList.toggle("photo-bg", has);
  const box = $(".page-bg"), cv = $(".page-bg canvas");
  if (cv && !photo && !bundled) cv.dataset.th = v;
  if (box) box.style.backgroundImage = bundled ? `url("photos/${v.slice(3)}.jpg")` : has ? `url("${fsPhoto}")` : "";
}
function bgPicker() {
  const cur = pageBg();
  return `<div class="bg-grid" role="radiogroup" aria-label="${esc(T("page_bg"))}">${PAGE_BGS.map(v => `<button type="button" class="bg-th" role="radio" data-act="page-bg-set" data-v="${v}" aria-checked="${v === cur}">${
    v.startsWith("ph_") ? `<span class="bg-ph" style="background-image:url(&quot;photos/thumbs/${v.slice(3)}.jpg&quot;)"></span>` : v === "plain" ? `<span class="bg-plain"></span>` : v === "photo" ? `<span class="look-ph bg-ph" ${fsPhoto ? `style="background-image:url(&quot;${fsPhoto}&quot;)"` : ""}>${fsPhoto ? "" : SVG_IMG}</span>` : `<canvas class="bg-cv" data-look="${v}" data-where="page"></canvas>`
  }<span>${esc(pageBgName(v))}</span></button>`).join("")}</div>${cur === "photo" ? `<button type="button" class="btn small" data-act="page-photo">${SVG_IMG} ${esc(T("photo_change"))}</button>` : ""}`;
}
function refreshBgPicker() { const w = $(".bg-wrap"); if (!w) return; w.innerHTML = bgPicker(); paintBgPicker(); }
function paintBgPicker() {
  requestAnimationFrame(() => $$(".bg-grid canvas.bg-cv").forEach(cv => { try { const v = cv.dataset.look; Riso.paintOnce(cv, v === "journey" ? "journey" : v, journeyView(), false, 900, 12); cv.dataset.where = "page"; } catch {} }));
}

// ---------- one sound at a time: the athan and the Quran come before music ----------
const spot = { talks: false, playing: false, held: false, blanked: "" };
const spotFrame = () => $("#musicDock iframe");
function spotCmd(command) { try { spotFrame()?.contentWindow?.postMessage({ command }, "https://open.spotify.com"); } catch {} }
function quietMusic() {
  const fr = spotFrame(); if (!fr || spot.held) return;
  if (spot.talks) { if (spot.playing) { spot.held = true; spotCmd("pause"); } return; }
  // The player hasn't said whether it's playing: unload it so nothing plays on top, and put it back afterwards.
  spot.held = true; spot.blanked = fr.src; fr.src = "about:blank";
}
function resumeMusic() {
  if (!spot.held) return; spot.held = false; const fr = spotFrame();
  if (spot.blanked) { if (fr) fr.src = spot.blanked; spot.blanked = ""; } else spotCmd("resume");
}
window.addEventListener("message", e => {
  const fr = spotFrame(); if (e.origin !== "https://open.spotify.com" || !fr || e.source !== fr.contentWindow) return;
  let d = e.data; if (typeof d === "string") try { d = JSON.parse(d); } catch { d = {}; }
  spot.talks = true;
  if (d?.type === "playback_update" && d.payload) {
    const now = !d.payload.isPaused;
    if (now && !spot.playing) { spot.held = false; if (player.audio && !player.audio.paused) player.audio.pause(); } // you pressed play on the music
    spot.playing = now;
  }
});
const focusOn = new Set(); let focusT;
function audioFocus(why, on) {
  if (on) {
    focusOn.add(why); clearTimeout(focusT); quietMusic();
    if (why === "athan" && player.audio && !player.audio.paused) player.audio.pause();
    if (why === "quran") { if (EXT) send({ type: "sound-duck", on: true }); else globalThis.MZSound?.duck?.("quran", true); }
  } else {
    if (!focusOn.delete(why)) return;
    if (why === "quran") { if (EXT) send({ type: "sound-duck", on: false }); else globalThis.MZSound?.duck?.("quran", false); }
    clearTimeout(focusT); focusT = setTimeout(() => { if (!focusOn.size) resumeMusic(); }, 1500);
  }
}
addEventListener("mz-athan", e => audioFocus("athan", !!e.detail));
if (EXT) chrome.runtime.onMessage.addListener(msg => { if (msg?.target === "page" && msg.type === "athan-state") audioFocus("athan", !!msg.on); });

// ---------- full-screen timer ----------
const FS_R = 140, FS_C = 2 * Math.PI * FS_R;
function fsTimer(open) {
  let el = $("#fsTimer");
  if (open === false || (open == null && el)) { if (el) { el.classList.add("closing"); setTimeout(() => el.remove(), 220); } if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); return; }
  if (el) return;
  el = document.createElement("section"); el.id = "fsTimer"; el.className = "fs-timer"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", T("card_pomo"));
  document.body.append(el); renderFs();
  document.documentElement.requestFullscreen?.().catch(() => {}); // a real full screen when the browser allows it; otherwise it still fills the tab
  el.tabIndex = -1; el.focus({ preventScroll: true });
}
const FS_THEMES = ["journey", "midnight", "aurora", "sunset", "forest", "ocean", "stars", "paper", "photo"];
const fsTheme = () => (FS_THEMES.includes(S().fsTheme) ? S().fsTheme : "midnight");
// ---------- clock faces: ring, flip clock, hourglass ----------
const FS_FACES = ["ring", "flip", "sand"];
const fsFace = () => (FS_FACES.includes(S().fsFace) ? S().fsFace : "ring");
const FACE_ICON = {
  ring: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 8 8"/></svg>',
  flip: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="8" height="14" rx="2"/><rect x="13" y="5" width="8" height="14" rx="2"/><path d="M3 12h18"/></svg>',
  sand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/></svg>',
};
const fsCycles = (every, filled) => `<span class="fs-cycles" aria-hidden="true">${Array.from({ length: every }, (_, i) => `<i class="${i < filled ? "on" : ""} ${i === filled && pomo.mode === "focus" ? "cur" : ""}"></i>`).join("")}</span>`;
const fsInfo = () => (pomo.task ? `<span class="fs-task">${esc(pomo.task)}</span>` : "");
// One flip card: the new digit waits behind, the old one folds down over it.
function flipCard(n, o) {
  const st = (cls, d) => `<span class="h ${cls}"><b>${esc(digits(d))}</b></span>`;
  return o == null || o === n ? `${st("top", n)}${st("bot", n)}` : `${st("top", n)}${st("bot", o)}${st("top flap", o)}${st("bot flap2", n)}`;
}
function flipFace(label, paused, every, filled) {
  const t = mmss(pomoLeft()).replace(":", "");
  const card = i => `<span class="fl" data-d="${t[i]}">${flipCard(t[i])}</span>`;
  return `<div class="fs-flipwrap"><small class="fs-lbl">${esc(label)}${paused ? ` · ${esc(T("paused"))}` : ""}</small>
    <div class="fs-flip" dir="ltr" role="timer" aria-label="${esc(mmss(pomoLeft()))}">${card(0)}${card(1)}<i class="fl-colon"></i>${card(2)}${card(3)}</div>
    ${fsInfo()}</div>`;
}
const SAND_GLASS = "M34 24H166C166 84 110 124 104 150C110 176 166 216 166 276H34C34 216 90 176 96 150C90 124 34 84 34 24Z";
function sandFace(label, paused, every, filled) {
  const grains = Array.from({ length: 6 }, (_, i) => `<circle class="grain" cx="${99 + (i % 3)}" cy="152" r="1.1" style="animation-delay:-${(i * 0.09).toFixed(2)}s"/>`).join("");
  return `<div class="fs-sandwrap"><svg class="fs-sand" viewBox="0 0 200 300" aria-hidden="true">
      <defs>
        <clipPath id="sandClip"><path d="${SAND_GLASS}"/></clipPath>
        <linearGradient id="sgWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9A6440"/><stop offset=".5" stop-color="#7A4A2C"/><stop offset="1" stop-color="#55311C"/></linearGradient>
        <linearGradient id="sgPost" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5A341E"/><stop offset=".45" stop-color="#A36C46"/><stop offset="1" stop-color="#4A2A17"/></linearGradient>
        <linearGradient id="sgSand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1D392"/><stop offset="1" stop-color="#C99446"/></linearGradient>
        <linearGradient id="sgGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset=".25" stop-color="#fff" stop-opacity=".06"/><stop offset=".75" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".22"/></linearGradient>
        <pattern id="sgGrain" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".5" fill="#A8742E" opacity=".22"/><circle cx="3" cy="2.6" r=".4" fill="#FFF3D0" opacity=".3"/></pattern>
      </defs>
      <ellipse cx="100" cy="296" rx="92" ry="4" fill="rgba(0,0,0,.25)"/>
      <rect x="16" y="20" width="9" height="262" rx="3" fill="url(#sgPost)"/><rect x="175" y="20" width="9" height="262" rx="3" fill="url(#sgPost)"/>
      <path d="${SAND_GLASS}" fill="rgba(255,255,255,.08)"/>
      <g clip-path="url(#sandClip)">
        <path id="sandTop" fill="url(#sgSand)"/><path id="sandTop2" fill="url(#sgGrain)"/>
        <path id="sandBot" fill="url(#sgSand)"/><path id="sandBot2" fill="url(#sgGrain)"/>
        <g id="sandStream"><line x1="100" x2="100" y1="148" y2="280" id="sandLine" stroke="#D9AE62" stroke-width="1.8"/>${grains}</g>
      </g>
      <path d="${SAND_GLASS}" fill="url(#sgGlass)" stroke="rgba(255,255,255,.7)" stroke-width="2.2"/>
      <path d="M46 34C48 76 76 106 92 132" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>
      <path d="M92 170C76 194 50 222 46 262" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M156 40C154 70 140 92 126 112" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="6" y="4" width="188" height="20" rx="6" fill="url(#sgWood)"/><rect x="6" y="4" width="188" height="4" rx="2" fill="#fff" opacity=".18"/>
      <rect x="6" y="276" width="188" height="20" rx="6" fill="url(#sgWood)"/><rect x="6" y="276" width="188" height="4" rx="2" fill="#fff" opacity=".18"/>
    </svg>
    <div class="fs-sandinfo"><small class="fs-lbl">${esc(label)}${paused ? ` · ${esc(T("paused"))}` : ""}</small><b id="fsTime">${esc(digits(mmss(pomoLeft())))}</b>${fsInfo()}</div></div>`;
}
function updateFaces(left, total) {
  const flip = $("#fsTimer .fs-flip");
  if (flip) {
    const t = mmss(left).replace(":", ""), cards = flip.querySelectorAll(".fl");
    if (cards.length === t.length) cards.forEach((c, i) => { if (c.dataset.d !== t[i]) { const o = c.dataset.d; c.dataset.d = t[i]; c.innerHTML = flipCard(t[i], o); } });
    else renderFs();
    flip.setAttribute("aria-label", mmss(left));
  }
  const top = $("#sandTop");
  if (top) {
    // Sand drains from the top bulb, leaving a little funnel in its surface, and builds a cone below.
    const k = Math.max(0, Math.min(1, left / total)), p = 1 - k, run = pomo.status === "running" && k > 0.002;
    const y = 151 - 124 * Math.sqrt(k), dip = Math.min(26, p * 90) * Math.min(1, k * 6), w = 18 + dip * 1.6;
    const td = k > 0.002 ? `M0 ${y.toFixed(1)}H${(100 - w).toFixed(1)}Q100 ${(y + dip * 1.5).toFixed(1)} ${(100 + w).toFixed(1)} ${y.toFixed(1)}H200V152H0Z` : "M0 0Z";
    top.setAttribute("d", td); $("#sandTop2").setAttribute("d", td);
    const h = 118 * Math.sqrt(p), base = 276, sh = h * 0.42;
    const bd = p > 0.002 ? `M0 300V${(base - sh).toFixed(1)}C55 ${(base - sh - 4).toFixed(1)} 82 ${(base - h).toFixed(1)} 100 ${(base - h).toFixed(1)}C118 ${(base - h).toFixed(1)} 145 ${(base - sh - 4).toFixed(1)} 200 ${(base - sh).toFixed(1)}V300Z` : "M0 0Z";
    $("#sandBot").setAttribute("d", bd); $("#sandBot2").setAttribute("d", bd);
    $("#sandLine").setAttribute("y2", (base - h + 2).toFixed(1));
    $("#sandStream").classList.toggle("on", run);
    $$("#sandStream .grain").forEach(g => g.style.setProperty("--fall", `${(base - h - 152).toFixed(0)}px`));
  }
}
// Full-screen pop-up panels: "look" (scene, clock style, time of day) and "snd" (focus sound).
let fsPop = null;
const sndParts = v => { const t = T("snd_" + v), i = t.indexOf(" "); return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : ["", t]; };
function soundPanel() {
  const cur = S().sound.ambient || "off";
  const tile = v => { const [ic, name] = sndParts(v); return `<button class="snd-tile" data-act="fs-amb" data-v="${v}" aria-pressed="${cur === v}"><span class="ic">${ic}</span><span>${esc(name)}</span></button>`; };
  return `<div class="fs-pop fs-pop-snd" role="dialog" aria-label="${esc(T("focus_sound"))}">
    <h4>${esc(T("snd_nature"))}</h4><div class="snd-grid">${["off", "rain", "waves", "brown"].map(tile).join("")}</div>
    <h4>${esc(T("snd_music"))}</h4><div class="snd-grid">${["lofi", "piano", "pads", "oud", "train"].map(tile).join("")}</div>
    <p class="fs-pop-note">${esc(T("snd_note"))}</p></div>`;
}
function lookPanel(th, face) {
  const views = ["auto", ...JR_VIEWS], jv = JR_VIEWS.includes(S().jrView) ? S().jrView : "auto";
  return `<div class="fs-pop fs-pop-look" role="dialog" aria-label="${esc(T("look"))}">
    <h4>${esc(T("fs_theme"))}</h4>
    <div class="look-grid">${FS_THEMES.map(t => `<button class="look-th" data-act="fs-theme" data-t="${t}" aria-pressed="${t === th}">${t === "photo" ? `<span class="look-ph" ${fsPhoto ? `style="background-image:url(&quot;${fsPhoto}&quot;)"` : ""}>${fsPhoto ? "" : SVG_IMG}</span>` : `<canvas class="look-cv" data-look="${t}"></canvas>`}<span>${esc(T("fst_" + t))}</span></button>`).join("")}</div>
    ${th === "photo" ? `<button class="fs-pill look-photo" data-act="fs-photo">${SVG_IMG}<span>${esc(T("photo_change"))}</span></button>` : ""}
    ${th === "journey" ? `<h4>${esc(T("jr_title"))}</h4><div class="look-seg">${views.map(v => `<button data-act="jr-view-set" data-v="${v}" aria-pressed="${v === jv}">${esc(T("jr_" + v))}</button>`).join("")}</div>` : ""}
    <h4>${esc(T("face"))}</h4><div class="look-seg look-faces">${FS_FACES.map(f => `<button data-act="fs-face-set" data-f="${f}" aria-pressed="${f === face}">${FACE_ICON[f]}<span>${esc(T("face_" + f))}</span></button>`).join("")}</div>
  </div>`;
}
// Paint the little scene previews in the look panel (once each time it opens).
function paintLook() {
  if (!window.Riso) return;
  requestAnimationFrame(() => $$("#fsTimer canvas.look-cv").forEach(cv => { try { Riso.paintOnce(cv, cv.dataset.look, journeyView(), false, 900, 12); } catch {} }));
}
document.addEventListener("pointerdown", e => {
  if (!fsPop || e.target.closest?.(".fs-pop, [data-act='fs-pop']")) return;
  fsPop = null; renderFs();
});
function renderFs() {
  const el = $("#fsTimer"); if (!el) return;
  const running = pomo.status === "running", paused = pomo.status === "paused", today = stats[mzDayKey()] || { focusMin: 0, sessions: 0 };
  const label = { focus: T("focus"), short: T("brk"), long: T("long_break") }[pomo.mode], th = FS_THEMES.includes(S().fsTheme) ? S().fsTheme : "midnight";
  const every = Number(S().longEvery) || 4, filled = pomo.cycle % every, lv = lvlOf(todayFocus());
  const face = fsFace(); el.dataset.face = face;
  el.dataset.mode = pomo.mode === "focus" ? "focus" : "break"; el.dataset.fst = th; el.classList.toggle("riso", th !== "photo"); el.dataset.amb = S().sound.ambient || "off"; el.classList.toggle("running", running);
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i * 6 + 90) * Math.PI / 180, r1 = i % 5 ? 151 : 147, r2 = 157; return `<line class="tk" data-i="${i}" x1="${160 + r1 * Math.sin(a)}" y1="${160 - r1 * Math.cos(a)}" x2="${160 + r2 * Math.sin(a)}" y2="${160 - r2 * Math.cos(a)}"/>`; }).join("");
  if (th === "photo") loadPhoto();
  // The scene stays put across re-renders so its animations don't restart on every click.
  const key = sceneKey(th);
  const old = el.querySelector(":scope > .fs-bg");
  if (!old || old.dataset.k !== key) { old?.remove(); el.insertAdjacentHTML("afterbegin", `<div class="fs-bg" data-k="${esc(key)}" aria-hidden="true"><i></i><i></i><i></i>${fsScene(th, "fs")}</div>`); }
  [...el.children].forEach(c => { if (!c.classList.contains("fs-bg")) c.remove(); });
  el.insertAdjacentHTML("beforeend", `<div class="fs-amb" aria-hidden="true"></div>
    <header class="fs-top">
      <div class="fs-now"><b id="fsClock"></b><span id="fsNext"></span></div>
      <div class="fs-modes" role="group" aria-label="${esc(T("timer_mode"))}">${[["focus", T("focus")], ["short", T("brk")], ["long", T("long")]].map(([m, l]) => `<button data-act="pomo-mode" data-mode="${m}" aria-pressed="${pomo.mode === m}">${esc(l)}</button>`).join("")}</div>
      <div class="fs-tools">
        <button class="fs-pill fs-lookbtn" data-act="fs-pop" data-p="look" aria-expanded="${fsPop === "look"}" title="${esc(T("look"))}"><span class="sw fst-${th}"></span><span>${esc(T("fst_" + th))}</span>${FACE_ICON[face]}</button>
        <button class="fs-close" data-act="fs-close" aria-label="${esc(T("close"))}" title="${esc(T("close"))} (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      ${fsPop === "look" ? lookPanel(th, face) : ""}
    </header>
    <div class="fs-stage">
      ${face === "flip" ? flipFace(label, paused, every, filled) : face === "sand" ? sandFace(label, paused, every, filled) : `<div class="fs-ring"><svg viewBox="0 0 320 320" aria-hidden="true"><g class="ticks">${ticks}</g><circle class="t" cx="160" cy="160" r="${FS_R}"/><circle class="b" id="fsBar" cx="160" cy="160" r="${FS_R}" style="stroke-dasharray:${FS_C}"/><g id="fsSec"><circle class="sec" cx="${160 + FS_R}" cy="160" r="7"/></g></svg>
        <div class="fs-center"><small>${esc(label)}${paused ? ` · ${esc(T("paused"))}` : ""}</small><b id="fsTime">${esc(digits(mmss(pomoLeft())))}</b>
          ${fsInfo()}</div></div>`}
      <div class="fs-controls">
        <button class="fs-c" data-act="pomo-reset" aria-label="${esc(T("reset"))}" title="${esc(T("reset"))}">${ICON.reset}</button>
        <button class="fs-play" data-act="${running ? "pomo-pause" : "pomo-start"}" aria-label="${esc(running ? T("pause") : paused ? T("resume") : T("start"))}">${running ? ICON.pause : ICON.play}</button>
        <button class="fs-c" data-act="pomo-skip" aria-label="${esc(T("skip"))}" title="${esc(T("skip"))}">${ICON.skip}</button>
      </div>
      <div class="fs-meta">${fsCycles(every, filled)}<span class="fs-det">${esc(pomoDetails())}</span></div>
    </div>
    <footer class="fs-bottom">
      <div class="fs-lvl">${mascot(lv)}<div><b>${esc(T("lvl_" + lv))}</b><span><span id="fsFocus">🍅 ${esc(hm(todayFocus()))}</span> · ${esc(T("fs_sessions", { n: digits(today.sessions || 0) }))}</span>${LVL[lv + 1] ? `<em class="fs-lvlrow"><i class="fs-lvlbar" style="--p:${Math.max(4, Math.min(100, Math.round((todayFocus() - LVL[lv].at) / (LVL[lv + 1].at - LVL[lv].at) * 100)))}%"></i><small title="${esc(T("lvl_next", { t: hm(LVL[lv + 1].at - todayFocus()) }))}">${esc(T("lvl_left", { t: hm(LVL[lv + 1].at - todayFocus()) }))}</small></em>` : ""}</div></div>
      <div class="fs-sound">${fsPop === "snd" ? soundPanel() : ""}<button class="fs-pill fs-sndbtn ${running && pomo.mode === "focus" && (S().sound.ambient || "off") !== "off" ? "on" : ""}" data-act="fs-pop" data-p="snd" aria-expanded="${fsPop === "snd"}" title="${esc(T("focus_sound"))}"><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(T("snd_" + (S().sound.ambient || "off")))}</span><svg class="caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>${soundRow("fsVol")}</div>
    </footer>`);
  if (fsPop === "look") paintLook();
  updateFs();
}
function updateFs() {
  const el = $("#fsTimer"); if (!el) return;
  if (el.querySelector(":scope > .fs-bg")?.dataset.k !== sceneKey(fsTheme())) return renderFs();
  const left = pomoLeft(), total = minutesFor(pomo.mode) * 60000, now = new Date(), sec = Math.ceil(left / 1000) % 60;
  const t = $("#fsTime"); if (t) t.textContent = digits(mmss(left));
  const b = $("#fsBar"); if (b) b.style.strokeDashoffset = String(FS_C * (left / total));
  updateFaces(left, total);
  const g = $("#fsSec"); if (g) g.setAttribute("transform", `rotate(${(1 - left / total) * 360} 160 160)`);
  $$("#fsTimer .tk").forEach(l => l.classList.toggle("on", Number(l.dataset.i) < (sec || (left > 0 ? 60 : 0))));
  const c = $("#fsClock"); if (c) c.textContent = fmt(now);
  const np = nextPrayer(now), n = $("#fsNext"); if (n && np) n.textContent = T("fs_next", { p: pName(np.key), t: fmt(np.at), r: countText(np.at - now) });
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && $("#fsTimer") && !$("#fsTimer").classList.contains("closing")) fsTimer(false); });

// ---------- party: confetti when a focus session ends or a new level is reached ----------
function party(big = false) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas"); cv.className = "party"; document.body.append(cv);
  const dpr = devicePixelRatio || 1, W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr, ctx = cv.getContext("2d");
  const colors = ["#8b7cf6", "#ff7a3d", "#2fbf71", "#ffd23f", "#ff5a8a", "#3d6bff"], n = big ? 260 : 160;
  const parts = Array.from({ length: n }, (_, i) => { const left = i % 2 === 0; return {
    x: left ? 0 : W, y: H * (0.55 + Math.random() * 0.3), vx: (left ? 1 : -1) * (6 + Math.random() * 12) * dpr, vy: -(14 + Math.random() * 16) * dpr,
    r: (4 + Math.random() * 6) * dpr, c: colors[i % colors.length], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, shape: i % 3 }; });
  const t0 = performance.now();
  (function frame(t) {
    const k = (t - t0) / 1000; ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.5 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (k - 2.2)); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      if (p.shape === 0) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.6, 0, 7); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.lineTo(p.r, p.r); ctx.lineTo(-p.r, p.r); ctx.fill(); }
      ctx.restore();
    }
    if (k < 3.2) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}
function celebrate(title, sub, lvl) {
  party(true);
  const el = document.createElement("div"); el.className = "party-card"; el.setAttribute("role", "status");
  el.innerHTML = `${mascot(lvl)}<b>${esc(title)}</b><span>${esc(sub)}</span>`;
  document.body.append(el); setTimeout(() => el.classList.add("out"), 3200); setTimeout(() => el.remove(), 3600);
}
let lastLvl = -1;
function renderLevel(min) {
  const i = lvlOf(min), next = LVL[i + 1], pct = next ? Math.round((min - LVL[i].at) / (next.at - LVL[i].at) * 100) : 100;
  if (lastLvl >= 0 && i > lastLvl) setTimeout(() => celebrate(`${T("lvl_up")} ${T("lvl_" + i)}`, T("lvl_" + i + "_s"), i), 600);
  lastLvl = i;
  return `<div class="pomo-lvl lv${i}">${mascot(i)}<div class="lvl-txt"><small>${esc(T("lvl_n", { n: digits(i) }))} · <span class="lvl-min">${esc(hm(min))}</span></small><b>${esc(T("lvl_" + i))}</b><span>${esc(T("lvl_" + i + "_s"))}</span>
    ${next ? `<i class="lvl-bar" style="--p:${pct}%" title="${esc(T("lvl_next", { t: hm(next.at - min) }))}"></i>` : ""}</div></div>`;
}
function renderPomo() {
  if (!W().timer) return;
  const s = S(), today = stats[mzDayKey()] || { focusMin: 0, sessions: 0 };
  const every = Number(s.longEvery) || 4, filled = pomo.cycle % every;
  const running = pomo.status === "running", paused = pomo.status === "paused";
  const label = { focus: T("focus"), short: T("brk"), long: T("long_break") }[pomo.mode];
  const pc0 = $("#pomo"), th = fsTheme(), inDrawer = !!pc0.closest(".side-drawer");
  if (th === "photo") loadPhoto();
  pc0.dataset.fst = th; pc0.dataset.sk = sceneKey(th); pc0.classList.toggle("riso", th !== "photo" && !inDrawer); pc0.classList.toggle("scened", !inDrawer);
  pc0.innerHTML = `
    ${inDrawer ? "" : `<div class="pomo-scene" aria-hidden="true">${fsScene(th)}</div>`}
    ${running ? `<span class="sticker s-yellow tilt corner">${esc(pomo.mode === "focus" ? T("focus") : T("brk"))}</span>` : ""}
    <div class="card-head">
      <div class="seg" role="group" aria-label="${esc(T("timer_mode"))}">${[["focus", T("focus")], ["short", T("brk")], ["long", T("long")]].map(([m, l]) => `<button data-act="pomo-mode" data-mode="${m}" aria-pressed="${pomo.mode === m}">${esc(l)}</button>`).join("")}</div>
      <span class="row" style="gap:6px"><span class="pill" id="focusPill" title="${esc(T("focus_today"))}">🍅 ${hm(todayFocus())}</span>${inDrawer ? "" : `<button class="icon-btn small" data-act="pomo-theme" aria-label="${esc(T("fs_theme"))}: ${esc(T("fst_" + th))}" title="${esc(T("fs_theme"))}: ${esc(T("fst_" + th))}">${SVG_PALETTE}</button>`}<button class="icon-btn small fs-btn" data-act="fs-open" aria-label="${esc(T("fs_open"))}" title="${esc(T("fs_open"))} (F)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button></span>
    </div>
    <p class="pomo-det">${esc(pomoDetails())}</p>
    <div class="pomo-body">
      <div class="ring ${pomo.mode === "focus" ? "" : "break"}">
        <svg viewBox="0 0 150 150" aria-hidden="true"><circle class="track" cx="75" cy="75" r="${R}" fill="none" stroke-width="9"/><circle class="bar" id="ringBar" cx="75" cy="75" r="${R}" fill="none" stroke-width="9" stroke-linecap="round" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg>
        <div class="center"><div><span class="time" id="pomoTime">${mmss(pomoLeft())}</span><span class="lbl">${esc(label)}${paused ? ` · ${esc(T("paused"))}` : ""}</span></div></div>
      </div>
      <div class="pomo-side">
        <input type="text" id="pomoTask" placeholder="${esc(T("working_on"))}" value="${esc(pomo.task)}" maxlength="120" aria-label="${esc(T("working_on"))}">
        <div class="row">
          <button class="bigplay" data-act="${running ? "pomo-pause" : "pomo-start"}" aria-label="${esc(running ? T("pause") : paused ? T("resume") : T("start"))}">${running ? ICON.pause : ICON.play}</button>
          <button class="icon-btn" data-act="pomo-reset" aria-label="${esc(T("reset"))}" title="${esc(T("reset"))}">${ICON.reset}</button>
          <button class="icon-btn" data-act="pomo-skip" aria-label="${esc(T("skip"))}" title="${esc(T("skip"))}">${ICON.skip}</button>
        </div>
        <div class="row" style="justify-content:space-between">
          <div class="cycles" title="${esc(T("until_long", { n: every - filled }))}">${Array.from({ length: every }, (_, i) => `<i class="${i < filled ? "on" : ""}"></i>`).join("")}</div>
          <span class="row" style="gap:6px"><button class="icon-btn small chime-btn" data-act="pomo-chime" aria-pressed="${s.sound.chime !== false}" title="${esc(T("chime"))}" aria-label="${esc(T("chime"))}">${s.sound.chime !== false ? "🔔" : "🔕"}</button>
          <select id="ambient" class="mini-select" aria-label="${esc(T("focus_sound"))}" title="${esc(T("focus_sound"))}">${AMB_KINDS.map(v => `<option value="${v}" ${s.sound.ambient === v ? "selected" : ""}>${esc(T("snd_" + v))}</option>`).join("")}</select></span>
        </div>
      </div>
    </div>
    ${soundRow("sndVol")}
    ${pomo.mode === "focus" && pomo.status === "idle" ? `<div class="pomo-lens" role="group" aria-label="${esc(T("focus"))}">${[25, 50, 60, 120].map(m => `<button data-act="pomo-len" data-m="${m}" aria-pressed="${Number(s.focus) === m}">${esc(m >= 60 ? digits(m / 60) + " " + T("hr_short") : digits(m) + " " + T("min_short"))}</button>`).join("")}</div>` : ""}
    ${renderLevel(todayFocus())}
    <div id="prayerWarn"></div>`;
  const pc = $("#pomo"); pc.dataset.amb = s.sound.ambient || "off"; pc.dataset.mode = pomo.mode === "focus" ? "focus" : "break"; pc.classList.toggle("running", running);
  updatePomoLive();
}
let shownFocus = -1;
function updatePomoLive() {
  const pcs = $("#pomo"); if (pcs?.classList.contains("scened") && pcs.dataset.sk !== sceneKey(fsTheme()) && document.activeElement?.id !== "pomoTask") renderPomo();
  const left = pomoLeft(), total = minutesFor(pomo.mode) * 60000;
  updateFs();
  const fm = todayFocus();
  if (fm !== shownFocus) {
    const lvlChanged = shownFocus >= 0 && lvlOf(fm) !== lvlOf(shownFocus); shownFocus = fm;
    if (lvlChanged && document.activeElement?.id !== "pomoTask") { renderPomo(); renderFs(); return; }
    const txt = "🍅 " + hm(fm);
    for (const id of ["focusPill", "fsFocus"]) { const e = document.getElementById(id); if (e) e.textContent = txt; }
    $$(".lvl-min").forEach(e => e.textContent = hm(fm));
  }
  const t = $("#pomoTime"); if (t) t.textContent = mmss(left);
  const im = $("#imTime"); if (im) {
    const st = pomo.status, d = $("#timerDrawer");
    im.textContent = mmss(left);
    $("#imMode").textContent = ({ focus: T("focus"), short: T("brk"), long: T("long_break") }[pomo.mode] || "") + (st === "paused" ? ` · ${T("paused")}` : "");
    const C = 2 * Math.PI * 15; $("#imBar").style.strokeDasharray = C; $("#imBar").style.strokeDashoffset = String(C * (left / total));
    d.classList.toggle("running", st === "running"); d.classList.toggle("paused", st === "paused"); d.classList.toggle("on-break", pomo.mode !== "focus"); d.classList.toggle("idle", st === "idle");
    // Idle: the mode and its length. Running or paused: the time left.
    if (st === "idle") { im.textContent = digits(mmss(left)); $("#imMode").textContent = ({ focus: T("focus"), short: T("brk"), long: T("long_break") }[pomo.mode] || ""); }
    $("#islandMini").title = `${T("card_pomo")} · ${$("#imMode").textContent} ${im.textContent}`;
  }
  const tb = $("#timerBadge"); if (tb) { const run = pomo.status === "running" || pomo.status === "paused"; tb.hidden = !run; if (run) tb.textContent = mmss(left); $("#timerBtn").classList.toggle("running", pomo.status === "running"); }
  const bar = $("#ringBar"); if (bar) bar.setAttribute("stroke-dashoffset", String(CIRC * (1 - Math.min(1, left / total))));
  document.title = pomo.status === "running" ? `${mmss(left)} · ${pomo.mode === "focus" ? T("focus") : T("brk")}` : "New Tab";
  const w = $("#prayerWarn");
  if (w) {
    const np = nextPrayer(), show = pomo.mode === "focus" && np.at.getTime() < Date.now() + left;
    const html = show ? `<div class="prayer-warn">${esc(T("prayer_warn", { name: pName(np.key), time: fmt(np.at) }))}${S().pauseForPrayer ? esc(T("will_pause")) : ""}</div>` : "";
    if (w.innerHTML !== html) w.innerHTML = html;
  }
}
function localWorker(msg) { // preview outside Chrome only: stands in for background.js
  const s = S();
  if (msg.type === "pomo-start") { const ms = pomo.status === "paused" ? pomo.remaining : minutesFor(pomo.mode) * 60000; Object.assign(pomo, { status: "running", endsAt: Date.now() + ms, remaining: 0 }); if (msg.task != null) pomo.task = msg.task; }
  if (msg.type === "pomo-pause") Object.assign(pomo, { status: "paused", remaining: Math.max(0, pomo.endsAt - Date.now()) });
  if (msg.type === "pomo-reset") Object.assign(pomo, { status: "idle", remaining: 0, endsAt: 0 });
  if (msg.type === "pomo-mode") Object.assign(pomo, { mode: msg.mode, status: "idle", remaining: 0, endsAt: 0 });
  if (msg.type === "pomo-task") pomo.task = msg.task;
  if (msg.type === "pomo-skip") { pomo.mode = pomo.mode === "focus" ? (((pomo.cycle + 1) % (Number(s.longEvery) || 4)) ? "short" : "long") : "focus"; Object.assign(pomo, { status: "idle", remaining: 0, endsAt: 0 }); }
  if (msg.type?.startsWith("pomo")) { store.set({ pomo }); renderPomo(); MZSound?.ambient(pomo.status === "running" && pomo.mode === "focus" ? s.sound.ambient : "off", s.sound.volume); }
}

// ---------- tasks + notes (per space) ----------
function heroLinks() {
  const el = $("#heroLinks"); if (!el) return;
  const open = SP().tasks.filter(t => !t.done).length, nt = notes.filter(n => mzDayKey(new Date(n.at)) === mzDayKey()).length;
  el.innerHTML = `${W().today ? `<button class="chip-btn" data-act="view" data-id="projects" title="${esc(T("view_projects"))}">☑️ ${esc(T("hl_tasks", { n: digits(open) }))}</button>` : ""}<button class="chip-btn" data-act="view" data-id="journal" title="${esc(T("view_journal"))}">📝 ${esc(T("hl_notes", { n: digits(nt) }))}</button>`;
}
function renderToday() {
  if (!W().today) return;
  const sp = SP(), open = sp.tasks.filter(t => !t.done).length, done = sp.tasks.length - open;
  const tab = (id, label) => `<button role="tab" data-act="tab" data-tab="${id}" aria-selected="${todayTab === id}">${label}</button>`;
  const body = todayTab === "tasks" ? `
    <form class="row" data-form="task"><input type="text" id="taskInput" class="grow" placeholder="${esc(T("add_task"))}" maxlength="200" aria-label="${esc(T("add_task"))}"><button class="icon-btn ink" aria-label="${esc(T("add"))}">${ICON.plus}</button></form>
    ${sp.tasks.length ? `<div class="list">${sp.tasks.map(t => `<label class="task ${t.done ? "done" : ""} ${t.id === fresh ? "new" : ""}"><input type="checkbox" data-task="${esc(t.id)}" ${t.done ? "checked" : ""}><span>${esc(t.text)}</span><button class="icon-btn small x" data-act="task-del" data-id="${esc(t.id)}" aria-label="${esc(T("delete"))}">${ICON.x}</button></label>`).join("")}</div>` : `<div class="empty">${esc(T("tasks_empty"))}</div>`}
    ${done ? `<button class="btn small ghost" data-act="tasks-clear" style="align-self:flex-start">${esc(T("clear_done", { n: done }))}</button>` : ""}`
    : `<textarea id="notesArea" placeholder="${esc(T("notes_ph"))}" aria-label="${esc(T("notes"))}">${esc(sp.notes)}</textarea>`;
  heroLinks();
  $("#today").innerHTML = `<div class="seg tabs" role="tablist">${tab("tasks", `${esc(T("tasks"))}${open ? ` <b>${open}</b>` : ""}`)}${tab("notes", esc(T("notes")))}</div>${body}`;
}

// ---------- shortcuts + pinned projects (per space) ----------
const IS_CHROME = !!globalThis.chrome?.runtime?.getURL && !/Firefox\//.test(navigator.userAgent);
const favicon = url => (EXT ? `${chrome.runtime.getURL("/_favicon/")}?pageUrl=${encodeURIComponent(url)}&size=32` : "");
// Real site icons: fetched by domain (DuckDuckGo's icon service), with Chrome's own as a second try and a letter as the last.
const host = url => { try { return new URL(url).hostname; } catch { return ""; } };
const letterIcon = label => `<span class="letter">${esc((label || "?").trim()[0]?.toUpperCase() || "?")}</span>`;
function iconFor(url, label) {
  const h = host(url);
  if (!h || S().siteIcons === "letters") return EXT && h && IS_CHROME ? `<img src="${esc(favicon(url))}" alt="">` : letterIcon(label);
  const second = EXT && IS_CHROME ? favicon(url) : "";
  return `<img class="site-ic" src="https://icons.duckduckgo.com/ip3/${esc(h)}.ico" alt="" loading="lazy" data-second="${esc(second)}" data-letter="${esc((label || "?").trim()[0]?.toUpperCase() || "?")}">`;
}
// A missing or blank icon falls back: Chrome's icon, then the letter.
document.addEventListener("error", e => {
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.classList.contains("site-ic")) return;
  if (img.dataset.second) { img.src = img.dataset.second; img.dataset.second = ""; return; }
  const sp = document.createElement("span"); sp.className = "letter"; sp.textContent = img.dataset.letter || "?"; img.replaceWith(sp);
}, true);
document.addEventListener("load", e => { const img = e.target; if (img instanceof HTMLImageElement && img.classList.contains("site-ic") && img.naturalWidth <= 1) img.dispatchEvent(new Event("error")); }, true);
const pathOf = u => { try { const p = new URL(u).pathname.replace(/\/$/, ""); return p.length > 18 ? p.slice(0, 17) + "…" : p; } catch { return ""; } };
// Close an open project menu when clicking elsewhere or opening another one.
document.addEventListener("pointerdown", e => { for (const d of $$("details.proj-pill[open]")) if (!d.contains(e.target)) d.open = false; });
document.addEventListener("toggle", e => { const d = e.target; if (d.matches?.("details.proj-pill") && d.open) for (const o of $$("details.proj-pill[open]")) if (o !== d) o.open = false; }, true);
function renderLinks() {
  if (!W().links) return;
  const sp = SP();
  const tiles = sp.links.map(l => `<div class="link-tile ${l.id === fresh ? "new" : ""}"><a href="${esc(l.url)}" title="${esc(l.url)}">${iconFor(l.url, l.title)}<span>${esc(l.title)}</span></a><button class="del" data-act="link-del" data-id="${esc(l.id)}" aria-label="${esc(T("remove", { name: l.title }))}">✕</button></div>`).join("");
  const add = addingLink
    ? `<form class="link-form" data-form="link"><span class="lf-label">${esc(T("new"))}</span><input type="text" id="linkTitle" placeholder="${esc(T("name"))}" required maxlength="30" aria-label="${esc(T("name"))}"><input type="text" inputmode="url" id="linkUrl" placeholder="${esc(T("address_ph"))}" required aria-label="URL"><button class="lf-btn go">${esc(T("add"))}</button><button type="button" class="lf-btn" data-act="link-add" aria-label="${esc(T("cancel"))}">✕</button></form>`
    : sp.links.length < 14 ? `<button class="link-tile add-tile" data-act="link-add">+ ${sp.links.length ? "" : esc(T("add_shortcut"))}</button>` : "";
  const pins = sp.projects.filter(p => p.pinned).map(p => `
    <details class="proj-pill" data-color="${esc(p.color)}"><summary><span class="dot"></span>${esc(p.name)}${p.links.length ? `<small>${esc(digits(p.links.length))}</small>` : ""}<svg class="caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>
      <div class="pop">
        <div class="pop-head"><span class="dot"></span><b>${esc(p.name)}</b>${p.links.length > 1 ? `<button class="btn small" data-act="proj-open-all" data-id="${esc(p.id)}">${ICON.open} ${esc(T("open_all"))}</button>` : ""}</div>
        ${p.desc ? `<p class="pop-desc">${esc(p.desc)}</p>` : ""}
        <div class="pop-links">${p.links.length ? p.links.map(l => `<a href="${esc(l.url)}" data-proj="${esc(p.id)}" title="${esc(l.url)}">${iconFor(l.url, l.label)}<span><b>${esc(l.label)}</b><small dir="ltr">${esc(host(l.url) + pathOf(l.url))}</small></span></a>`).join("") : `<span class="muted pop-empty">${esc(T("no_links"))}</span>`}</div>
        <div class="pop-foot"><button class="btn small ghost" data-act="proj-addlink" data-id="${esc(p.id)}">${esc(T("add_link"))}</button><button class="btn small" data-act="proj-edit" data-id="${esc(p.id)}">${ICON.edit} ${esc(T("edit"))}</button></div>
      </div></details>`).join("");
  $("#links").innerHTML = `<div class="link-dock">${tiles + add}</div>` + (pins ? `<span class="links-sep" aria-hidden="true"></span>${pins}` : "");
}

// ---------- launch playlists (per space) ----------
const dayName = n => new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(new Date(2024, 0, 7 + n)); // 7 Jan 2024 was a Sunday
const daysLabel = d => (d.length === 7 ? T("every_day") : [...d].sort().join() === "1,2,3,4,5" ? T("weekdays") : [...d].sort().map(dayName).join(" "));
const favStack = links => links.slice(0, 4).map(l => `<span class="fav">${iconFor(l.url, l.label)}</span>`).join("");
function renderMixes() {
  const el = $("#mixes"); if (!W().mixes) { el.hidden = true; return; }
  el.hidden = false;
  const mixes = SP().mixes;
  el.innerHTML = `
    <div class="shelf-head"><span class="sticker s-coral tilt">⚡ ${esc(T("mixes"))}</span><span class="mono-label">${esc(T("mixes_sub"))}</span></div>
    <div class="shelf">${mixes.map(m => `
      <article class="mix" data-color="${esc(m.color)}">
        <button class="mix-cover" data-act="mix-play" data-id="${esc(m.id)}" data-name="${esc(m.name)}" aria-label="${esc(T("play_mix"))} ${esc(m.name)}" title="${esc(m.links.map(l => l.label).join(" · "))}">
          <span class="mix-emoji" aria-hidden="true">${esc(m.emoji)}</span>
          <span class="mix-favs" aria-hidden="true">${favStack(m.links)}</span>
          <span class="mix-play" aria-hidden="true">${ICON.open}</span>
          ${m.lastPlay && Date.now() - m.lastPlay < 3 * 3600e3 ? `<span class="sticker s-yellow tilt corner">✓ ${esc(T("opened", { t: rel(m.lastPlay) }))}</span>` : ""}
        </button>
        <div class="mix-info">
          <div class="grow"><b>${esc(m.name)}</b><span class="mono-label">${esc(T("apps", { n: m.links.length }))}${m.at && m.days?.length ? ` · ⏰ ${esc(m.at)} ${esc(daysLabel(m.days))}` : ""}</span></div>
          <button class="icon-btn small" data-act="mix-edit" data-id="${esc(m.id)}" aria-label="${esc(T("edit"))}" title="${esc(T("edit"))}">${ICON.edit}</button>
        </div>
      </article>`).join("")}
      <button class="mix mix-new" data-act="mix-new"><span class="plus" aria-hidden="true">${ICON.plus}</span><b>${esc(T("new_mix"))}</b></button>
    </div>`;
}
function openMixPicker() {
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(T("new_mix"))}"><div class="drawer-inner">
    <div class="drawer-head"><h2>${esc(T("new_mix"))}</h2><button class="btn small" data-act="close">${esc(T("cancel"))}</button></div>
    <div class="drawer-body">
      <p class="muted" style="margin:0">${esc(T("mix_pick"))}</p>
      <div class="tpl-grid">${MZ_MIX_TEMPLATES.map((t, i) => `
        <button class="tpl" data-color="${t.color}" data-act="mix-tpl" data-i="${i}">
          <span class="mix-emoji" aria-hidden="true">${t.emoji}</span><b>${esc(t.name)}</b>
          <span class="mono-label">${esc(t.links.map(l => l.label).join(" · "))}</span>
          ${t.at ? `<span class="sticker s-yellow tilt corner">⏰ ${t.at}</span>` : ""}
        </button>`).join("")}
        <button class="tpl blank" data-act="mix-tpl" data-i="-1"><span class="mix-emoji" aria-hidden="true">＋</span><b>${esc(T("blank"))}</b></button>
      </div>
    </div></div></aside>`;
}
function openMix(id, tpl) {
  const m = SP().mixes.find(x => x.id === id) || { id: "", name: "", emoji: "⚡", color: COLORS[SP().mixes.length % COLORS.length], links: [], at: "", ...(tpl ? structuredClone(tpl) : {}) };
  if (!m.days?.length) m.days = [1, 2, 3, 4, 5];
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(T("mixes"))}">
    <form data-form="mix" data-id="${esc(m.id)}" class="drawer-inner">
      <div class="drawer-head"><h2>${esc(m.name || T("new_mix"))}</h2><button type="button" class="btn small" data-act="close">${esc(T("cancel"))}</button></div>
      <div class="drawer-body">
        <div class="form-row">
          <label class="field" style="flex:0 0 76px">${esc(T("emoji"))}<input type="text" id="mEmoji" value="${esc(m.emoji)}" maxlength="2"></label>
          <label class="field">${esc(T("mix_name"))}<input type="text" id="mName" value="${esc(m.name)}" required maxlength="32"></label>
        </div>
        <div class="field">${esc(T("color"))}${swatches("mColor", m.color)}</div>
        <div class="field">${esc(T("apps_label"))}<div id="lrows">${(m.links.length ? m.links : [{}, {}, {}]).map(linkRow).join("")}</div>
          <button type="button" class="btn small" data-act="lrow-add" style="align-self:flex-start">${esc(T("add_link"))}</button></div>
        <div class="form-row">
          <label class="field" style="flex:0 0 140px">${esc(T("ring_at"))}<input type="time" id="mAt" value="${esc(m.at)}"></label>
          <div class="field">${esc(T("ring_days"))}<div class="day-chips">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="chip"><input type="checkbox" name="mDay" value="${d}" ${m.days.includes(d) ? "checked" : ""}><span>${esc(dayName(d))}</span></label>`).join("")}</div></div>
        </div>
        <span class="mono-label muted">${esc(T("no_ring"))}</span>
      </div>
      <div class="drawer-foot">${m.id ? `<button type="button" class="btn danger" data-act="mix-del" data-id="${esc(m.id)}">${esc(T("delete"))}</button>` : "<span></span>"}<button class="btn primary">${esc(T("save"))}</button></div>
    </form></aside>`;
  setTimeout(() => $("#mName")?.focus(), 30);
}
function saveMix(form) {
  const sp = SP(), id = form.dataset.id;
  const links = $$(".lrow", form).map(r => ({ label: $(".l-label", r).value.trim().slice(0, 30), url: fixUrl($(".l-url", r).value) })).filter(l => l.url).map(l => ({ id: newId(), ...l, label: l.label || new URL(l.url).hostname.replace(/^www\./, "") })).slice(0, 12);
  const data = { name: $("#mName").value.trim().slice(0, 32), emoji: $("#mEmoji").value.trim().slice(0, 2) || "⚡", color: form.querySelector("input[name=mColor]:checked")?.value || "coral", links, at: /^\d\d:\d\d$/.test($("#mAt").value) ? $("#mAt").value : "", days: $$("input[name=mDay]:checked", form).map(c => Number(c.value)) };
  if (!data.name) return;
  const m = sp.mixes.find(x => x.id === id);
  if (m) Object.assign(m, data); else sp.mixes.push({ id: newId(), lastPlay: 0, ...data });
  save(); closeOverlay(); renderMixes();
}
function playMix(id) {
  const m = SP().mixes.find(x => x.id === id); if (!m) return;
  if (!m.links.length) { openMix(id); return; }
  m.lastPlay = Date.now(); save(); renderMixes(); flash(`.mix-cover[data-id="${id}"]`, "launch");
  toast(T("mix_opening", { n: m.links.length, name: m.name }));
  if (EXT) send({ type: "mix-play", space: SPACE().id, id });
  else { m.links.forEach(l => window.open(l.url, "_blank", "noopener")); }
}

// ---------- projects view ----------
const initials = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
function renderProjects() {
  const sp = SP(), sp0 = SPACE();
  const statusOrder = { active: 0, paused: 1, done: 2 };
  const list = [...sp.projects].sort((a, b) => (b.pinned - a.pinned) || (statusOrder[a.status] - statusOrder[b.status]) || (b.lastOpen || 0) - (a.lastOpen || 0));
  const keep = $("#today"); if (keep && $("#v-projects").contains(keep)) document.body.append(keep); // keep the tasks card alive across re-renders
  $("#v-projects").innerHTML = `
    <div class="view-head"><h2>${esc(sp0.emoji)} ${esc(sp0.name)} <span class="muted">· ${esc(T("projects_title"))}</span></h2><button class="btn primary" data-act="proj-new">${esc(T("new_project"))}</button></div>
    <div class="proj-layout"><aside class="proj-aside" id="todaySlot"></aside><div class="proj-mainc">
    ${list.length ? `<div class="proj-grid">${list.map(p => `
      <article class="proj card" data-color="${esc(p.color)}">
        ${p.status === "active" && p.lastOpen && Date.now() - p.lastOpen < 864e5 ? `<span class="sticker s-yellow tilt corner">HOT</span>` : ""}
        <div class="proj-top">
          <span class="bubble">${esc(initials(p.name))}</span>
          <div class="grow"><h3>${esc(p.name)}</h3><span class="mono-label">${esc(T("status_" + p.status))} · ${esc(p.lastOpen ? T("opened", { t: rel(p.lastOpen) }) : T("not_opened"))}</span></div>
          <button class="icon-btn small ${p.pinned ? "on" : ""}" data-act="proj-pin" data-id="${esc(p.id)}" aria-pressed="${!!p.pinned}" title="${esc(p.pinned ? T("unpin") : T("pin"))}" aria-label="${esc(p.pinned ? T("unpin") : T("pin"))}">${ICON.pin}</button>
          <button class="icon-btn small" data-act="proj-edit" data-id="${esc(p.id)}" title="${esc(T("edit"))}" aria-label="${esc(T("edit"))}">${ICON.edit}</button>
        </div>
        ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ""}
        ${p.links.length ? `<div class="plinks">${p.links.map(l => `<a class="plink" href="${esc(l.url)}" data-proj="${esc(p.id)}" title="${esc(l.url)}">${iconFor(l.url, l.label)}<span>${esc(l.label)}</span></a>`).join("")}</div>` : `<div class="empty">${esc(T("no_links"))}</div>`}
        ${p.links.length > 1 ? `<button class="btn small" data-act="proj-open-all" data-id="${esc(p.id)}" style="align-self:flex-start">${ICON.open} ${esc(T("open_all"))} (${p.links.length})</button>` : ""}
      </article>`).join("")}</div>` : `<div class="card empty-big"><p>${esc(T("projects_empty"))}</p><button class="btn primary" data-act="proj-new">${esc(T("new_project"))}</button></div>`}</div></div>`;
  const tc = $("#today"); if (tc && $("#todaySlot")) { $("#todaySlot").append(tc); tc.hidden = !W().today; renderToday(); }
}
function touchProject(id) { const p = SP().projects.find(x => x.id === id); if (p) { p.lastOpen = Date.now(); save(); } }
function linkRow(l = {}) {
  return `<div class="lrow"><input type="text" class="l-label" placeholder="${esc(T("link_label_ph"))}" value="${esc(l.label || "")}" maxlength="30" aria-label="${esc(T("link_label_ph"))}"><input type="text" inputmode="url" class="l-url" placeholder="https://…" value="${esc(l.url || "")}" aria-label="URL"><button type="button" class="icon-btn small" data-act="lrow-del" aria-label="${esc(T("delete"))}">${ICON.x}</button></div>`;
}
const swatches = (name, cur) => `<div class="swatches" role="radiogroup">${COLORS.map(c => `<label class="sw" data-color="${c}" title="${c}"><input type="radio" name="${name}" value="${c}" ${cur === c ? "checked" : ""}><span></span></label>`).join("")}</div>`;
function openProject(id) {
  const p = SP().projects.find(x => x.id === id) || { id: "", name: "", color: COLORS[SP().projects.length % COLORS.length], status: "active", desc: "", links: [], notes: "" };
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(T("project"))}">
    <form data-form="project" data-id="${esc(p.id)}" class="drawer-inner">
      <div class="drawer-head"><h2>${esc(p.id ? p.name : T("new_project").replace("+ ", ""))}</h2><button type="button" class="btn small" data-act="close">${esc(T("cancel"))}</button></div>
      <div class="drawer-body">
        <label class="field">${esc(T("project_name"))}<input type="text" id="pName" value="${esc(p.name)}" required maxlength="40"></label>
        <label class="field">${esc(T("description"))}<input type="text" id="pDesc" value="${esc(p.desc)}" maxlength="140" placeholder="${esc(T("desc_ph"))}"></label>
        <div class="form-row">
          <div class="field">${esc(T("color"))}${swatches("pColor", p.color)}</div>
          <label class="field" style="flex:0 0 150px">${esc(T("status"))}<select id="pStatus">${["active", "paused", "done"].map(s => `<option value="${s}" ${p.status === s ? "selected" : ""}>${esc(T("status_" + s))}</option>`).join("")}</select></label>
        </div>
        <div class="field">${esc(T("links_label"))}<div id="lrows">${(p.links.length ? p.links : [{}, {}]).map(linkRow).join("")}</div>
          <button type="button" class="btn small" data-act="lrow-add" style="align-self:flex-start">${esc(T("add_link"))}</button></div>
        <label class="field">${esc(T("notes_hint"))}<textarea id="pNotes" rows="4">${esc(p.notes)}</textarea></label>
      </div>
      <div class="drawer-foot">${p.id ? `<button type="button" class="btn danger" data-act="proj-del" data-id="${esc(p.id)}">${esc(T("delete"))}</button>` : "<span></span>"}<button class="btn primary">${esc(T("save"))}</button></div>
    </form></aside>`;
  setTimeout(() => $("#pName")?.focus(), 30);
}
function saveProject(form) {
  const sp = SP(), id = form.dataset.id;
  const links = $$(".lrow", form).map(r => ({ id: newId(), label: $(".l-label", r).value.trim().slice(0, 30), url: fixUrl($(".l-url", r).value) })).filter(l => l.url).map(l => ({ ...l, label: l.label || new URL(l.url).hostname.replace(/^www\./, "") }));
  const data = { name: $("#pName").value.trim().slice(0, 40), desc: $("#pDesc").value.trim().slice(0, 140), color: form.querySelector("input[name=pColor]:checked")?.value || "coral", status: $("#pStatus").value, links, notes: $("#pNotes").value.slice(0, 5000) };
  if (!data.name) return;
  const p = sp.projects.find(x => x.id === id);
  if (p) Object.assign(p, data); else sp.projects.push({ id: newId(), pinned: false, lastOpen: 0, created: Date.now(), ...data });
  save(); closeOverlay(); renderSubbar(); renderView();
}

// ---------- ideas board ----------
let sk = null, skSpace = null, skMine = false;
function ideasHead(mode) {
  const sp0 = SPACE();
  return `<div class="view-head"><h2>${esc(sp0.emoji)} ${esc(sp0.name)} <span class="muted">· ${esc(T("ideas_title"))}</span></h2>
    <div class="row" style="gap:10px">${mode === "cards" ? `<span class="mono-label">${esc(T("drag_hint"))}</span>` : `<span class="mono-label">${esc(T("sk_hint"))}</span>`}
    <div class="seg ideas-mode" role="tablist"><button role="tab" data-act="ideas-mode" data-m="cards" aria-selected="${mode === "cards"}">🗂️ ${esc(T("sk_cards"))}</button><button role="tab" data-act="ideas-mode" data-m="sketch" aria-selected="${mode === "sketch"}">✏️ ${esc(T("sk_sketch"))}</button></div></div></div>`;
}
function renderIdeas() {
  const mode = S().ideasMode === "sketch" && globalThis.MZSketch ? "sketch" : "cards";
  if (mode === "sketch") {
    if (sk && $("#v-ideas .sk")) { $("#v-ideas .view-head").outerHTML = ideasHead(mode); if (skSpace !== S().space) { skSpace = S().space; sk.space(); } return; }
    $("#v-ideas").innerHTML = ideasHead(mode) + `<div class="sk" id="sk"></div>`;
    skSpace = S().space;
    sk = MZSketch.mount($("#sk"), { T, space: () => S().space,
      load: async () => (await store.get(["sketch"])).sketch,
      save: d => { skMine = true; Promise.resolve(store.set({ sketch: d })).finally(() => setTimeout(() => (skMine = false), 60)); } });
    return;
  }
  sk = null;
  const sp = SP(), proj = id => sp.projects.find(p => p.id === id);
  $("#v-ideas").innerHTML = `
    ${ideasHead(mode)}
    <div class="board">${COLS.map((c, ci) => {
      const cards = sp.ideas.filter(i => i.col === c).sort((a, b) => (a.order ?? a.created) - (b.order ?? b.created));
      return `<section class="bcol" data-col="${c}" data-i="${ci}">
        <header><h3>${esc(T("col_" + c))}</h3><span class="pill">${cards.length}</span></header>
        ${c === "ideas" ? `<form data-form="idea"><input type="text" id="ideaInput" placeholder="${esc(T("idea_ph"))}" maxlength="140" aria-label="${esc(T("idea_ph"))}"></form>` : ""}
        <div class="bcards">${cards.map(i => `<article class="idea ${i.id === fresh ? "new" : ""}" draggable="true" data-id="${esc(i.id)}" data-act="idea-open" tabindex="0">
          <div class="row" style="justify-content:space-between"><span class="tag" data-color="${TAGS[i.tag] || "lilac"}">${esc(i.tag || "Idea")}</span>${i.link ? `<a class="icon-btn small" href="${esc(i.link)}" target="_blank" rel="noopener" title="${esc(i.link)}" aria-label="Open link">${ICON.open}</a>` : ""}</div>
          <p>${esc(i.title)}</p>
          ${proj(i.project) ? `<span class="mono-label"><span class="dot" data-color="${esc(proj(i.project).color)}"></span>${esc(proj(i.project).name)}</span>` : ""}
        </article>`).join("")}</div></section>`; }).join("")}</div>`;
}
function openIdea(id) {
  const sp = SP(), i = sp.ideas.find(x => x.id === id); if (!i) return;
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(T("idea"))}">
    <form data-form="idea-edit" data-id="${esc(i.id)}" class="drawer-inner">
      <div class="drawer-head"><h2>${esc(T("idea"))}</h2><button type="button" class="btn small" data-act="close">${esc(T("cancel"))}</button></div>
      <div class="drawer-body">
        <label class="field">${esc(T("title"))}<input type="text" id="iTitle" value="${esc(i.title)}" required maxlength="140"></label>
        <div class="form-row">
          <label class="field">${esc(T("tag"))}<select id="iTag">${Object.keys(TAGS).map(t => `<option ${i.tag === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="field">${esc(T("column"))}<select id="iCol">${COLS.map(c => `<option value="${c}" ${i.col === c ? "selected" : ""}>${esc(T("col_" + c))}</option>`).join("")}</select></label>
          <label class="field">${esc(T("project"))}<select id="iProj"><option value="">${esc(T("none"))}</option>${sp.projects.map(p => `<option value="${esc(p.id)}" ${i.project === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
        </div>
        <label class="field">${esc(T("link_opt"))}<input type="text" inputmode="url" id="iLink" value="${esc(i.link || "")}" placeholder="https://claude.ai/artifact/…"></label>
        <label class="field">${esc(T("notes"))}<textarea id="iNotes" rows="6">${esc(i.notes || "")}</textarea></label>
      </div>
      <div class="drawer-foot"><button type="button" class="btn danger" data-act="idea-del" data-id="${esc(i.id)}">${esc(T("delete"))}</button><button class="btn primary">${esc(T("save"))}</button></div>
    </form></aside>`;
}
let dragId = "";
document.addEventListener("dragstart", e => { const c = e.target.closest?.(".idea"); if (!c) return; dragId = c.dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); c.classList.add("dragging"); });
document.addEventListener("dragend", e => { e.target.closest?.(".idea")?.classList.remove("dragging"); $$(".bcol.over").forEach(c => c.classList.remove("over")); });
document.addEventListener("dragover", e => { const col = e.target.closest?.(".bcol"); if (!col || !dragId) return; e.preventDefault(); $$(".bcol.over").forEach(c => c !== col && c.classList.remove("over")); col.classList.add("over"); });
document.addEventListener("drop", e => {
  const col = e.target.closest?.(".bcol"); if (!col || !dragId) return; e.preventDefault();
  const i = SP().ideas.find(x => x.id === dragId); dragId = "";
  if (!i) return;
  const before = e.target.closest(".idea");
  i.col = col.dataset.col;
  const siblings = SP().ideas.filter(x => x.col === i.col && x.id !== i.id).sort((a, b) => (a.order ?? a.created) - (b.order ?? b.created));
  const idx = before ? siblings.findIndex(x => x.id === before.dataset.id) : siblings.length;
  siblings.splice(idx < 0 ? siblings.length : idx, 0, i); siblings.forEach((x, n) => (x.order = n));
  save(); renderIdeas();
  if (i.col === "shipped") toast(T("shipped"));
});

// ---------- journal: notes saved from any site (link, time, screenshot) on a calendar ----------
let calMonth = null, selDay = "", noteQ = "", jKind = "note", jProj = "", jFilter = "all", noteEdit = null;
// Each note has a type, optional project, and #tags written right in the text.
const J_KINDS = ["note", "win", "todo", "idea", "learn"];
const J_ICON = { note: "📝", win: "🏆", todo: "☑️", idea: "💡", learn: "📚" };
const noteKind = n => J_KINDS.includes(n.kind) ? n.kind : "note";
const noteTags = t => [...new Set([...String(t || "").matchAll(/#([\p{L}\p{N}_-]{1,30})/gu)].map(m => m[1].toLowerCase()))].slice(0, 12);
const noteProj = n => { for (const sp of mz.spaces) { const p = mz.sp[sp.id]?.projects?.find(x => x.id === n.project); if (p) return p; } return null; };
const tagText = t => esc(t).replace(/#([\p{L}\p{N}_-]{1,30})/gu, (m, g) => `<button type="button" class="jtag" dir="auto" data-act="j-tag" data-t="${g.toLowerCase()}">#${g}</button>`);
function projOptions(cur, spaceId) {
  const ps = (mz.sp[spaceId || SPACE().id]?.projects || []);
  return `<option value="">${esc(T("j_no_project"))}</option>` + ps.map(p => `<option value="${esc(p.id)}" ${p.id === cur ? "selected" : ""}>${esc(p.name)}</option>`).join("");
}
const kindPicker = (cur, act) => `<div class="jk-row" role="radiogroup" aria-label="${esc(T("j_type"))}">${J_KINDS.map(k => `<button type="button" class="jk" role="radio" data-act="${act}" data-k="${k}" aria-checked="${k === cur}"><span aria-hidden="true">${J_ICON[k]}</span>${esc(T("jk_" + k))}</button>`).join("")}</div>`;
const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const saveNotes = () => store.set({ notes });
function noteCard(n) {
  const sp = mz.spaces.find(s => s.id === n.space), at = new Date(n.at), k = noteKind(n), pj = noteProj(n);
  if (noteEdit === n.id) return `<article class="jnote editing" data-id="${esc(n.id)}">
    <time><bdi>${fmt(at)}</bdi></time>
    <form class="jbody jedit" data-form="jedit" data-id="${esc(n.id)}">
      ${kindPicker(k, "j-ekind")}
      <textarea id="jeditText" dir="auto" rows="3" maxlength="4000" aria-label="${esc(T("edit"))}">${esc(n.text || "")}</textarea>
      <div class="jc-foot"><label class="jproj"><span>${esc(T("j_project"))}</span><select id="jeditProj">${projOptions(n.project, n.space)}</select></label><span class="jc-hint">${esc(T("j_hint"))}</span>
        <button type="button" class="btn small ghost" data-act="note-cancel">${esc(T("cancel"))}</button><button class="btn small primary">${esc(T("save"))}</button></div>
    </form>
  </article>`;
  return `<article class="jnote k-${k} ${n.id === fresh ? "new" : ""} ${k === "todo" && n.done ? "done" : ""}" data-id="${esc(n.id)}">
    <time><bdi>${fmt(at)}</bdi>${noteQ ? `<small>${esc(at.toLocaleDateString(locale(), { day: "numeric", month: "short" }))}</small>` : ""}</time>
    <div class="jbody">
      <div class="jtop">
        ${k === "todo" ? `<button type="button" class="jcheck" data-act="note-todo" data-id="${esc(n.id)}" aria-pressed="${!!n.done}" aria-label="${esc(T(n.done ? "j_undo" : "j_done"))}">${n.done ? "✓" : ""}</button>` : `<span class="jkind" title="${esc(T("jk_" + k))}">${J_ICON[k]} ${esc(T("jk_" + k))}</span>`}
        <span class="jtools"><button class="icon-btn small" data-act="note-edit" data-id="${esc(n.id)}" aria-label="${esc(T("edit"))}" title="${esc(T("edit"))}">${ICON.edit}</button><button class="icon-btn small x" data-act="note-del" data-id="${esc(n.id)}" aria-label="${esc(T("delete"))}" title="${esc(T("delete"))}">${ICON.x}</button></span>
      </div>
      ${n.url ? `<a class="jsite" href="${esc(n.url)}" target="_blank" rel="noopener" title="${esc(n.url)}">${iconFor(n.url, n.title || domain(n.url))}<b>${esc(n.title || domain(n.url))}</b><span class="mono-label">${esc(domain(n.url))}</span></a>` : ""}
      ${n.text ? `<p class="jtext" dir="auto">${tagText(n.text)}</p>` : ""}
      ${n.shot ? `<button class="jshot" data-act="shot-open" data-id="${esc(n.id)}" title="${esc(T("shot_hint"))}"><img data-shot="${esc(n.id)}" alt=""></button>` : ""}
      <footer>
        ${pj ? `<span class="pill jpj" data-color="${esc(pj.color)}" title="${esc(T("j_project"))}"><span class="dot"></span>${esc(pj.name)}</span>` : ""}
        ${sp ? `<span class="pill" data-color="${esc(sp.color)}">${esc(sp.emoji)} ${esc(sp.name)}</span>` : ""}
        ${n.edited ? `<span class="mono-label jedited">${esc(T("j_edited"))}</span>` : ""}
      </footer>
    </div>
  </article>`;
}
// how full a day was: wird, prayers, athkar, dhikr, water (0..5)
function dayScore(k) { const q = dayParts(k), wg = Number(S().waterGoal) || 8; return [q.w >= 1, q.p >= 1, q.a >= 1, q.d >= 1, W().body && (body[k]?.water || 0) >= wg].filter(Boolean).length; }
function dayDetails(k, all, todos, tdone) {
  const q = dayParts(k), ar = S().lang === "ar", goal = Number(S().wird.goal) || 10, wg = Number(S().waterGoal) || 8, bd = body[k] || {}, st = stats[k] || {}, h = ath.hist?.[k] || {};
  const nGoals = W().body ? 5 : 4, sc = dayScore(k), ses = st.sessions || 0, fm = st.focusMin || 0;
  const kinds = {}; for (const n of all) kinds[noteKind(n)] = (kinds[noteKind(n)] || 0) + 1;
  const tile = (cls, icon, title, val, sub, pct, extra = "") => `<div class="jd ${cls} ${pct >= 1 ? "ok" : ""}" style="--p:${Math.round(Math.min(1, pct || 0) * 100)}%">
      <div class="jd-top"><span class="jd-ic" aria-hidden="true">${icon}</span><span class="jd-t">${esc(title)}</span>${pct >= 1 ? `<span class="jd-ok" aria-hidden="true">✓</span>` : ""}</div>
      <b class="jd-v"><bdi>${val}</bdi></b><span class="jd-s">${sub}</span>${extra}<i class="jd-bar"></i></div>`;
  const prayers = `<div class="jd-pills">${P.PRAYERS.map(([key, en, a]) => `<span class="${prayed[k]?.[key] ? "on" : ""}" title="${esc(ar ? a : en)}">${esc(ar ? a : en)}</span>`).join("")}</div>`;
  const athx = `<div class="jd-pills"><span class="${h.m ? "on" : ""}">☀️ ${esc(T("jd_morning"))}</span><span class="${h.e ? "on" : ""}">🌙 ${esc(T("jd_evening"))}</span></div>`;
  const cups = `<div class="jd-cups" aria-hidden="true">${Array.from({ length: wg }, (_, i) => `<i class="${i < (bd.water || 0) ? "on" : ""}"></i>`).join("")}</div>`;
  const tom = ses ? `<div class="jd-tom" aria-hidden="true">${"🍅".repeat(Math.min(ses, 10))}${ses > 10 ? ` +${ses - 10}` : ""}</div>` : "";
  const kindLine = ["win", "idea", "learn", "todo"].filter(x => kinds[x]).map(x => `${J_ICON[x]} ${digits(kinds[x])}`).join(" · ");
  return `<section class="jdays">
    <header class="jd-head">
      <div class="jd-score" style="--p:${sc / nGoals}"><b><bdi>${digits(sc)}/${digits(nGoals)}</bdi></b></div>
      <div><strong>${esc(sc >= nGoals ? T("jd_full") : T("jd_score", { n: digits(sc), t: digits(nGoals) }))}</strong>
        <span>${esc(T("jd_sub"))}</span></div>
    </header>
    <div class="jd-grid">
      ${tile("p", "🕌", T("jd_prayers"), `${digits(q.pr)}/${digits(5)}`, esc(T("jd_prayed")), q.p, prayers)}
      ${tile("w", "📖", T("jd_quran"), digits(q.read), esc(T("jd_pages", { g: digits(goal) })), q.w)}
      ${tile("a", "📿", T("jd_athkar"), `${digits(q.ath)}/${digits(2)}`, esc(T("jd_dhikr", { n: digits(q.dh), g: digits(DHIKR_GOAL) })), (q.a + q.d) / 2, athx)}
      ${tile("f", "⏱️", T("jd_focus"), hm(fm), esc(T("jd_sessions", { n: digits(ses) })), null, tom)}
      ${W().body ? tile("h", "💧", T("jd_water"), `${digits(bd.water || 0)}/${digits(wg)}`, esc(T("jd_glasses")), (bd.water || 0) / wg, cups) : ""}
      ${W().body ? tile("s", "🧘", T("jd_stretch"), digits(bd.stretch || 0), esc(T("jd_breaks")), null) : ""}
      ${tile("t", "☑️", T("jd_todos"), `${digits(tdone)}/${digits(todos.length)}`, esc(T("jd_done")), todos.length ? tdone / todos.length : null)}
      ${tile("n", "📝", T("jd_notes"), digits(all.length), kindLine || esc(T("jd_written")), null)}
    </div>
  </section>`;
}
function renderJournal() {
  const today = mzDayKey(); selDay ||= today;
  if (!calMonth) { const [y, m] = selDay.split("-").map(Number); calMonth = new Date(y, m - 1, 1); }
  const byDay = {}; for (const n of notes) (byDay[mzDayKey(new Date(n.at))] ||= []).push(n);
  const y = calMonth.getFullYear(), mo = calMonth.getMonth(), lead = (new Date(y, mo, 1).getDay() + 6) % 7, days = new Date(y, mo + 1, 0).getDate();
  let cells = Array.from({ length: lead }, () => `<span></span>`).join("");
  for (let d = 1; d <= days; d++) {
    const k = mzDayKey(new Date(y, mo, d)), c = byDay[k]?.length || 0, ds = k <= today ? dayScore(k) : 0;
    cells += `<button style="--sc:${(ds / (W().body ? 5 : 4)).toFixed(2)}" class="cal-day ${ds ? "scored" : ""} ${ds >= (W().body ? 5 : 4) ? "full" : ""} ${c ? "has" : ""} ${k === today ? "is-today" : ""} ${k === selDay && !noteQ ? "sel" : ""}" data-act="cal-day" data-day="${k}" aria-label="${k}${c ? ` · ${c}` : ""}"><span>${d}</span>${c ? `<i>${"<b></b>".repeat(Math.min(3, c))}</i>` : ""}</button>`;
  }
  const q = noteQ.trim().toLowerCase();
  const hay = n => `${n.text} ${n.title} ${n.url} ${T("jk_" + noteKind(n))} ${noteProj(n)?.name || ""}`.toLowerCase();
  const all = (q ? notes.filter(n => q.startsWith("#") ? noteTags(n.text).includes(q.slice(1)) : hay(n).includes(q)) : byDay[selDay] || []).slice().sort((a, b) => (q ? b.at - a.at : a.at - b.at));
  const counts = {}; for (const n of all) counts[noteKind(n)] = (counts[noteKind(n)] || 0) + 1;
  if (jFilter !== "all" && !counts[jFilter]) jFilter = "all";
  const list = jFilter === "all" ? all : all.filter(n => noteKind(n) === jFilter);
  const [sy, sm, sd] = selDay.split("-").map(Number), selDate = new Date(sy, sm - 1, sd);
  // what the day held: prayers, focus, Quran pages, to-dos
  const pc = P.PRAYERS.filter(([k]) => prayed[selDay]?.[k]).length, fm = stats[selDay]?.focusMin || 0, wr = wird?.log?.[selDay] || 0;
  const todos = all.filter(n => noteKind(n) === "todo"), tdone = todos.filter(n => n.done).length;
  const sum = (icon, val, label, pct) => `<div class="jsum-i"><span class="jsum-ic" aria-hidden="true">${icon}</span><b>${val}</b><span>${esc(label)}</span>${pct != null ? `<i style="--p:${Math.round(Math.min(1, pct) * 100)}%"></i>` : ""}</div>`;
  const tagsHere = [...new Set(all.flatMap(n => noteTags(n.text)))].slice(0, 14);
  $("#v-journal").innerHTML = `
    <div class="view-head"><div><h2>${esc(T("view_journal"))}</h2><p class="jintro">${esc(T("j_intro"))} <kbd>Alt+Shift+S</kbd></p></div>
      <label class="search jsearch">${'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'}<input id="jq" type="search" placeholder="${esc(T("j_search"))}" value="${esc(noteQ)}" autocomplete="off"></label></div>
    <div class="journal">
      <aside class="card cal">
        <div class="cal-head">
          <button class="icon-btn small nav" data-act="cal-prev" aria-label="‹">${ICON.chev}</button>
          <h3>${esc(calMonth.toLocaleDateString(locale(), { month: "long", year: "numeric" }))}</h3>
          <button class="icon-btn small nav fwd" data-act="cal-next" aria-label="›">${ICON.chev}</button>
        </div>
        <div class="cal-grid">${[1, 2, 3, 4, 5, 6, 0].map(d => `<span class="cal-dow">${esc(dayName(d))}</span>`).join("")}${cells}</div>
        <button class="btn small" data-act="cal-today">${esc(T("today_btn"))}</button>
      </aside>
      <section class="jday">
        <header class="jday-head">
          ${q ? `<h3>${esc(T("results", { n: all.length }))}</h3><button class="btn small ghost" data-act="j-clear">${esc(T("j_clear"))}</button>` : `<div class="jdh-date"><span class="jdh-wd">${esc(selDate.toLocaleDateString(locale(), { weekday: "long" }))}${selDay === today ? ` · <b>${esc(T("view_today"))}</b>` : ""}</span>
            <h3>${esc(selDate.toLocaleDateString(locale(), { day: "numeric", month: "long", year: selDate.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }))}</h3>
            <span class="jdh-hijri">${esc(hijri(selDate))}${all.length ? ` · ${esc(T("j_count", { n: digits(all.length) }))}` : ""}</span></div>
          <div class="jdh-nav"><button class="icon-btn small nav" data-act="day-step" data-d="-1" aria-label="${esc(T("j_prev_day"))}" title="${esc(T("j_prev_day"))}">${ICON.chev}</button>${selDay !== today ? `<button class="btn small" data-act="cal-today">${esc(T("today_btn"))}</button>` : ""}<button class="icon-btn small nav fwd" data-act="day-step" data-d="1" aria-label="${esc(T("j_next_day"))}" title="${esc(T("j_next_day"))}">${ICON.chev}</button></div>`}
        </header>
        ${q ? "" : `
        <form class="jcompose k-${jKind}" data-form="jnote">
          ${kindPicker(jKind, "j-kind")}
          <textarea id="jnoteInput" dir="auto" rows="2" maxlength="4000" placeholder="${esc(T("j_ph_" + jKind))}" aria-label="${esc(T("j_ph_" + jKind))}"></textarea>
          <div class="jc-foot">
            <label class="jproj"><span>${esc(T("j_project"))}</span><select id="jProj">${projOptions(jProj)}</select></label>
            <span class="jc-hint">${esc(T("j_hint"))}</span>
            <button class="btn small primary">${ICON.plus} ${esc(T("add"))}</button>
          </div>
        </form>`}
        ${all.length ? `<div class="jfilters">
          <button type="button" class="jf" data-act="j-filter" data-k="all" aria-pressed="${jFilter === "all"}">${esc(T("j_all"))} <b>${digits(all.length)}</b></button>
          ${J_KINDS.filter(k => counts[k]).map(k => `<button type="button" class="jf" data-act="j-filter" data-k="${k}" aria-pressed="${jFilter === k}">${J_ICON[k]} ${esc(T("jk_" + k))} <b>${digits(counts[k])}</b></button>`).join("")}
          ${tagsHere.length ? `<span class="jf-sep" aria-hidden="true"></span>${tagsHere.map(t => `<button type="button" class="jtag" dir="auto" data-act="j-tag" data-t="${esc(t)}">#${esc(t)}</button>`).join("")}` : ""}
        </div>` : ""}
        <div class="jlist">${list.length ? list.map(noteCard).join("") : `<div class="empty jempty">${q ? esc(T("j_none")) : `<b>${esc(T("j_empty_t"))}</b><span>${esc(T("j_empty_s"))}</span>`}</div>`}</div>
      </section>
    </div>`;
  $$("img[data-shot]").forEach(async img => { const k = `shot:${img.dataset.shot}`, r = await store.get([k]); if (r[k]) img.src = r[k]; else img.closest(".jshot")?.remove(); });
  if (noteEdit) { const t = $("#jeditText"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
}
async function openShot(id) {
  const k = `shot:${id}`, r = await store.get([k]); if (!r[k]) return;
  const n = notes.find(x => x.id === id);
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div>
    <div class="lightbox" role="dialog" aria-modal="true" aria-label="${esc(n?.title || "Screenshot")}">
      <div class="lb-bar"><span>${esc(n?.title || "")}</span><span class="mono-label">${esc(T("shot_hint"))}</span><button class="icon-btn small" data-act="close" aria-label="${esc(T("cancel"))}">${ICON.x}</button></div>
      <div class="lb-frame"><img src="${esc(r[k])}" alt="" data-act="zoom"></div>
    </div>`;
}

// ---------- YouTube (optional) ----------
function renderYt() {
  if (!W().youtube) return;
  const all = Object.values(yt).sort((a, b) => (b.last?.at || b.added || 0) - (a.last?.at || a.added || 0));
  const tracked = all.filter(p => p.tracked), sugg = all.filter(p => !p.tracked && !p.dismissed).slice(0, 2);
  $("#yt").innerHTML = `
    <div class="card-head"><h3>${esc(T("yt_title"))}</h3></div>
    ${tracked.map(p => {
      const w = p.watched?.length || 0, pct = p.total ? Math.min(100, (w / p.total) * 100) : 0;
      const href = p.last?.video ? `https://www.youtube.com/watch?v=${encodeURIComponent(p.last.video)}&list=${encodeURIComponent(p.id)}` : `https://www.youtube.com/playlist?list=${encodeURIComponent(p.id)}`;
      return `<div class="yt-item"><div class="row"><span class="t">${esc(p.title || T("untitled"))}</span><button class="icon-btn small" data-act="yt-remove" data-id="${esc(p.id)}" aria-label="${esc(T("stop_tracking"))}">${ICON.x}</button></div>
        ${p.total ? `<div class="pl-progress"><span style="width:${pct}%"></span></div>` : ""}
        <div class="row" style="justify-content:space-between"><span class="mono-label">${p.total ? `${w} / ${p.total}` : esc(T("watched", { n: w }))}</span><a class="btn small" href="${esc(href)}">${esc(T("continue"))}</a></div></div>`; }).join("")}
    ${sugg.map(p => `<div class="suggest"><span>${esc(T("track_q", { name: p.title || "playlist" }))}</span><button class="btn small primary" data-act="yt-track" data-id="${esc(p.id)}">${esc(T("track"))}</button><button class="icon-btn small" data-act="yt-dismiss" data-id="${esc(p.id)}" aria-label="${esc(T("dismiss"))}">${ICON.x}</button></div>`).join("")}
    ${!tracked.length && !sugg.length ? `<div class="empty">${esc(T("yt_empty"))}</div>` : ""}
    <form class="row" data-form="yt"><input type="text" inputmode="url" id="ytUrl" class="grow" placeholder="${esc(T("yt_paste"))}" aria-label="${esc(T("yt_paste"))}"><button class="btn small">${esc(T("add"))}</button></form>`;
}

// ---------- settings ----------
function cityOptions(sel) {
  const known = P.CITIES.some(c => c[0] === sel);
  return (known ? "" : `<option selected>${esc(sel || "My location")}</option>`) + P.CITIES.map(([n]) => `<option ${n === sel ? "selected" : ""}>${esc(n)}</option>`).join("");
}
const opt = (v, cur, label) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(label)}</option>`;
const chk = (attr, key, on, label) => `<label class="check"><input type="checkbox" ${attr}="${key}" ${on ? "checked" : ""}>${esc(label)}</label>`;
function openSettings(focus) {
  const s = S(), w = W(), wd = s.wird, snd = s.sound;
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(T("settings"))}"><div class="drawer-inner">
    <div class="drawer-head"><h2>${esc(T("settings"))}</h2><button class="btn small primary" data-act="close">${esc(T("done"))}</button></div>
    <div class="drawer-body">
      <div class="section"><h3>${esc(T("language"))}</h3>
        <div class="seg" role="group">${[["en", "English"], ["fr", "Français"], ["ar", "العربية"]].map(([v, l]) => `<button data-act="lang" data-lang="${v}" aria-pressed="${s.lang === v}">${l}</button>`).join("")}</div>
      </div>
      <div class="section" id="spacesSection"><h3>${esc(T("spaces"))}</h3>
        ${mz.spaces.map(sp => `<div class="space-row" data-space="${esc(sp.id)}">
          <input type="text" class="sp-emoji" value="${esc(sp.emoji)}" maxlength="2" aria-label="Emoji">
          <input type="text" class="sp-name" value="${esc(sp.name)}" maxlength="24" aria-label="${esc(T("space_name"))}">
          <select class="sp-color" aria-label="${esc(T("color"))}">${COLORS.map(c => opt(c, sp.color, c)).join("")}</select>
          ${mz.spaces.length > 1 ? `<button class="icon-btn small" data-act="space-del" data-id="${esc(sp.id)}" aria-label="${esc(T("delete_space"))}" title="${esc(T("delete_space"))}">${ICON.x}</button>` : ""}
        </div>`).join("")}
        <button class="btn small" data-act="space-add" style="align-self:flex-start">${esc(T("add_space"))}</button>
      </div>
      <div class="section"><h3>${esc(T("show_on_page"))}</h3>
        <div class="toggles">${["links", "mixes", "verse", "athkar", "wird", "timer", "today", "youtube", "body"].map(k => chk("data-widget", k, w[k], T("w_" + k))).join("")}</div>
        <div class="form-row">
          <label class="field">💧 ${esc(T("water_goal"))}<input type="number" min="1" max="20" data-set="waterGoal" value="${Number(s.waterGoal) || 8}"></label>
          <label class="field">💧 ${esc(T("water_every"))}<input type="number" min="15" max="240" step="5" data-set="waterEvery" value="${Number(s.waterEvery) || 60}"></label>
          <label class="field">🧘 ${esc(T("stretch_every"))}<input type="number" min="15" max="240" step="5" data-set="stretchEvery" value="${Number(s.stretchEvery) || 45}"></label>
        </div>
        <div class="form-row">
          <label class="field">${esc(T("timer_place"))}<select data-set="timerDock">${opt("drawer", s.timerDock, T("timer_drawer"))}${opt("page", s.timerDock, T("timer_page"))}</select></label>
          <label class="field">${esc(T("timer_side"))}<select data-set="timerSide">${opt("right", s.timerSide, T("side_right"))}${opt("left", s.timerSide, T("side_left"))}</select></label>
          <label class="field">${esc(T("site_icons"))}<select data-set="siteIcons">${opt("web", s.siteIcons, T("icons_web"))}${opt("letters", s.siteIcons, T("icons_letters"))}</select></label>
          <div class="row" style="align-self:flex-end"><button class="btn small" data-act="layout-edit">✥ ${esc(T("edit_layout"))}</button></div>
        </div>
      </div>
      <div class="section"><h3>${esc(T("you_place"))}</h3>
        <label class="field">${esc(T("your_name"))}<input type="text" data-set="name" value="${esc(s.name)}" maxlength="30" placeholder="${esc(T("name_ph"))}"></label>
        <div class="form-row">
          <label class="field">${esc(T("city"))}<select data-set="city">${cityOptions(s.city)}</select></label>
          <div><button class="btn" data-act="locate" style="width:100%">${esc(T("use_location"))}</button></div>
        </div>
        <details><summary>${esc(T("advanced_prayer"))}</summary><div>
          <div class="form-row">
            <label class="field">${esc(T("latitude"))}<input type="number" step="0.0001" id="sLat" data-set="lat" value="${esc(s.lat)}"></label>
            <label class="field">${esc(T("longitude"))}<input type="number" step="0.0001" id="sLng" data-set="lng" value="${esc(s.lng)}"></label>
          </div>
          <div class="form-row">
            <label class="field">${esc(T("calculation"))}<select id="sMethod" data-set="method">${Object.entries(P.METHODS).map(([k, m]) => opt(k, s.method, m.name)).join("")}</select></label>
            <label class="field">${esc(T("asr"))}<select data-set="asr">${opt(1, s.asr, T("asr_std"))}${opt(2, s.asr, T("asr_hanafi"))}</select></label>
          </div>
        </div></details>
      </div>
      <div class="section"><h3>${esc(T("reminders"))} · ${esc(T("sound"))}</h3>
        <div class="form-row"><label class="field">${esc(T("remind_before"))}<select data-set="alertMin">${[0, 5, 10, 15, 20].map(m => opt(m, s.alertMin, m ? T("min", { n: m }) : T("off"))).join("")}</select></label></div>
        ${chk("data-set", "prayerAlerts", s.prayerAlerts, T("notify_pray"))}
        <div class="pp-table" role="table" aria-label="${esc(T("by_prayer"))}">
          <div class="pp-row pp-head" role="row"><span>${esc(T("by_prayer"))}</span><span>${esc(T("time"))}</span><span title="${esc(T("adjust_mosque"))}">± ${esc(T("min_short"))}</span><span>🔊 ${esc(T("athan"))}</span><span>🔔 ${esc(T("alert"))}</span></div>
          ${(() => { const t = prayerDay(); return P.PRAYERS.map(([k]) => `<div class="pp-row" role="row">
            <b>${esc(pName(k))}<small lang="ar">${esc(P.PRAYERS.find(p => p[0] === k)[2])}</small></b>
            <span class="mono pp-time"><bdi>${fmt(t[k])}</bdi></span>
            <input type="number" class="pp-off" min="-60" max="60" data-off="${k}" value="${esc(s.offsets?.[k] || 0)}" aria-label="${esc(T("adjust_mosque"))} · ${esc(pName(k))}">
            <label class="switch"><input type="checkbox" data-pp="${k}|athan" ${s.perPrayer[k].athan ? "checked" : ""} aria-label="${esc(T("athan"))} · ${esc(pName(k))}"><i></i></label>
            <label class="switch"><input type="checkbox" data-pp="${k}|notify" ${s.perPrayer[k].notify ? "checked" : ""} aria-label="${esc(T("alert"))} · ${esc(pName(k))}"><i></i></label>
          </div>`).join(""); })()}
        </div>
        <span class="mono-label muted">${esc(T("adjust_mosque"))}</span>
        ${chk("data-set", "pauseForPrayer", s.pauseForPrayer, T("pause_prayer"))}
        ${chk("data-athan", "on", s.athan.on, T("athan_on"))}
        <div class="form-row">
          <label class="field">${esc(T("athan_voice"))}<select data-athan="voice">${MZ_ATHANS.map((v, i) => opt(v, s.athan.voice, T("voice_n", { n: i + 1 }))).join("")}</select></label>
          <div class="row"><button class="btn small" data-act="athan-preview">${esc(T("preview_athan"))}</button><button class="btn small ghost" data-act="athan-stop">${esc(T("stop_athan"))}</button><button class="btn small" data-act="athan-test">🔔 ${esc(T("test_notif"))}</button></div>
        </div>
        <label class="field">${esc(T("volume"))}<input type="range" min="0.1" max="1" step="0.1" data-snd="volume" value="${esc(snd.volume)}"></label>
        <span class="mono-label muted">${esc(T("athan_note"))}</span>
      </div>
      <div class="section"><h3>📿 ${esc(T("athkar"))}</h3>
        ${chk("data-athkar", "remind", s.athkar.remind, T("athkar_remind"))}
        <div class="form-row">
          <label class="field">${esc(T("athkar_morning_at"))}<select data-athkar="morningAfter">${[0, 10, 15, 30, 45, 60].map(m => opt(m, s.athkar.morningAfter, T("after_fajr", { n: m }))).join("")}</select></label>
          <label class="field">${esc(T("athkar_evening_at"))}<select data-athkar="eveningAfter">${[0, 10, 15, 30, 45, 60].map(m => opt(m, s.athkar.eveningAfter, T("after_asr", { n: m }))).join("")}</select></label>
        </div>
      </div>
      <div class="section"><h3>${esc(T("wird_settings"))}</h3>
        ${chk("data-wird", "on", wd.on, T("wird_on"))}
        <div class="form-row">
          <label class="field">${esc(T("pages_goal"))}<input type="number" min="1" max="60" data-wird="goal" value="${esc(wd.goal)}"></label>
          <label class="field">${esc(T("remind_at"))}<input type="time" data-wird="remindAt" value="${esc(wd.remindAt)}"></label>
          <label class="field">${esc(T("path_days"))}<select data-wird="days">${[21, 30, 40].map(d => opt(d, wd.days, d)).join("")}</select></label>
          <label class="field">${esc(T("current_page"))}<input type="number" min="1" max="604" id="wPage" value="${esc(wird.page)}"></label>
        </div>
        <button class="btn small" data-act="wird-restart" style="align-self:flex-start">${esc(T("restart_path"))}</button>
      </div>
      <div class="section"><h3>${esc(T("timer_minutes"))}</h3>
        <div class="form-row">
          <label class="field">${esc(T("focus"))}<input type="number" min="1" max="180" data-set="focus" value="${esc(s.focus)}"></label>
          <label class="field">${esc(T("brk"))}<input type="number" min="1" max="60" data-set="short" value="${esc(s.short)}"></label>
          <label class="field">${esc(T("long_break"))}<input type="number" min="1" max="90" data-set="long" value="${esc(s.long)}"></label>
        </div>
        ${chk("data-set", "autoStart", s.autoStart, T("auto_start"))}
      </div>
      <div class="section"><h3>${esc(T("verse_look"))}</h3>
        <div class="form-row">
          <label class="field">${esc(T("show"))}<select data-set="inspiration">${opt("quran", s.inspiration, T("sh_quran"))}${opt("reminders", s.inspiration, T("sh_reminders"))}${opt("both", s.inspiration, T("sh_both"))}</select></label>
          <label class="field">${esc(T("translation"))}<select data-set="translation">${opt("en.sahih", s.translation, "English")}${opt("fr.hamidullah", s.translation, "Français")}${opt("ar.muyassar", s.translation, "التفسير الميسر")}${opt("none", s.translation, "العربية فقط")}</select></label>
          <label class="field">${esc(T("reciter"))}<select data-set="reciter">${RECITERS.map(([id, n]) => opt(id, s.reciter, reciterName(id, n))).join("")}</select></label>
        </div>
        <div class="form-row">
          <label class="field">${esc(T("theme_label"))}<select data-set="theme">${opt("auto", s.theme, T("theme_auto"))}${opt("light", s.theme, T("theme_light"))}${opt("dark", s.theme, T("theme_dark"))}</select></label>
          <label class="field">${esc(T("clock"))}<select data-set="clock24">${opt("true", s.clock24, T("h24"))}${opt("false", s.clock24, T("h12"))}</select></label>
        </div>
        <div class="field bg-field" id="bgSection">${esc(T("page_bg"))}<div class="bg-wrap">${bgPicker()}</div></div>
        <div class="form-row">
          <label class="field">${esc(T("digits"))}<select data-set="digits">${opt("latn", s.digits, "123 · 12:30")}${opt("arab", s.digits, "١٢٣ · ١٢:٣٠")}</select></label>
          <label class="field">${esc(T("date_show"))}<select data-set="dateShow">${["both", "hijri_first", "greg", "hijri"].map(v => opt(v, s.dateShow, T("ds_" + v))).join("")}</select></label>
          <label class="field">${esc(T("date_lang"))}<select data-set="dateLang">${opt("auto", s.dateLang, T("dl_auto"))}${opt("en", s.dateLang, "English")}${opt("fr", s.dateLang, "Français")}${opt("ar", s.dateLang, "العربية")}</select></label>
        </div>
      </div>
      <div class="section"><h3>${esc(T("your_data"))}</h3>
        <p class="muted" style="margin:0;font-size:13px">${esc(T("data_note"))}</p>
        <div class="row"><button class="btn small" data-act="export">${esc(T("export"))}</button><label class="btn small" style="cursor:pointer">${esc(T("import"))}<input type="file" id="importFile" accept="application/json" hidden></label></div>
        <span class="mono-label muted">${esc(T("keys_help"))}</span>
      </div>
    </div></div></aside>`;
  settingsNav(focus); paintBgPicker();
  if (focus) setTimeout(() => { const el = $(focus); el?.scrollIntoView({ block: "start" }); $(".sp-name", el)?.focus(); }, 30);
}
// Settings is a centred window: a sidebar of tabs, one tab shown at a time. The sections keep their markup;
// each is tagged with the tab it belongs to (a few rows move to the tab where people look for them).
let setTab = "general";
const SET_TABS = [["general", "🌐", "st_general"], ["ai", "✨", "st_ai"], ["spaces", "🗂️", "spaces"], ["home", "🏠", "st_home"], ["prayer", "🕌", "st_prayer"], ["quran", "📖", "st_quran"], ["focus", "⏱️", "st_focus"], ["body", "💧", "st_body"], ["athkar", "📿", "athkar"], ["data", "💾", "your_data"]];
function settingsNav(focus) {
  const aside = $("#overlay .drawer"), body = $("#overlay .drawer-body"); if (!body) return;
  aside.classList.add("settings");
  const secs = $$(".drawer-body > .section");
  const tabOf = ["general", "spaces", "home", "prayer", "prayer", "athkar", "quran", "focus", "general", "data"];
  secs.forEach((s, i) => { s.dataset.tab = tabOf[i] || "general"; if (!s.id) s.id = "setSec" + i; });
  const mk = (tab, title) => { const ns = document.createElement("div"); ns.className = "section"; ns.dataset.tab = tab; ns.innerHTML = `<h3>${esc(title)}</h3>`; return ns; };
  const look = secs[8], vrow = look?.querySelector(":scope > .form-row");
  if (vrow && secs[6]) { const ns = mk("quran", T("st_verse")); ns.append(vrow); secs[6].before(ns); look.querySelector("h3").textContent = T("st_look"); }
  const brow = $('[data-set="waterGoal"]', body)?.closest(".form-row");
  if (brow) { const ns = mk("body", T("st_body")), tg = $('[data-widget="body"]', body)?.closest("label"); if (tg) ns.append(tg); ns.append(brow); const p = document.createElement("p"); p.className = "muted set-note"; p.textContent = T("st_body_note"); ns.append(p); secs[9].before(ns); }
  { const ns = mk("ai", T("st_ai")); ns.classList.add("ai-setup");
    ns.insertAdjacentHTML("beforeend", `<p class="muted ai-intro">${esc(T("ai_intro"))}</p>
      <ol class="ai-steps">
        <li><b>${esc(T("ai_s1"))}</b><p class="muted">${esc(T("ai_s1_p"))}</p>
          <div class="row"><button type="button" class="btn small primary" data-act="ai-copy">${esc(T("ai_copy"))}</button>
            <a class="btn small" href="https://claude.ai/new" target="_blank" rel="noopener">Claude ↗</a><a class="btn small" href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT ↗</a><a class="btn small" href="https://gemini.google.com/app" target="_blank" rel="noopener">Gemini ↗</a></div></li>
        <li><b>${esc(T("ai_s2"))}</b><p class="muted">${esc(T("ai_s2_p"))}</p></li>
        <li><b>${esc(T("ai_s3"))}</b>
          <textarea id="aiReply" rows="6" dir="ltr" spellcheck="false" placeholder="${esc(T("ai_paste_ph"))}"></textarea>
          <div id="aiPrev" class="ai-prev" aria-live="polite"></div>
          <div class="row"><button type="button" class="btn small primary" id="aiApply" data-act="ai-apply" disabled>${esc(T("ai_apply"))}</button></div></li>
      </ol>
      <p class="muted set-note">🔒 ${esc(T("ai_note"))}</p>`);
    secs[1].before(ns); ns.querySelector("#aiReply").addEventListener("input", aiPreview); }
  const nav = document.createElement("nav"); nav.className = "set-side"; nav.setAttribute("role", "tablist"); nav.setAttribute("aria-label", T("settings"));
  nav.innerHTML = SET_TABS.map(([k, ic, key]) => `<button type="button" role="tab" data-act="set-tab" data-tab="${k}"><span aria-hidden="true">${ic}</span><b>${esc(T(key))}</b></button>`).join("");
  body.before(nav);
  if (focus) { const el = $(focus); const t = el?.closest(".section")?.dataset.tab; if (t) setTab = t; }
  showSetTab();
}
function showSetTab() {
  const body = $("#overlay .drawer-body"); if (!body) return;
  if (!SET_TABS.some(([k]) => k === setTab)) setTab = "general";
  $$(".drawer-body > .section").forEach(s => (s.hidden = s.dataset.tab !== setTab));
  $$(".set-side button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === setTab)));
  body.scrollTop = 0;
}
// Tools: a scratchpad and a colour picker (kit.js, shared with the toolbar popup).
function openTools(tab) {
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="scrim" data-act="close"></div><aside class="drawer tools-drawer" role="dialog" aria-modal="true" aria-label="${esc(T("tools"))}"><div class="drawer-inner">
    <div class="drawer-head"><h2>${esc(T("tools"))}</h2><button type="button" class="btn small" data-act="close">${esc(T("close"))}</button></div>
    <div class="drawer-body" id="kitHost"></div></div></aside>`;
  MZKit.mount($("#kitHost"), { T, tab, get: k => store.get(k), set: o => store.set(o),
    toJournal: async text => { notes.push({ id: newId(), at: Date.now(), text: text.slice(0, 4000), url: "", title: "", space: SPACE().id, shot: false, kind: "note", tags: noteTags(text) }); await saveNotes(); renderSubbar(); } });
}
function closeOverlay() {
  const o = $("#overlay"); if (!o.children.length) return;
  athView = null;
  if (calm()) { o.innerHTML = ""; return; }
  const kids = [...o.children]; o.classList.add("closing");
  setTimeout(() => { kids.forEach(k => k.remove()); if (!o.children.length) { o.classList.remove("closing"); o.innerHTML = ""; } }, 180);
}
function settingChanged(key, raw) {
  const s = S();
  if (["lat", "lng", "focus", "short", "long", "alertMin", "asr", "waterGoal", "waterEvery", "stretchEvery"].includes(key)) { const v = Number(raw); if (!Number.isFinite(v)) return; s[key] = v; }
  else if (key === "clock24") s.clock24 = raw === "true";
  else if (typeof MZ_DEFAULTS.settings[key] === "boolean") s[key] = !!raw;
  else s[key] = String(raw).slice(0, 60);
  if (key === "city") { const c = P.CITIES.find(c => c[0] === raw); if (c) { s.lat = c[1]; s.lng = c[2]; s.method = c[3]; if ($("#sLat")) { $("#sLat").value = c[1]; $("#sLng").value = c[2]; $("#sMethod").value = c[3]; } } }
  if (key === "theme" || key === "pageBg") applyTheme();
  if (key === "timerDock") { timerDrawer(false); applyLayout(); }
  if (key === "siteIcons") { renderAll(); if (S().view !== "today") renderView(); }
  save(); send({ type: "settings-changed" });
  renderTop(); renderHero(); renderPomo();
  if (["inspiration", "translation"].includes(key)) { player.data = null; loadVerse(player.n); }
  if (key === "reciter") { stopAudio(); if (player.data) renderPlayer(); }
}
function widgetChanged(key, on) {
  W()[key] = on; save(); applyLayout();
  ({ links: renderLinks, mixes: renderMixes, athkar: renderAthkar, verse: () => loadVerse(), timer: renderPomo, today: renderToday, youtube: renderYt, wird: renderWird })[key]?.();
}
const TR_FOR = { en: "en.sahih", fr: "fr.hamidullah", ar: "ar.muyassar" };
// The verse translation follows the page language, unless the user turned it off.
function trFollow(l) { if (S().translation !== "none" && Object.values(TR_FOR).includes(S().translation) && S().translation !== TR_FOR[l]) { S().translation = TR_FOR[l]; player.cache.clear(); player.data = null; return true; } return false; }
function setLang(l) { const reload = trFollow(l); S().lang = l; save(); applyLang(); renderAll(); if (player.data && !reload) renderPlayer(); else loadVerse(); openSettings(); }
function locate(onDone) {
  if (!navigator.geolocation) { toast(T("location_na")); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const lat = +pos.coords.latitude.toFixed(4), lng = +pos.coords.longitude.toFixed(4);
    let best = null, bd = Infinity;
    for (const c of P.CITIES) { const d = Math.hypot(c[1] - lat, (c[2] - lng) * Math.cos(lat * Math.PI / 180)); if (d < bd) { bd = d; best = c; } }
    const s = S(); s.lat = lat; s.lng = lng; s.city = "My location"; if (best && bd < 12) s.method = best[3];
    save(); send({ type: "settings-changed" }); renderHero(); toast(T("location_set")); onDone?.();
  }, () => toast(T("location_failed")), { timeout: 10000 });
}

// ---------- import / export ----------
const cleanColor = c => (COLORS.includes(c) ? c : "coral");
// Adds a setup (from a file or an AI's reply) into `m`. Only adds: nothing that exists is changed or removed,
// except the few settings the setup names. Returns what was added, per space.
function mergeSetupInto(m, d) {
  const out = { spaces: [], settings: [] };
  for (const raw of Array.isArray(d.spaces) ? d.spaces : []) {
    const id = String(raw?.id || "").toLowerCase().replace(/[^\w-]/g, "").slice(0, 24); if (!id) continue;
    let isNew = false;
    if (!m.sp[id]) { m.spaces.push({ id, name: String(raw.name || id).slice(0, 24), emoji: String(raw.emoji || "•").slice(0, 2), color: cleanColor(raw.color) }); m.sp[id] = MZ_EMPTY_SPACE(); isNew = true; }
    const sp = m.spaces.find(s => s.id === id), c = { id, name: sp.name, emoji: sp.emoji, isNew, l: 0, p: 0, m: 0, t: 0, i: 0 };
    const src = d.sp?.[id] || {}, dst = m.sp[id];
    for (const k of ["links", "tasks", "projects", "ideas", "mixes"]) if (!Array.isArray(dst[k])) dst[k] = [];
    const arr = v => (Array.isArray(v) ? v : []);
    for (const x of arr(src.links)) { const url = fixUrl(x?.url); if (url && !dst.links.some(y => y.url === url)) { dst.links.push({ id: newId(), title: String(x.title || "").slice(0, 30), url }); c.l++; } }
    for (const x of arr(src.projects)) {
      const name = String(x?.name || "").slice(0, 40); if (!name || dst.projects.some(y => y.name === name)) continue;
      const links = arr(x.links).map(k => ({ id: newId(), label: String(k?.label || "").slice(0, 30), url: fixUrl(k?.url) })).filter(k => k.url);
      dst.projects.push({ id: newId(), name, desc: String(x.desc || "").slice(0, 140), color: cleanColor(x.color), status: ["active", "paused", "done"].includes(x.status) ? x.status : "active", pinned: !!x.pinned, links, notes: String(x.notes || "").slice(0, 5000), lastOpen: 0, created: Date.now() }); c.p++;
    }
    for (const x of arr(src.mixes)) {
      const name = String(x?.name || "").slice(0, 32); if (!name || dst.mixes.some(y => y.name === name)) continue;
      const links = arr(x.links).map(k => ({ id: newId(), label: String(k?.label || "").slice(0, 30), url: fixUrl(k?.url) })).filter(k => k.url).slice(0, 12);
      if (!links.length) continue;
      dst.mixes.push({ id: newId(), name, emoji: String(x.emoji || "⚡").slice(0, 2), color: cleanColor(x.color), links, at: /^\d\d:\d\d$/.test(x.at || "") ? x.at : "", days: arr(x.days).filter(n => Number.isInteger(n) && n >= 0 && n < 7), lastPlay: 0 }); c.m++;
    }
    for (const x of arr(src.tasks)) {
      const text = String(typeof x === "string" ? x : x?.text || "").trim().slice(0, 200); if (!text || dst.tasks.some(y => y.text === text)) continue;
      dst.tasks.push({ id: newId(), text, done: false, created: Date.now() + c.t }); c.t++;
    }
    for (const x of arr(src.ideas)) {
      const title = String(x?.title || "").slice(0, 140); if (!title || dst.ideas.some(y => y.title === title)) continue;
      const projectId = x.project ? dst.projects.find(y => y.name === x.project)?.id || "" : "";
      dst.ideas.push({ id: newId(), title, tag: TAGS[x.tag] ? x.tag : "Idea", col: COLS.includes(x.col) ? x.col : "ideas", link: fixUrl(x.link), notes: String(x.notes || "").slice(0, 5000), project: projectId, created: Date.now() + c.i }); c.i++;
    }
    if (isNew || c.l + c.p + c.m + c.t + c.i) out.spaces.push(c);
  }
  // settings: only these, each checked
  const ns = d.settings && typeof d.settings === "object" ? d.settings : {}, s = m.settings, set = (k, v) => { if (s[k] !== v) { s[k] = v; out.settings.push(k); } };
  const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null; };
  if (typeof ns.name === "string" && ns.name.trim()) set("name", ns.name.trim().slice(0, 30));
  if (["en", "fr", "ar"].includes(ns.lang)) set("lang", ns.lang);
  if (["auto", "light", "dark"].includes(ns.theme)) set("theme", ns.theme);
  if (typeof ns.city === "string" && ns.city.trim()) {
    const hit = P.CITIES.find(c => c[0].toLowerCase() === ns.city.trim().toLowerCase());
    const lat = Number(ns.lat), lng = Number(ns.lng);
    if (hit) { set("city", hit[0]); set("lat", hit[1]); set("lng", hit[2]); set("method", hit[3]); }
    else if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) { set("city", ns.city.trim().slice(0, 40)); set("lat", +lat.toFixed(4)); set("lng", +lng.toFixed(4)); }
  }
  if (P.METHODS[ns.method]) set("method", ns.method);
  for (const [k, lo, hi] of [["focus", 5, 120], ["short", 1, 30], ["long", 5, 60], ["waterGoal", 1, 20], ["waterEvery", 15, 240], ["stretchEvery", 15, 240]]) { const v = num(ns[k], lo, hi); if (v != null) set(k, v); }
  if (typeof ns.clock24 === "boolean") set("clock24", ns.clock24);
  const wg = num(ns.wirdGoal, 1, 60); if (wg != null && s.wird?.goal !== wg) { s.wird = { ...s.wird, goal: wg }; out.settings.push("wirdGoal"); }
  return out;
}
const setupTotals = r => r.spaces.reduce((a, c) => ({ s: a.s + (c.isNew ? 1 : 0), l: a.l + c.l, p: a.p + c.p, m: a.m + c.m, t: a.t + c.t, i: a.i + c.i }), { s: 0, l: 0, p: 0, m: 0, t: 0, i: 0 });
function mergeSetup(d) {
  const langWas = S().lang;
  if (["en", "fr", "ar"].includes(d.settings?.lang) && d.settings.lang !== langWas) trFollow(d.settings.lang);
  const r = mergeSetupInto(mz, d), n = setupTotals(r);
  save(); applyTheme(); applyLang(); renderAll(); if (S().view !== "today") renderView();
  if (r.settings.length) send({ type: "settings-changed" });
  if (S().lang !== langWas) loadVerse();
  toast(T("ai_done", { s: n.s, l: n.l, p: n.p, m: n.m, t: n.t, i: n.i }));
  return r;
}

// ---------- set up with AI ----------
// People copy a prompt into any AI chat (Claude, ChatGPT, Gemini…), answer a few questions,
// and paste the JSON reply back. Waqt sends nothing anywhere itself.
function aiPrompt() {
  const lang = { en: "English", fr: "French", ar: "Arabic" }[S().lang] || "English";
  const spaces = mz.spaces.map(s => `${s.id} (${s.emoji} ${s.name})`).join(", ");
  return `You are helping me set up Waqt, a Chrome new-tab page for Muslims who work at a computer: prayer times, Quran, a focus timer, shortcuts, projects, tasks, ideas and "launchers" (one click opens a group of sites).

First interview me with short questions (at most 6 in total, skip what I already told you). Talk to me in ${lang}.
1. What I do (job or studies) and the websites and tools I use every day.
2. The projects I'm working on now: name, one line about it, and its important links (repo, docs, design, board…).
3. My routines (start of workday, deep work, meetings, learning, Quran…): which sites each one should open, and an optional time and days.
4. A few tasks for today and ideas I keep in mind.
5. My city (for prayer times) and the language I want the page in: English, French or Arabic.

When you have enough, reply with ONE \`\`\`json code block and nothing after it, in exactly this format:
\`\`\`json
{
  "app": "waqt", "kind": "setup",
  "settings": { "name": "Sara", "lang": "en", "city": "London", "lat": 51.5074, "lng": -0.1278, "method": "mwl", "focus": 25, "waterGoal": 8 },
  "spaces": [{ "id": "work", "name": "Work", "emoji": "💼", "color": "blue" }],
  "sp": {
    "work": {
      "links": [{ "title": "Gmail", "url": "https://mail.google.com" }],
      "projects": [{ "name": "Website redesign", "desc": "New marketing site", "color": "coral", "status": "active", "pinned": true,
                     "links": [{ "label": "Repo", "url": "https://github.com/acme/site" }] }],
      "mixes": [{ "name": "Start my workday", "emoji": "☀️", "color": "yellow", "at": "09:00", "days": [1, 2, 3, 4, 5],
                  "links": [{ "label": "Gmail", "url": "https://mail.google.com" }, { "label": "Calendar", "url": "https://calendar.google.com" }] }],
      "tasks": [{ "text": "Reply to the client email" }],
      "ideas": [{ "title": "Dark mode for the app", "tag": "App", "col": "ideas", "project": "Website redesign" }]
    }
  }
}
\`\`\`

Rules:
- Only real https:// URLs: official sites, or links I gave you. Never invent a link; leave it out if unsure.
- My spaces today: ${spaces}. Reuse them when they fit. Add a new space (id: lowercase letters, digits, "-") only for a clearly separate area, such as a client or studies. At most 4 spaces. Every space you fill must be listed in "spaces".
- "color" is one of: coral, blue, yellow, mint, lilac, pink, peach, ink. "emoji" is a single emoji.
- Per space at most 12 links, 8 projects, 5 mixes (2 to 8 links each), 10 tasks, 10 ideas.
- mixes: "at" is "HH:MM" or "" (no reminder); "days" uses 0 = Sunday … 6 = Saturday.
- projects "status": active, paused or done. ideas "col": ideas, next, building or shipped; "tag": Artifact, App, Work, Learn or Life; "project" is the exact name of one of the projects.
- settings: include only what I told you. "lang": en, fr or ar. "city" in English, with "lat" and "lng" (4 decimals). "method" (prayer calculation) is one of: ${Object.keys(P.METHODS).join(", ")}. Optional numbers: "focus" (minutes, 5–120), "waterGoal" (cups, 1–20), "wirdGoal" (Quran pages a day, 1–60).
- Never include passwords, API keys, tokens or other private data.`;
}
function aiParse(txt) {
  txt = String(txt || "");
  const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let src = fence ? fence[1] : txt;
  const a = src.indexOf("{"), b = src.lastIndexOf("}"); if (a < 0 || b <= a) return null;
  try { const d = JSON.parse(src.slice(a, b + 1)); return d && typeof d === "object" && (Array.isArray(d.spaces) || d.settings) ? d : null; } catch { return null; }
}
let aiData = null;
function aiPreview() {
  const box = $("#aiPrev"), btn = $("#aiApply"), v = $("#aiReply")?.value.trim(); if (!box) return;
  aiData = v ? aiParse(v) : null;
  btn.disabled = true;
  if (!v) { box.innerHTML = ""; return; }
  if (!aiData) { box.innerHTML = `<p class="ai-bad">${esc(T("ai_bad"))}</p>`; return; }
  const r = mergeSetupInto(structuredClone(mz), aiData), n = setupTotals(r);
  if (!r.spaces.length && !r.settings.length) { box.innerHTML = `<p class="ai-bad">${esc(T("ai_empty"))}</p>`; return; }
  const bits = c => [["l", "ai_n_links"], ["p", "ai_n_projects"], ["m", "ai_n_mixes"], ["t", "ai_n_tasks"], ["i", "ai_n_ideas"]].filter(([k]) => c[k]).map(([k, key]) => `<span class="pill">${esc(T(key, { n: digits(c[k]) }))}</span>`).join("");
  box.innerHTML = `<h4>${esc(T("ai_will_add"))}</h4><ul>${r.spaces.map(c => `<li><b>${esc(c.emoji)} ${esc(c.name)}</b>${c.isNew ? ` <span class="sticker s-mint">${esc(T("ai_new_space"))}</span>` : ""}<div class="ai-bits">${bits(c)}</div></li>`).join("")}
    ${r.settings.length ? `<li><b>⚙️ ${esc(T("settings"))}</b><div class="ai-bits">${r.settings.map(k => `<span class="pill">${esc(k)}</span>`).join("")}</div></li>` : ""}</ul>`;
  btn.disabled = false;
}

// ---------- onboarding ----------
// First run: three short steps (hello, your place, what to show). Nothing is required; every step can be skipped with Next.
let obStep = 0;
const OB_PRESETS = {
  all: { links: true, mixes: true, verse: true, athkar: true, wird: true, timer: true, today: true },
  faith: { links: true, mixes: false, verse: true, athkar: true, wird: true, timer: false, today: false },
  focus: { links: true, mixes: true, verse: true, athkar: false, wird: false, timer: true, today: true },
};
let obPreset = "all";
function obKeep() {
  const n = $("#obName"); if (n) S().name = n.value.trim().slice(0, 30);
  const c = P.CITIES.find(x => x[0] === $("#obCity")?.value);
  if (c) { const s = S(); s.city = c[0]; s.lat = c[1]; s.lng = c[2]; s.method = c[3]; }
}
function showOnboarding(step = obStep) {
  obStep = Math.max(0, Math.min(2, step));
  const dots = [0, 1, 2].map(i => `<i class="${i === obStep ? "on" : i < obStep ? "done" : ""}"></i>`).join("");
  const body = [
    () => `<div class="seg" role="group">${[["en", "English"], ["fr", "Français"], ["ar", "العربية"]].map(([v, l]) => `<button type="button" data-act="ob-lang" data-lang="${v}" aria-pressed="${S().lang === v}">${l}</button>`).join("")}</div>
      <h2>${esc(T("ob_title"))}</h2>
      <p class="muted ob-text">${esc(T("ob_text1"))}</p>
      <label class="field">${esc(T("ob_name"))}<input type="text" id="obName" maxlength="30" value="${esc(S().name)}" placeholder="${esc(T("ob_name_ph"))}"></label>`,
    () => `<h2>${esc(T("ob_place"))}</h2>
      <p class="muted ob-text">${esc(T("ob_place_s"))}</p>
      <button type="button" class="btn ob-locate" data-act="ob-locate">${esc(T("ob_locate"))}</button>
      <div class="ob-or"><span>${esc(T("ob_or"))}</span></div>
      <label class="field">${esc(T("ob_city"))}<select id="obCity">${cityOptions(S().city)}</select></label>`,
    () => `<h2>${esc(T("ob_show"))}</h2>
      <p class="muted ob-text">${esc(T("ob_show_s"))}</p>
      <div class="ob-presets" role="radiogroup">${["all", "faith", "focus"].map(k => `<button type="button" role="radio" class="ob-preset" data-act="ob-preset" data-k="${k}" aria-checked="${obPreset === k}">
        <span class="ob-ico">${{ all: "✨", faith: "🕌", focus: "🎯" }[k]}</span><span><b>${esc(T("ob_p_" + k))}</b><small>${esc(T("ob_p_" + k + "_s"))}</small></span></button>`).join("")}</div>`,
  ][obStep]();
  $("#overlay").classList.remove("closing"), $("#overlay").innerHTML = `<div class="onboard"><form class="card ob-card" data-form="onboard">
    <div class="ob-top"><div class="ob-dots" aria-label="${esc(T("ob_step", { n: digits(obStep + 1), t: digits(3) }))}">${dots}</div>
      ${obStep < 2 ? `<button type="button" class="ob-skip" data-act="ob-skip">${esc(T("ob_skip"))}</button>` : ""}</div>
    ${body}
    <div class="ob-nav">${obStep ? `<button type="button" class="btn" data-act="ob-back">${esc(T("ob_back"))}</button>` : "<span></span>"}
      ${obStep < 2 ? `<button type="button" class="btn primary big" data-act="ob-next">${esc(T("ob_next"))}</button>` : `<button class="btn primary big">${esc(T("ob_start"))}</button>`}</div>
  </form></div>`;
  setTimeout(() => (obStep === 0 ? $("#obName") : $(".ob-card .btn.primary"))?.focus(), 50);
}

// ---------- render & tick ----------
function renderAll() { renderBody(true); applyLayout(); renderTop(); renderSubbar(); renderHero(); renderAthkar(); renderWird(); renderPomo(); renderYt(); renderView(); tick(); }
let lastMin = -1, lastDay = "";
// Backup for the athan: if this tab is open at prayer time and the background didn't start it, play it here.
let athanDone = "";
async function athanBackup(now) {
  if (!S().athan.on || document.hidden) return;
  const cur = currentPrayer(now, prayerDay(now)); if (!cur || isPrayed(cur.key) || !S().perPrayer[cur.key]?.athan) return;
  const id = mzDayKey(now) + cur.key; if (athanDone === id || now - cur.at > 90000 || now < cur.at) return;
  athanDone = id; await new Promise(r => setTimeout(r, 3500));
  if (MZSound?.athanPlaying()) return;
  const st = EXT ? await send({ type: "athan-status" }) : null;
  if (!st?.athan) MZSound?.athan(mzAthanUrl(S().athan.voice), S().sound.volume);
}
function tick() {
  const now = new Date();
  athanBackup(now);
  const clk = `<bdi>${fmt(now)}</bdi>${S().clock24 ? "" : `<small>${ampm(now)}</small>`}`;
  if ($("#clock").innerHTML !== clk) { $("#clock").innerHTML = clk; if (lastMin !== -1) flash("#clock", "tick"); }
  updatePomoLive();
  renderBody();
  if (pomo.status === "running" && S().sound.tick && !document.hidden) tickSound(pomoLeft());
  if (pomo.status === "running" && pomo.endsAt <= Date.now() && !EXT) localWorker({ type: "pomo-skip" });
  if (now.getMinutes() !== lastMin) {
    lastMin = now.getMinutes();
    renderTop(); renderHero();
    if (mzDayKey() !== lastDay) { if (lastDay) { player.data = null; player.n = 0; loadVerse(); renderWird(); } lastDay = mzDayKey(); }
  }
}

// ---------- events ----------
const A = {
  settings: () => openSettings(), close: closeOverlay,
  view: el => setView(el.dataset.id),
  space: el => setSpace(el.dataset.id),
  "space-new": () => { A["space-add"](); },
  "space-add": () => { const id = "s" + newId().slice(0, 6); const base = T("space_add"), names = new Set(mz.spaces.map(x => x.name)); let name = base, k = 2; while (names.has(name)) name = `${base} ${digits(k++)}`;
    mz.spaces.push({ id, name, emoji: "✨", color: COLORS[mz.spaces.length % COLORS.length] }); mz.sp[id] = MZ_EMPTY_SPACE(); S().space = id; save(); renderSubbar(); renderView(); openSettings("#spacesSection"); },
  "space-del": el => {
    const sp = mz.spaces.find(s => s.id === el.dataset.id); if (!sp || mz.spaces.length < 2) return;
    if (!confirm(T("delete_space_q", { name: sp.name }))) return;
    mz.spaces = mz.spaces.filter(s => s.id !== sp.id); delete mz.sp[sp.id];
    if (S().space === sp.id) S().space = mz.spaces[0].id;
    save(); renderSubbar(); renderView(); openSettings("#spacesSection");
  },
  lang: el => setLang(el.dataset.lang),
  "ob-lang": el => { trFollow(el.dataset.lang); S().lang = el.dataset.lang; obKeep(); applyLang(); renderAll(); showOnboarding(); },
  "ob-next": () => { obKeep(); showOnboarding(obStep + 1); },
  "ob-back": () => { obKeep(); showOnboarding(obStep - 1); },
  "ob-skip": () => { obKeep(); showOnboarding(2); },
  "ob-preset": el => { obPreset = el.dataset.k; $$(".ob-preset").forEach(b => b.setAttribute("aria-checked", b === el)); },
  "page-bg-set": el => {
    const v = el.dataset.v;
    if (v === "photo" && !fsPhoto) { loadPhoto(); setTimeout(() => { if (!fsPhoto) pickPhoto(true); else { S().pageBg = "photo"; save(); applyPageBg(); refreshBgPicker(); } }, 80); return; }
    S().pageBg = v; save(); applyPageBg(); refreshBgPicker();
  },
  "page-photo": () => pickPhoto(true),
  "set-tab": el => { setTab = el.dataset.tab; showSetTab(); },
  "ai-copy": async el => { try { await navigator.clipboard.writeText(aiPrompt()); el.textContent = "✓ " + T("ai_copied"); setTimeout(() => (el.textContent = T("ai_copy")), 1800); } catch { toast(T("ai_copy_fail")); } },
  "ai-apply": () => { if (!aiData) return; const d = aiData; aiData = null; closeOverlay(); mergeSetup(d); },
  "set-jump": el => { const t = document.getElementById(el.dataset.to); t?.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" }); },
  tab: el => { todayTab = el.dataset.tab; renderToday(); (todayTab === "notes" ? $("#notesArea") : $("#taskInput"))?.focus(); },
  pray: el => togglePrayed(el.dataset.key),
  "verse-play": playAyah,
  "ayah-prev": async () => { const was = player.audio && !player.audio.paused; stopAudio(); await loadVerse(player.n - 1); if (was) playAyah(); },
  "ayah-next": async () => { const was = player.audio && !player.audio.paused; stopAudio(); await loadVerse(player.n + 1); if (was) playAyah(); },
  "ayah-loop": el => { player.loop = el.checked; },
  "verse-pick": () => { versePick = !versePick; if (player.data) renderPlayer(); if (versePick) setTimeout(() => $("#vpS")?.focus(), 30); },
  "vp-step": el => { const i = $("#vpA"); if (!i) return; i.value = Math.max(1, Math.min(Number(i.max) || 1, (Number(i.value) || 1) + Number(el.dataset.d))); },
  "vp-quick": el => { versePick = false; stopAudio(); loadVerse(mzAyahN(Number(el.dataset.s), 1)); },
  "verse-today": async () => { versePick = false; stopAudio(); await loadVerse(dayAyah()); },
  "verse-fs": () => verseFsOpen(!verseFs),
  "vf-loop": el => { player.loop = !player.loop; el.setAttribute("aria-pressed", String(player.loop)); const c = $('#verse [data-act="ayah-loop"]'); if (c) c.checked = player.loop; },
  "verse-copy": async () => { const v = player.data; if (!v) return; try { await navigator.clipboard.writeText(`${v.ar}\n\n${v.tr}\n— ${v.surahEn} ${v.surahNum}:${v.ayah}`); toast(T("verse_copied")); } catch { toast(T("copy_failed")); } },
  "reminder-next": () => { reminderShift++; renderReminder(); },
  "wird-log": el => logPages(Number(el.dataset.n)),
  "wird-restart": () => { wird.start = mzDayKey(); saveWird(); renderWird(); toast(T("path_restarted")); },
  // Preview plays right here (your click allows sound); stop silences both the page and the background.
  "athan-preview": () => { if (EXT) send({ type: "athan-stop" }); MZSound?.athan(mzAthanUrl(S().athan.voice), S().sound.volume); },
  "timer-open": () => timerDrawer(),
  "tools-open": () => openTools(),
  "timer-close": () => timerDrawer(false),
  "layout-edit": () => { closeOverlay(); setEditing(true); },
  "lay-done": () => setEditing(false),
  "lay-reset": () => { S().layout = cleanLayout(null); save(); vt(applyLayout); },
  "lay-side": el => { S().layout.sideAt = el.dataset.v; save(); vt(applyLayout); },
  "lay-width": el => { S().layout.sideW = el.dataset.v; save(); vt(applyLayout); },
  "lay-up": el => layMove(el.dataset.card, (L, col, arr, i) => { if (i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; }),
  "lay-down": el => layMove(el.dataset.card, (L, col, arr, i) => { if (i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; }),
  "lay-col": el => layMove(el.dataset.card, (L, col, arr, i) => { arr.splice(i, 1); L[col === "main" ? "side" : "main"].push(el.dataset.card); }),
  "lay-hide": el => { const k = CARD_WIDGET[el.dataset.card]; if (k) widgetChanged(k, !W()[k]); },
  "ath-card": el => { athCardKind = el.dataset.kind; renderAthkar(); },
  "ath-open": el => openAthkar(el.dataset.kind, Number(el.dataset.i)),
  "ath-kind": el => openAthkar(el.dataset.kind),
  "ath-go": el => { athView.i = Number(el.dataset.i); renderAthModal(); const y = athList(athView.kind)[athView.i]; if (y.q && !athQ[y.q]) athLoadQ(y.q).then(renderAthModal); },
  "ath-prev": () => { if (athView.i > 0) { athView.i--; renderAthModal(); } },
  "ath-next": () => { if (athView.i < athList(athView.kind).length - 1) { athView.i++; renderAthModal(); const y = athList(athView.kind)[athView.i]; if (y.q && !athQ[y.q]) athLoadQ(y.q).then(renderAthModal); } },
  "ath-tap": () => athTap(),
  "tb-tap": el => { athFresh(); const id = el.dataset.id, x = tbList().find(y => y.id === id); ath.t[id] = (ath.t[id] || 0) + 1; athSave(); navigator.vibrate?.(8); renderAthkar(); flash(".tb-big", "tick"); if (x && ath.t[id] === x.n) toast(T("ath_all_done")); },
  "tb-pick": el => { tbSel = el.dataset.id; athAdding = false; renderAthkar(); },
  "tb-undo": el => { const id = el.dataset.id; ath.t[id] = Math.max(0, (ath.t[id] || 0) - 1); athSave(); renderAthkar(); },
  "tb-add": () => { athAdding = !athAdding; renderAthkar(); $("#tbText")?.focus(); },
  "tb-del": el => { S().tasbih = tbList().filter(x => x.id !== el.dataset.id); save(); renderAthkar(); },
  "ath-reset": () => { const k = athKey(athView.kind); athList(athView.kind).forEach((x, i) => delete ath.c[`${k}:${i}`]); delete ath.done[k]; athSave(); athView.i = 0; renderAthModal(); renderAthkar(); },
  "athan-test": async () => {
    if (!EXT) return toast(T("test_notif_ext"));
    const r = await send({ type: "test-prayer" });
    toast(r?.level && r.level !== "granted" ? T("notif_off") : T("test_notif_sent"));
  },
  "athan-stop": () => { MZSound?.stopAthan(); if (EXT) send({ type: "athan-stop" }); },
  "pomo-start": () => send({ type: "pomo-start", task: $("#pomoTask")?.value || "" }),
  "fs-pop": el => { fsPop = fsPop === el.dataset.p ? null : el.dataset.p; renderFs(); },
  "fs-face-set": el => { S().fsFace = el.dataset.f; save(); renderFs(); },
  "jr-view-set": el => { S().jrView = el.dataset.v; save(); renderFs(); renderPomo(); },
  "fs-amb": el => { const v = el.dataset.v; S().sound.ambient = v; save(); if (EXT) send({ type: "settings-changed" }); else globalThis.MZSound?.ambient(pomo.status === "running" && pomo.mode === "focus" ? v : "off", S().sound.volume); fsPop = null; renderPomo(); renderFs(); },
  "fs-face": () => { const i = FS_FACES.indexOf(fsFace()); S().fsFace = FS_FACES[(i + 1) % FS_FACES.length]; save(); renderFs(); },
  "fs-theme": el => { if (el.dataset.t === "photo" && !fsPhoto) { loadPhoto(); setTimeout(() => { if (!fsPhoto) pickPhoto(); else { S().fsTheme = "photo"; save(); renderFs(); renderPomo(); } }, 80); return; } S().fsTheme = el.dataset.t; save(); renderFs(); renderPomo(); },
  "fs-photo": () => pickPhoto(),
  "jr-view": () => { const list = ["auto", ...JR_VIEWS], i = list.indexOf(S().jrView || "auto"); S().jrView = list[(i + 1) % list.length]; save(); renderFs(); renderPomo(); },
  "pomo-theme": () => { const list = FS_THEMES.filter(t => t !== "photo" || fsPhoto), i = list.indexOf(fsTheme()); S().fsTheme = list[(i + 1) % list.length]; save(); renderPomo(); },
  "tick-toggle": () => { S().sound.tick = !S().sound.tick; save(); if (S().sound.tick) tickSound(1000); renderPomo(); renderFs(); },
  "music-toggle": () => { const d = $("#musicDock"); if (d && !d.classList.contains("min")) d.classList.add("min"); else musicDock(true); },
  "music-min": () => $("#musicDock")?.classList.toggle("min"),
  "music-close": () => musicDock(false),
  "music-edit": () => { musicEditing = true; renderMusic(); $("#musicUrl")?.focus(); },
  "fs-open": () => { timerDrawer(false); fsTimer(true); },
  "fs-close": () => fsTimer(false),
  "pomo-len": el => { if (pomo.status !== "idle") return; S().focus = Number(el.dataset.m); save(); renderPomo(); },
  "pomo-chime": () => { S().sound.chime = S().sound.chime === false; save(); renderPomo(); if (S().sound.chime) globalThis.MZSound?.chime("focus", S().sound.volume); },
  "pomo-pause": () => send({ type: "pomo-pause" }), "pomo-reset": () => send({ type: "pomo-reset" }), "pomo-skip": () => send({ type: "pomo-skip" }),
  "pomo-mode": el => send({ type: "pomo-mode", mode: el.dataset.mode }),
  "task-del": el => { SP().tasks = SP().tasks.filter(t => t.id !== el.dataset.id); save(); renderToday(); },
  "tasks-clear": () => { SP().tasks = SP().tasks.filter(t => !t.done); save(); renderToday(); },
  "link-add": () => { addingLink = !addingLink; renderLinks(); $("#linkTitle")?.focus(); },
  "link-del": el => { SP().links = SP().links.filter(l => l.id !== el.dataset.id); save(); renderLinks(); },
  "mix-play": el => playMix(el.dataset.id), "mix-edit": el => openMix(el.dataset.id), "mix-new": openMixPicker,
  "mix-tpl": el => { const t = MZ_MIX_TEMPLATES[Number(el.dataset.i)]; openMix("", t ? { ...t, links: t.links.map(l => ({ ...l })) } : null); },
  "mix-del": el => { const m = SP().mixes.find(x => x.id === el.dataset.id); if (!m || !confirm(T("delete_mix_q", { name: m.name }))) return; SP().mixes = SP().mixes.filter(x => x.id !== m.id); save(); closeOverlay(); renderMixes(); },
  "day-step": el => { selDay = addDays(selDay, Number(el.dataset.d)); const [y, m] = selDay.split("-").map(Number); calMonth = new Date(y, m - 1, 1); noteQ = ""; renderJournal(); },
  "cal-day": el => { selDay = el.dataset.day; noteQ = ""; renderJournal(); },
  "cal-prev": () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderJournal(); },
  "cal-next": () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderJournal(); },
  "cal-today": () => { selDay = mzDayKey(); calMonth = null; noteQ = ""; renderJournal(); },
  "shot-open": el => openShot(el.dataset.id),
  zoom: el => el.closest(".lb-frame").classList.toggle("zoomed"),
  "j-kind": el => { jKind = el.dataset.k; const t = $("#jnoteInput"), keep = t?.value || ""; renderJournal(); const n = $("#jnoteInput"); if (n) { n.value = keep; n.focus(); } },
  "j-ekind": el => { el.parentElement.querySelectorAll(".jk").forEach(b => b.setAttribute("aria-checked", String(b === el))); },
  "j-filter": el => { jFilter = el.dataset.k; renderJournal(); },
  "j-tag": el => { noteQ = "#" + el.dataset.t; jFilter = "all"; renderJournal(); },
  "bd-water": el => bodyLog("water", Number(el.dataset.n) || 1),
  "bd-stretch": () => bodyLog("stretch", 1),
  "bd-snooze": el => { body[el.dataset.k === "water" ? "snoozeW" : "snoozeS"] = Date.now() + 10 * 60000; saveBody(); renderBody(true); },
  "ideas-mode": el => { S().ideasMode = el.dataset.m; save(); renderIdeas(); },
  "wird-path": () => { wirdOpen = !wirdOpen; renderWird(); requestAnimationFrame(fitVerse); },
  "j-clear": () => { noteQ = ""; renderJournal(); },
  "note-edit": el => { noteEdit = el.dataset.id; renderJournal(); },
  "note-cancel": () => { noteEdit = null; renderJournal(); },
  "note-todo": el => { const n = notes.find(x => x.id === el.dataset.id); if (!n) return; n.done = !n.done; saveNotes(); renderJournal(); },
  "note-del": el => { if (!confirm(T("delete_note_q"))) return; const id = el.dataset.id; notes = notes.filter(n => n.id !== id); saveNotes(); store.remove(`shot:${id}`); renderSubbar(); renderJournal(); },
  "proj-addlink": el => { openProject(el.dataset.id); setTimeout(() => { $("#lrows")?.insertAdjacentHTML("beforeend", linkRow()); $$("#lrows .l-label").at(-1)?.focus(); }, 40); },
  "proj-new": () => openProject(""), "proj-edit": el => openProject(el.dataset.id),
  "proj-pin": el => { const p = SP().projects.find(x => x.id === el.dataset.id); if (p) { p.pinned = !p.pinned; save(); renderProjects(); } },
  "proj-del": el => { const p = SP().projects.find(x => x.id === el.dataset.id); if (!p || !confirm(T("delete_project_q", { name: p.name }))) return; SP().projects = SP().projects.filter(x => x.id !== p.id); save(); closeOverlay(); renderSubbar(); renderView(); },
  "proj-open-all": el => {
    const p = SP().projects.find(x => x.id === el.dataset.id); if (!p) return;
    touchProject(p.id);
    if (EXT) p.links.forEach((l, i) => chrome.tabs.create({ url: l.url, active: i === 0 })); else p.links.forEach(l => window.open(l.url, "_blank", "noopener"));
  },
  "lrow-add": () => { $("#lrows").insertAdjacentHTML("beforeend", linkRow()); $$("#lrows .l-label").at(-1).focus(); },
  "lrow-del": el => el.closest(".lrow").remove(),
  "idea-open": el => openIdea(el.dataset.id),
  "idea-del": el => { if (!confirm(T("delete_idea_q"))) return; SP().ideas = SP().ideas.filter(x => x.id !== el.dataset.id); save(); closeOverlay(); renderSubbar(); renderIdeas(); },
  "yt-track": el => send({ type: "yt-track", list: el.dataset.id }), "yt-dismiss": el => send({ type: "yt-dismiss", list: el.dataset.id }), "yt-remove": el => send({ type: "yt-remove", list: el.dataset.id }),
  locate: () => locate(() => { if ($(".drawer")) openSettings(); }),
  "ob-locate": () => locate(() => { const sel = $("#obCity"); if (sel) sel.innerHTML = cityOptions("My location"); $(".ob-locate")?.classList.add("ok"); }),
  export: () => {
    const blob = new Blob([JSON.stringify({ app: "waqt", version: 5, mz, yt, stats, prayed, wird, notes }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `waqt-backup-${mzDayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
document.addEventListener("click", e => {
  const projLink = e.target.closest("a[data-proj]"); if (projLink) touchProject(projLink.dataset.proj);
  if (e.target.closest("a[href]") && !e.target.closest("[data-act]")?.matches("a")) { if (!e.target.closest(".idea")) return; e.stopPropagation(); return; }
  const el = e.target.closest("[data-act]"); if (!el) return;
  const fn = A[el.dataset.act]; if (!fn) return;
  if (el.type !== "checkbox") e.preventDefault(); fn(el);
});
document.addEventListener("keydown", e => {
  if (ddOpen) return;
  if (verseFs) {
    const tag = document.activeElement?.tagName || "", rtl = document.documentElement.dir === "rtl";
    if (e.key === "Escape") { e.preventDefault(); verseFsOpen(false); return; }
    if (e.key === " " && !/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(tag)) { e.preventDefault(); playAyah(); return; }
    if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) { e.preventDefault(); A["ayah-next"](); return; }
    if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) { e.preventDefault(); A["ayah-prev"](); return; }
    return;
  }
  if (athView && $(".ath-modal")) {
    if (e.key === " " || e.key === "Enter") { if (!e.target.closest?.("button") || e.target.closest(".ath-tap")) { e.preventDefault(); athTap(); return; } }
    const rtl = document.documentElement.dir === "rtl";
    if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) { e.preventDefault(); return A["ath-next"](); }
    if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) { e.preventDefault(); return A["ath-prev"](); }
  }
  if (e.key === "Escape" && $("#fsTimer") && fsPop) { fsPop = null; renderFs(); return; }
  if (e.key === "Escape" && $("#fsTimer")) { fsTimer(false); return; }
  if ($("#fsTimer") && (e.key === " " || e.key === "Enter") && !/^(BUTTON|INPUT)$/.test(document.activeElement?.tagName || "")) { e.preventDefault(); A[pomo.status === "running" ? "pomo-pause" : "pomo-start"](); return; }
  if (e.key === "Escape" && $("#timerDrawer").classList.contains("open")) { timerDrawer(false); return; }
  if (e.key === "Escape") { if ($("#overlay").innerHTML && !$(".onboard")) closeOverlay(); else if (addingLink) { addingLink = false; renderLinks(); } return; }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
  if (e.key === "Enter" && document.activeElement?.classList.contains("idea")) { openIdea(document.activeElement.dataset.id); return; }
  if (typing || $("#overlay").innerHTML) return;
  if (e.defaultPrevented || document.activeElement?.closest?.(".sk")) return;
  if (e.altKey && /^Digit[1-9]$/.test(e.code)) { const sp = mz.spaces[Number(e.code.slice(5)) - 1]; if (sp) { e.preventDefault(); setSpace(sp.id); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); $("#q").focus(); }
  if (e.key.toLowerCase() === "f" && W().timer) { fsTimer(); return; }
  if (e.key.toLowerCase() === "k") { openTools(); return; }
  const v = { t: "today", p: "projects", i: "ideas", j: "journal" }[e.key.toLowerCase()]; if (v) setView(v);
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  const t = e.target; if (t.id !== "jnoteInput" && t.id !== "jeditText") return;
  e.preventDefault(); t.closest("form")?.requestSubmit();
});
document.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]"); if (!f) return; e.preventDefault();
  const k = f.dataset.form, sp = SP();
  if (k === "verse-go") { const s = Number($("#vpS").value) || 1, a = Number($("#vpA").value) || 1; versePick = false; stopAudio(); loadVerse(mzAyahN(s, a)); return; }
  if (k === "task") { const v = $("#taskInput").value.trim(); if (!v) return; fresh = newId(); sp.tasks.push({ id: fresh, text: v.slice(0, 200), done: false, created: Date.now() }); save(); renderToday(); $("#taskInput").focus(); }
  if (k === "link") { const url = fixUrl($("#linkUrl").value), title = $("#linkTitle").value.trim(); if (!url) { toast(T("bad_url")); return; } fresh = newId(); sp.links.push({ id: fresh, title: title.slice(0, 30), url }); addingLink = false; save(); renderLinks(); }
  if (k === "project") saveProject(f);
  if (k === "mix") saveMix(f);
  if (k === "jedit") {
    const n = notes.find(x => x.id === f.dataset.id); if (!n) return;
    const v = $("#jeditText").value.trim(); if (!v && !n.url && !n.shot) return;
    n.text = v.slice(0, 4000); n.tags = noteTags(v); n.project = $("#jeditProj")?.value || ""; n.kind = f.querySelector(".jk[aria-checked='true']")?.dataset.k || noteKind(n); n.edited = Date.now();
    noteEdit = null; saveNotes(); renderJournal(); return;
  }
  if (k === "jnote") {
    const v = $("#jnoteInput").value.trim(); if (!v) return;
    const [y, m, d] = selDay.split("-").map(Number), at = selDay === mzDayKey() ? Date.now() : new Date(y, m - 1, d, 12).getTime();
    jProj = $("#jProj")?.value || "";
    fresh = newId(); notes.push({ id: fresh, at, text: v.slice(0, 4000), url: "", title: "", space: SPACE().id, shot: false, kind: jKind, project: jProj, tags: noteTags(v) });
    saveNotes(); renderSubbar(); renderJournal(); $("#jnoteInput")?.focus();
  }
  if (k === "idea") { const v = $("#ideaInput").value.trim(); if (!v) return; fresh = newId(); sp.ideas.push({ id: fresh, title: v.slice(0, 140), tag: "Idea", col: "ideas", link: "", notes: "", project: "", created: Date.now(), order: -Date.now() }); save(); renderSubbar(); renderIdeas(); $("#ideaInput").focus(); }
  if (k === "idea-edit") {
    const i = sp.ideas.find(x => x.id === f.dataset.id); if (!i) return;
    Object.assign(i, { title: $("#iTitle").value.trim().slice(0, 140) || i.title, tag: $("#iTag").value, col: $("#iCol").value, project: $("#iProj").value, link: fixUrl($("#iLink").value), notes: $("#iNotes").value.slice(0, 5000) });
    save(); closeOverlay(); renderIdeas();
  }
  if (k === "yt") {
    let list = null; try { list = new URL($("#ytUrl").value.trim()).searchParams.get("list"); } catch {}
    if (!list || !/^[\w-]+$/.test(list)) { toast(T("yt_bad")); return; }
    send({ type: "yt-add", list }); $("#ytUrl").value = ""; toast(T("yt_added"));
  }
  if (k === "music") { S().music = { url: $("#musicUrl").value.trim() }; save(); musicEditing = false; renderMusic(); if (!spotifyEmbed(S().music.url) && S().music.url) toast(T("music_bad")); return; }
  if (k === "tasbih") {
    const ar = $("#tbText").value.trim().slice(0, 120), n = Math.max(1, Math.min(10000, Number($("#tbN").value) || 33));
    if (ar) { const id = "own" + Date.now().toString(36); tbSel = id; S().tasbih = [...tbList(), { id, ar, n, own: true }]; save(); athAdding = false; renderAthkar(); }
    return;
  }
  if (k === "onboard") {
    if (obStep < 2) { obKeep(); showOnboarding(obStep + 1); return; }
    const s = S(); Object.assign(s.widgets, OB_PRESETS[obPreset] || {});
    s.setup = true; save(); send({ type: "settings-changed" }); closeOverlay(); renderAll();
  }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "vpS") { const max = MZ_SURAHS[(Number(t.value) || 1) - 1][2], a = $("#vpA"); a.max = max; a.value = 1; $("#vpMax").textContent = "/ " + digits(max); }
  if (t.dataset.task) { const task = SP().tasks.find(x => x.id === t.dataset.task); if (task) { task.done = t.checked; save(); renderToday(); } }
  else if (t.dataset.widget) widgetChanged(t.dataset.widget, t.checked);
  else if (t.dataset.set) settingChanged(t.dataset.set, t.type === "checkbox" ? t.checked : t.value);
  else if (t.dataset.off) {
    (S().offsets ||= {})[t.dataset.off] = Math.max(-60, Math.min(60, Number(t.value) || 0)); save(); send({ type: "settings-changed" }); renderHero();
    const tm = t.closest(".pp-row")?.querySelector(".pp-time bdi"); if (tm) tm.textContent = fmt(prayerDay()[t.dataset.off]);
  }
  else if (t.dataset.wird) { const w = S().wird, k = t.dataset.wird; w[k] = t.type === "checkbox" ? t.checked : k === "remindAt" ? t.value : Number(t.value) || w[k]; save(); send({ type: "settings-changed" }); renderWird(); }
  else if (t.dataset.pp) { const [k, f] = t.dataset.pp.split("|"); S().perPrayer[k][f] = t.checked; save(); send({ type: "settings-changed" }); }
  else if (t.dataset.athkar) { const a = S().athkar, k = t.dataset.athkar; a[k] = t.type === "checkbox" ? t.checked : Number(t.value) || 0; save(); send({ type: "settings-changed" }); }
  else if (t.dataset.athan) { const a = S().athan; a[t.dataset.athan] = t.type === "checkbox" ? t.checked : t.value; save(); }
  else if (t.dataset.snd) { const sn = S().sound; sn[t.dataset.snd] = t.type === "checkbox" ? t.checked : Number(t.value); save(); send({ type: "settings-changed" }); if (player.audio) player.audio.volume = Number(sn.volume); }
  else if (t.id === "wPage") { wird.page = Math.min(604, Math.max(1, Number(t.value) || 1)); saveWird(); renderWird(); }
  else if (t.dataset.ambPick) { $("#ambient") && ($("#ambient").value = t.value); S().sound.ambient = t.value; save(); if (EXT) send({ type: "settings-changed" }); else MZSound?.ambient(pomo.status === "running" && pomo.mode === "focus" ? t.value : "off", S().sound.volume); renderPomo(); renderFs(); }
  else if (t.id === "ambient") { S().sound.ambient = t.value; save(); if (EXT) send({ type: "settings-changed" }); else MZSound?.ambient(pomo.status === "running" && pomo.mode === "focus" ? t.value : "off", S().sound.volume); }
  else if (t.closest(".space-row")) {
    const row = t.closest(".space-row"), sp = mz.spaces.find(s => s.id === row.dataset.space); if (!sp) return;
    sp.emoji = $(".sp-emoji", row).value.slice(0, 2) || "•"; sp.name = $(".sp-name", row).value.trim().slice(0, 24) || sp.name; sp.color = $(".sp-color", row).value;
    save(); renderSubbar(); if (S().view !== "today") renderView();
  }
  else if (t.id === "pomoTask") send({ type: "pomo-task", task: t.value });
  else if (t.id === "importFile" && t.files?.[0]) {
    t.files[0].text().then(txt => {
      const d = JSON.parse(txt); if (!["waqt", "mizan-tab"].includes(d.app)) throw new Error();
      if (d.kind === "setup") { closeOverlay(); mergeSetup(d); return; }
      if (!d.mz) throw new Error();
      mz = normalize(d.mz); save();
      for (const k of ["yt", "stats", "prayed", "wird", "notes"]) if (d[k]) store.set({ [k]: d[k] });
      if (Array.isArray(d.notes)) notes = d.notes.map(n => ({ ...n, shot: false }));
      if (d.yt) yt = d.yt; if (d.stats) stats = d.stats; if (d.prayed) prayed = d.prayed; if (d.wird) wird = { ...MZ_WIRD, ...d.wird };
      applyTheme(); applyLang(); closeOverlay(); renderAll(); loadVerse(); send({ type: "settings-changed" }); toast(T("restored"));
    }).catch(() => toast(T("bad_backup")));
  }
});
let notesT;
document.addEventListener("input", e => {
  if (e.target.id === "jq") { noteQ = e.target.value; const pos = e.target.selectionStart; renderJournal(); const q = $("#jq"); q.focus(); q.setSelectionRange(pos, pos); return; }
  if (e.target.id !== "notesArea") return;
  SP().notes = e.target.value.slice(0, 20000);
  clearTimeout(notesT); notesT = setTimeout(save, 400);
});
$("#search").addEventListener("submit", e => {
  e.preventDefault(); const q = $("#q").value.trim(); if (!q) return;
  if (EXT && chrome.search?.query) chrome.search.query({ text: q, disposition: "CURRENT_TAB" });
  else location.href = "https://www.google.com/search?q=" + encodeURIComponent(q);
});
$("#settingsBtn").addEventListener("click", () => openSettings());
$("#zenBtn").addEventListener("click", () => { S().zen = !S().zen; save(); applyLayout(); renderSubbar(); renderView(); toast(T(S().zen ? "zen_on" : "zen_off")); });
$("#themeBtn").addEventListener("click", () => {
  const order = ["auto", "light", "dark"], next = order[(order.indexOf(S().theme) + 1) % 3];
  vt(() => { S().theme = next; applyTheme(); }); save(); toast(next === "auto" ? T("theme_auto_t") : T("theme_t", { t: T("theme_" + next) }));
});

// ---------- athkar: morning, evening, after prayer ----------
let ath = { day: "", c: {}, done: {}, hist: {}, t: {} }, athQ = {}, athView = null, athCardKind = "", athT, athAdding = false;
const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ATH_KINDS = [["morning", "☀️"], ["evening", "🌙"], ["prayer", "🕌"], ["tasbih", "📿"]];
const athList = k => MZ_ATHKAR[k] || [];
// The name of a Quran passage in the page language.
const athName = x => (S().lang === "ar" ? x.name : x[S().lang === "fr" ? "fr" : "en"]) || x.en || "";
// The prayer whose time we are in (before Fajr: still Isha). After-prayer athkar count once per prayer.
function athPrayer(now = new Date()) { const t = prayerDay(now); let cur = "isha"; for (const [k] of P.PRAYERS) if (t[k] <= now) cur = k; return cur; }
const athKey = k => (k === "prayer" ? `prayer@${athPrayer()}` : k);
const athCount = (k, i) => ath.c[`${athKey(k)}:${i}`] || 0;
const athDoneN = k => athList(k).filter((x, i) => athCount(k, i) >= x.n).length;
function athFresh() { const d = mzDayKey(); if (ath.day !== d) ath = { day: d, c: {}, done: {}, hist: ath.hist || {}, t: {} }; ath.hist ||= {}; ath.t ||= {}; }
// Morning and evening both read, day after day.
function athStreak() {
  let n = 0; const d = new Date(); const full = k => ath.hist[k]?.m && ath.hist[k]?.e;
  if (!full(mzDayKey(d))) d.setDate(d.getDate() - 1);
  while (full(mzDayKey(d)) && n < 999) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function athMark(kind) {
  if (kind !== "morning" && kind !== "evening") return;
  const k = mzDayKey(); ath.hist[k] = { ...(ath.hist[k] || {}), [kind[0]]: 1 };
  const keys = Object.keys(ath.hist).sort(); while (keys.length > 90) delete ath.hist[keys.shift()];
}
function athSave() {
  const k = mzDayKey(), tot = Object.values(ath.t || {}).reduce((a, n) => a + n, 0);
  ath.hist ||= {}; if (tot || ath.hist[k]?.t) ath.hist[k] = { ...(ath.hist[k] || {}), t: tot };
  clearTimeout(athT); athT = setTimeout(() => store.set({ athkar: ath }), 250);
  if (typeof renderWird === "function") renderWird();
}
function athSuggest() {
  const now = new Date(), t = prayerDay(now), full = k => athDoneN(k) === athList(k).length;
  const since = now - t[athPrayer(now)], morning = now >= t.fajr && now < t.dhuhr, evening = now >= t.asr && now < t.isha;
  if (since >= 0 && since < 40 * 60000 && !full("prayer")) return "prayer"; // just after a prayer
  if (morning && !full("morning")) return "morning";
  if (evening && !full("evening")) return "evening";
  if (!full("prayer")) return "prayer";
  return morning ? "morning" : evening ? "evening" : "prayer";
}
// One line that says why this list, and what comes next.
function athContext(k) {
  const now = new Date(), t = prayerDay(now), done = athDoneN(k) === athList(k).length, at = d => fmt(d);
  if (k === "prayer") { const p = athPrayer(now), ago = now - t[p]; return T("ath_ctx_after", { p: pName(p), t: ago > 0 ? countText(ago) : "" }); }
  const [from, to] = k === "morning" ? ["fajr", "dhuhr"] : ["asr", "isha"];
  if (now < t[from]) return T("ath_ctx_from", { p: pName(from), time: at(t[from]) });
  if (now < t[to] && !done) return T("ath_ctx_until", { p: pName(to), t: countText(t[to] - now) });
  if (done && k === "morning") return T("ath_ctx_next", { k: T("ath_morning_s"), n: T("ath_evening_s"), time: at(t.asr) });
  return done ? T("ath_done_today") : T("ath_ctx_late");
}
async function athLoadQ(q) {
  if (athQ[q]) return athQ[q];
  try {
    const ayah = q.includes(":"), r = await fetch(`https://api.alquran.cloud/v1/${ayah ? "ayah" : "surah"}/${q}/quran-uthmani`); if (!r.ok) return null;
    const d = (await r.json()).data;
    const parts = ayah ? [{ n: d.numberInSurah, t: d.text }] : d.ayahs.map(a => ({ n: a.numberInSurah, t: a.text }));
    if (!ayah && parts[0] && parts[0].t.startsWith("بِسْمِ")) parts[0].t = parts[0].t.split(" ").slice(4).join(" "); // the basmala is shown apart
    athQ[q] = parts; store.set({ athkarQ: athQ }); return parts;
  } catch { return null; }
}
function athText(x) {
  if (!x.q) return esc(x.ar);
  const parts = athQ[x.q]; if (!parts) return `<span class="muted">${esc(T("loading"))}</span>`;
  return (x.q.includes(":") ? "" : `<span class="ath-basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span>`) + parts.map(p => `${esc(p.t)} <span class="ayah-no">${digitsAr(p.n)}</span>`).join(" ");
}
const digitsAr = n => String(n).replace(/\d/g, d => AR_DIGITS[d]);
// Tasbih: free counters for salawat, istighfar and your own duas.
const TB_DEFAULT = [
  { id: "salawat", ar: "اللهم صلِّ وسلِّم على نبينا محمد", n: 100 },
  { id: "istighfar", ar: "أستغفر الله وأتوب إليه", n: 100 },
  { id: "subhan", ar: "سبحان الله وبحمده", n: 100 },
  { id: "tahlil", ar: "لا إله إلا الله", n: 100 },
  { id: "hawqala", ar: "لا حول ولا قوة إلا بالله", n: 33 },
];
const tbList = () => (Array.isArray(S().tasbih) ? S().tasbih : TB_DEFAULT);
let tbSel = "";
// A sebha: pick a dhikr from the chips, tap the big circle to count.
function renderTasbih() {
  const list = tbList(), total = list.reduce((a, x) => a + (ath.t[x.id] || 0), 0);
  const cur = list.find(x => x.id === tbSel) || list.find(x => (ath.t[x.id] || 0) < x.n) || list[0];
  if (!cur) return "";
  tbSel = cur.id;
  const c = ath.t[cur.id] || 0, C = 2 * Math.PI * 46, frac = Math.min(1, c / cur.n);
  return `<div class="tb-chips" role="tablist">${list.map(x => { const n = ath.t[x.id] || 0; return `<button role="tab" class="tb-pick ${n >= x.n ? "full" : ""}" data-act="tb-pick" data-id="${esc(x.id)}" aria-selected="${x.id === cur.id}" lang="ar" dir="rtl" title="${esc(x.ar)}"><span>${esc(x.ar)}</span>${n ? `<i>${n >= x.n ? "✓" : esc(digits(n))}</i>` : ""}</button>`; }).join("")}<button class="tb-pick add" data-act="tb-add" aria-label="${esc(T("tb_add"))}" title="${esc(T("tb_add"))}">+</button></div>
    ${athAdding ? `<form class="tb-form" data-form="tasbih"><input id="tbText" lang="ar" dir="auto" maxlength="120" required placeholder="${esc(T("tb_ph"))}"><input id="tbN" type="number" min="1" max="10000" value="33" aria-label="${esc(T("tb_goal"))}"><button class="btn small primary">${esc(T("add"))}</button><button type="button" class="btn small ghost" data-act="tb-add">✕</button></form>` : `
    <div class="tb-main ${c >= cur.n ? "full" : ""}">
      <p class="tb-text" lang="ar" dir="rtl">${esc(cur.ar)}</p>
      <button class="tb-big" data-act="tb-tap" data-id="${esc(cur.id)}" aria-label="${esc(cur.ar)} ${c}/${cur.n}">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="46"/><circle class="b" cx="50" cy="50" r="46" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - frac)}"/></svg>
        <b><bdi>${esc(digits(c))}</bdi></b><small><bdi>/ ${esc(digits(cur.n))}</bdi></small>
      </button>
      <div class="tb-side">
        <button class="icon-btn small" data-act="tb-undo" data-id="${esc(cur.id)}" title="−1" aria-label="−1" ${c ? "" : "disabled"}>−</button>
        ${cur.own ? `<button class="icon-btn small" data-act="tb-del" data-id="${esc(cur.id)}" title="${esc(T("delete"))}" aria-label="${esc(T("delete"))}">✕</button>` : ""}
      </div>
    </div>
    <p class="tb-foot muted">${esc(T("tb_today", { n: digits(total) }))}</p>`}`;
}
function renderAthkar() {
  if (!W().athkar) return; athFresh();
  $("#athkar").classList.toggle("is-tb", athCardKind === "tasbih");
  if (athCardKind === "tasbih") {
    const list = tbList(), full = list.filter(x => (ath.t[x.id] || 0) >= x.n).length;
    $("#athkar").innerHTML = `
    <div class="ath-top">
      <div><span class="sticker s-lilac">📿 ${esc(T("athkar"))}</span><h3>${esc(T("ath_tasbih"))}</h3><p class="ath-ctx">${esc(T("tb_hint"))}</p></div>
      <div class="ath-ring" style="--p:${Math.round(full / list.length * 100)}"><b><bdi>${digits(full)}/${digits(list.length)}</bdi></b></div>
    </div>
    <div class="ath-tabs seg" role="tablist">${ATH_KINDS.map(([v, e]) => `<button role="tab" data-act="ath-card" data-kind="${v}" aria-selected="${v === "tasbih"}"><span aria-hidden="true">${e}</span><span class="t-l">${esc(T("ath_short_" + v))}</span></button>`).join("")}</div>
    ${renderTasbih()}`;
    return;
  }
  const sug = athSuggest(), k = athCardKind || sug, streak = athStreak();
  const list = athList(k), done = athDoneN(k), total = list.length, pct = Math.round(done / total * 100);
  const next = list.findIndex((x, i) => athCount(k, i) < x.n), nx = list[next];
  $("#athkar").innerHTML = `
    <div class="ath-top">
      <div><span class="sticker s-lilac">📿 ${esc(T("athkar"))}</span>${streak > 1 ? ` <span class="ath-streak">🔥 ${esc(T("ath_streak", { n: digits(streak) }))}</span>` : ""}<h3>${esc(T("ath_" + k))}</h3><p class="ath-ctx">${esc(athContext(k))}</p></div>
      <div class="ath-ring" style="--p:${pct}"><b><bdi>${digits(done)}/${digits(total)}</bdi></b></div>
    </div>
    <div class="ath-tabs seg" role="tablist">${ATH_KINDS.map(([v, e]) => `<button role="tab" data-act="ath-card" data-kind="${v}" aria-selected="${v === k}"><span aria-hidden="true">${e}</span><span class="t-l">${esc(T("ath_short_" + v))}</span>${v !== "tasbih" && athDoneN(v) === athList(v).length ? " ✓" : ""}${v === sug && v !== k ? ` <i class="ath-now" title="${esc(T("ath_now"))}"></i>` : ""}</button>`).join("")}</div>
    ${nx ? `<button class="ath-peek" data-act="ath-open" data-kind="${k}" data-i="${next}" lang="ar" dir="rtl"><span>${nx.q ? esc(athName(nx)) : esc(nx.ar)}</span><em>${athCount(k, next) ? `${digits(athCount(k, next))}/` : "×"}${digits(nx.n)}</em></button>`
         : `<p class="ath-complete">✓ ${esc(T("ath_all_done"))}</p>`}
    <button class="btn primary ath-go" data-act="ath-open" data-kind="${k}" data-i="${Math.max(0, next)}">${esc(done ? (nx ? T("ath_continue") : T("ath_again")) : T("ath_start"))}${k === sug ? "" : ` · ${esc(T("ath_" + k))}`}</button>`;
}
function openAthkar(kind = athSuggest(), i = null) {
  athFresh();
  const list = athList(kind); if (i == null) { i = list.findIndex((x, j) => athCount(kind, j) < x.n); if (i < 0) i = 0; }
  athView = { kind, i: Math.max(0, Math.min(list.length - 1, i)) };
  const o = $("#overlay"); o.classList.remove("closing");
  if (!$(".ath-modal", o)) o.innerHTML = `<div class="scrim" data-act="close"></div><section class="ath-modal" role="dialog" aria-modal="true" aria-label="${esc(T("athkar"))}"></section>`;
  renderAthModal();
  const x = list[athView.i]; if (x.q && !athQ[x.q]) athLoadQ(x.q).then(() => { if (athView) renderAthModal(); });
  // Warm the other Quran passages in this list.
  list.filter(y => y.q && !athQ[y.q]).forEach(y => athLoadQ(y.q));
}
function renderAthModal() {
  const m = $(".ath-modal"); if (!m || !athView) return;
  const { kind, i } = athView, list = athList(kind), x = list[i], c = athCount(kind, i), full = c >= x.n, tr = S().lang === "ar" ? "" : (x[S().lang === "fr" ? "fr" : "en"] || "");
  m.innerHTML = `
    <header class="ath-head">
      <div class="seg" role="tablist">${ATH_KINDS.map(([v, e]) => `<button role="tab" data-act="ath-kind" data-kind="${v}" aria-selected="${v === kind}"><span aria-hidden="true">${e}</span><span class="t-l">${esc(T("ath_short_" + v))}</span></button>`).join("")}</div>
      <button class="icon-btn" data-act="close" aria-label="${esc(T("close"))}">${ICON.x}</button>
    </header>
    <div class="ath-steps" aria-hidden="true">${list.map((y, j) => `<i class="${athCount(kind, j) >= y.n ? "done" : ""} ${j === i ? "cur" : ""}" data-act="ath-go" data-i="${j}"></i>`).join("")}</div>
    <article class="ath-body ${full ? "full" : ""}">
      <span class="mono-label"><bdi>${digits(i + 1)} / ${digits(list.length)}</bdi>${x.q ? ` · ${esc(athName(x))}` : ""}</span>
      <p class="ath-ar" lang="ar" dir="rtl">${athText(x)}</p>
      ${tr && !x.q ? `<p class="ath-tr">${esc(tr)}</p>` : ""}
    </article>
    <footer class="ath-foot">
      <button class="icon-btn nav" data-act="ath-prev" aria-label="${esc(T("previous"))}" ${i ? "" : "disabled"}>${CHEV}</button>
      <button class="ath-tap ${full ? "full" : ""}" data-act="ath-tap" style="--p:${Math.round(Math.min(c, x.n) / x.n * 100)}" aria-label="${esc(T("ath_tap"))}">
        <b><bdi>${full ? "✓" : x.n - c}</bdi></b><small>${esc(full ? T("ath_done_one") : T("ath_left", { n: x.n }))}</small>
      </button>
      <button class="icon-btn nav fwd" data-act="ath-next" aria-label="${esc(T("next"))}" ${i < list.length - 1 ? "" : "disabled"}>${CHEV}</button>
    </footer>
    <p class="ath-hint mono-label">${esc(T("ath_hint"))} · <button class="link-btn" data-act="ath-reset">${esc(T("ath_reset"))}</button></p>`;
}
function athTap() {
  if (!athView) return; const { kind, i } = athView, list = athList(kind), x = list[i], key = `${athKey(kind)}:${i}`;
  if ((ath.c[key] || 0) >= x.n) { if (i < list.length - 1) { athView.i++; renderAthModal(); } return; }
  ath.c[key] = (ath.c[key] || 0) + 1; athSave(); navigator.vibrate?.(8);
  if (ath.c[key] >= x.n) {
    if (athDoneN(kind) === list.length) { ath.done[athKey(kind)] = true; athMark(kind); athSave(); toast(T("ath_all_done")); }
    renderAthModal(); flash(".ath-tap", "pop");
    if (i < list.length - 1) setTimeout(() => { if (athView?.kind === kind && athView.i === i) { athView.i++; renderAthModal(); const y = list[athView.i]; if (y.q && !athQ[y.q]) athLoadQ(y.q).then(renderAthModal); } }, 450);
  } else { renderAthModal(); flash(".ath-tap", "tick"); }
  renderAthkar();
}

// ---------- dropdowns: a styled menu instead of the system one (works in Arabic too) ----------
// The real <select> stays in the page (hidden) so values and change events work as before.
const DD_CHEV = '<svg class="dd-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
let ddOpen = null;
function ddLabel(sel) {
  const o = sel.selectedOptions[0]; if (!o) return "";
  return sel.classList.contains("sp-color") ? `<span class="dd-dot" data-color="${esc(o.value)}"></span>` : `<span class="dd-text">${esc(o.text)}</span>`;
}
function fancySelect(sel) {
  if (sel._dd || sel.multiple) return; sel._dd = true;
  const wrap = document.createElement("span"); wrap.className = "dd" + (sel.className ? " " + sel.className.split(" ").map(c => "dd-" + c).join(" ") : "");
  sel.before(wrap); wrap.append(sel); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "dd-btn";
  btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
  const lab = sel.getAttribute("aria-label") || sel.closest("label")?.firstChild?.textContent?.trim(); if (lab) btn.setAttribute("aria-label", lab);
  if (sel.title) btn.title = sel.title;
  const sync = () => { btn.innerHTML = ddLabel(sel) + DD_CHEV; btn.disabled = sel.disabled; };
  sync(); sel.addEventListener("change", sync); sel._ddSync = sync; wrap.append(btn);
  btn.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); ddOpen?.sel === sel ? ddClose() : ddShow(sel, btn); });
  btn.addEventListener("keydown", e => { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); ddShow(sel, btn); } });
  sel.closest("label")?.addEventListener("click", e => { if (e.target === e.currentTarget || e.target.nodeType === 3) { e.preventDefault(); btn.focus(); } });
}
function ddClose(focus) {
  if (!ddOpen) return; const { menu, btn } = ddOpen; ddOpen = null;
  btn.setAttribute("aria-expanded", "false"); menu.classList.add("out"); setTimeout(() => menu.remove(), 120);
  if (focus) btn.focus();
}
function ddPick(sel, v) {
  if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }
  sel._ddSync?.(); ddClose(true);
}
function ddShow(sel, btn) {
  ddClose(); if (sel.disabled) return;
  const swatch = sel.classList.contains("sp-color"), rtl = document.documentElement.dir === "rtl";
  const menu = document.createElement("div"); menu.className = "dd-menu" + (swatch ? " swatches" : ""); menu.setAttribute("role", "listbox"); menu.dir = document.documentElement.dir || "ltr";
  menu.innerHTML = [...sel.options].map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${o.selected}" ${o.disabled ? "disabled" : ""} title="${esc(o.text)}">${swatch ? `<span class="dd-dot" data-color="${esc(o.value)}"></span>` : `<span>${esc(o.text)}</span><svg class="dd-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`}</button>`).join("");
  document.body.append(menu);
  const r = btn.getBoundingClientRect(), mh = Math.min(menu.offsetHeight, 320), below = innerHeight - r.bottom - 12;
  menu.style.minWidth = swatch ? "" : `${Math.max(r.width, 160)}px`;
  const top = below >= mh || below >= r.top ? r.bottom + 6 : r.top - 6 - mh;
  menu.style.top = `${Math.max(8, top)}px`; menu.style.maxHeight = `${mh}px`;
  const w = menu.offsetWidth; let left = rtl ? r.right - w : r.left; left = Math.max(8, Math.min(left, innerWidth - w - 8));
  menu.style.left = `${left}px`; menu.classList.toggle("up", top < r.top);
  btn.setAttribute("aria-expanded", "true"); ddOpen = { sel, btn, menu };
  const cur = menu.querySelector('[aria-selected="true"]') || menu.querySelector("button:not([disabled])");
  cur?.focus({ preventScroll: true }); cur?.scrollIntoView({ block: "nearest" });
  menu.addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (b) ddPick(sel, sel.options[b.dataset.i].value); });
  let typed = "", typedT;
  menu.addEventListener("keydown", e => {
    const items = [...menu.querySelectorAll("button:not([disabled])")], i = items.indexOf(document.activeElement);
    const grid = swatch ? 4 : 1, back = e.key === (rtl ? "ArrowRight" : "ArrowLeft"), fwd = e.key === (rtl ? "ArrowLeft" : "ArrowRight");
    let n = null;
    if (e.key === "ArrowDown") n = i + grid; else if (e.key === "ArrowUp") n = i - grid;
    else if (swatch && fwd) n = i + 1; else if (swatch && back) n = i - 1;
    else if (e.key === "Home") n = 0; else if (e.key === "End") n = items.length - 1;
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); return ddClose(true); }
    else if (e.key.length === 1 && !swatch && e.key !== " ") {
      typed += e.key.toLowerCase(); clearTimeout(typedT); typedT = setTimeout(() => typed = "", 600);
      const hit = items.find(b => b.textContent.trim().toLowerCase().startsWith(typed)); if (hit) { hit.focus(); hit.scrollIntoView({ block: "nearest" }); }
      return;
    }
    if (n != null) { e.preventDefault(); const t = items[Math.max(0, Math.min(items.length - 1, n))]; t?.focus(); t?.scrollIntoView({ block: "nearest" }); }
  });
}
document.addEventListener("pointerdown", e => { if (ddOpen && !ddOpen.menu.contains(e.target) && !ddOpen.btn.contains(e.target)) ddClose(); }, true);
addEventListener("resize", () => { ddClose(); zenFit(); });
// Focus view: the card grid fills whatever height the header rows leave; on a short window the cards keep
// their natural height and the page scrolls instead of cutting them off.
function zenFit() {
  const c = $(".canvas"); if (!c) return;
  if (!S().zen) { c.style.minHeight = ""; return; }
  const top = c.getBoundingClientRect().top + scrollY, pad = parseFloat(getComputedStyle($(".frame")).paddingBottom) || 0;
  c.style.minHeight = Math.max(0, Math.floor(innerHeight - top - pad)) + "px";
  requestAnimationFrame(fitVerse);
}
if (window.ResizeObserver) { const ro = new ResizeObserver(() => zenFit()); [".topbar", ".subbar", ".topline"].forEach(q => $(q) && ro.observe($(q))); }
document.addEventListener("scroll", e => { if (ddOpen && !ddOpen.menu.contains(e.target)) ddClose(); }, true);
const fancyAll = root => root.querySelectorAll?.("select").forEach(fancySelect);
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === "SELECT") fancySelect(n); else fancyAll(n); } })
  .observe(document.body, { childList: true, subtree: true });
fancyAll(document);

// ---------- boot ----------
(async () => {
  const r = await store.get(["mz", "pomo", "yt", "stats", "verse", "prayed", "wird", "notes", "athkar", "athkarQ", "body"]);
  body = r.body && typeof r.body === "object" ? r.body : {};
  if (r.athkar?.day) ath = { c: {}, done: {}, hist: {}, t: {}, ...r.athkar }; if (r.athkarQ) athQ = r.athkarQ;
  notes = Array.isArray(r.notes) ? r.notes : [];
  mz = normalize(r.mz);
  pomo = { ...MZ_POMO, ...(r.pomo || {}) }; yt = r.yt || {}; stats = r.stats || {}; prayed = r.prayed || {};
  wird = { ...MZ_WIRD, ...(r.wird || {}) }; verse = r.verse || null;
  applyTheme(); applyLang(); renderAll(); enter(); loadVerse();
  if (!S().setup) showOnboarding();
  const hk = /^#athkar-(morning|evening|prayer)$/.exec(location.hash); if (hk) { history.replaceState(null, "", location.pathname); openAthkar(hk[1]); }
  // The worker's "stop athan" (notification closed, I prayed…) also silences a backup athan playing here.
  if (EXT) chrome.runtime.onMessage.addListener(msg => { if (msg?.target === "offscreen" && msg.type === "athan-stop") MZSound?.stopAthan(); });
  if (EXT) chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.pomo) { const was = pomo; pomo = { ...MZ_POMO, ...(ch.pomo.newValue || {}) };
      if (was.mode === "focus" && pomo.mode !== "focus" && (pomo.cycle || 0) > (was.cycle || 0) && !document.hidden) { const m = minutesFor("focus"); setTimeout(() => celebrate(T("fs_done", { m: digits(m) }), T("fs_done_s"), lvlOf((stats[mzDayKey()]?.focusMin) || 0)), 300); }
      renderFs(); if (document.activeElement?.id !== "pomoTask") renderPomo(); else updatePomoLive(); }
    if (ch.yt) { yt = ch.yt.newValue || {}; renderYt(); }
    if (ch.stats) { stats = ch.stats.newValue || {}; renderPomo(); renderFs(); }
    if (ch.sketch && !skMine && sk) sk.refresh(ch.sketch.newValue);
    if (ch.body && !bodyMine) { body = ch.body.newValue || {}; renderBody(true); renderWird(); }
    if (ch.prayed) { prayed = ch.prayed.newValue || {}; renderHero(); renderWird(); }
    if (ch.notes) { notes = ch.notes.newValue || []; renderSubbar(); if (S().view === "journal" && !$("#overlay").children.length && document.activeElement?.id !== "jq") renderJournal(); }
    if (ch.athkar && ch.athkar.newValue) { ath = { c: {}, done: {}, hist: {}, t: {}, ...ch.athkar.newValue }; renderAthkar(); if (athView) renderAthModal(); }
    if (ch.wird) { wird = { ...MZ_WIRD, ...(ch.wird.newValue || {}) }; renderWird(); }
    if (ch.mz && ch.mz.newValue && ch.mz.newValue._w !== myWrite) {
      mz = normalize(ch.mz.newValue);
      applyTheme(); applyLang(); applyLayout(); renderTop(); renderSubbar(); renderHero(); renderWird();
      if (!["notesArea", "taskInput", "ideaInput"].includes(document.activeElement?.id) && !$("#overlay").innerHTML) renderView();
    }
  });
  setInterval(tick, 1000);
})();

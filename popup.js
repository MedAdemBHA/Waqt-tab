try { if (globalThis.browser?.runtime?.id) globalThis.chrome = globalThis.browser; } catch {} // Firefox: promise-based API
"use strict";
/* Toolbar popup: saves the current site's link, title, time, a note and (optionally) a screenshot to the journal. */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
let mz, lang = "en", tab = null, shotData = "", space = "", kit = null;
function popTab(t) { // Save (the page) · Scratchpad · Colours
  if (!["save", "scratch", "color"].includes(t)) t = "save";
  document.querySelectorAll("[data-pt]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.pt === t)));
  $("#cap").hidden = t !== "save"; $("#kit").hidden = t === "save";
  if (t === "save") $("#text").focus(); else kit?.show(t);
  try { localStorage.setItem("mz:popTab", t); } catch {}
}
document.addEventListener("click", e => { const b = e.target.closest("[data-pt]"); if (b) popTab(b.dataset.pt); });
const T = (k, v) => { let s = (MZ_I18N[lang] || MZ_I18N.en)[k] ?? MZ_I18N.en[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = s.split(`{${a}}`).join(b); return s; };

async function shrink(dataUrl, maxW = 1100) { // keep screenshots small: max 1100px wide, JPEG
  const img = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const k = Math.min(1, maxW / img.width), c = new OffscreenCanvas(Math.round(img.width * k), Math.round(img.height * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.72 });
  return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
}
function renderSpaces() {
  $("#spaces").innerHTML = (mz.spaces || []).map(s => `<button type="button" role="radio" class="space-pill" data-color="${esc(s.color)}" data-id="${esc(s.id)}" aria-selected="${s.id === space}" aria-checked="${s.id === space}">${esc(s.emoji)} ${esc(s.name)}</button>`).join("");
}
(async () => {
  const r = await chrome.storage.local.get(["mz"]);
  mz = r.mz || structuredClone(MZ_DEFAULTS);
  const s = { ...MZ_DEFAULTS.settings, ...(mz.settings || {}) };
  lang = s.lang; space = s.space || mz.spaces?.[0]?.id || "personal";
  document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  if (s.theme === "light" || s.theme === "dark") document.documentElement.dataset.theme = s.theme;
  $("#title").textContent = T("save_to"); $("#text").placeholder = T("note_ph"); $("#saveBtn").textContent = T("save_note");
  $("#shotLabel").textContent = T("with_shot");
  $("#when").textContent = new Date().toLocaleString(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  renderSpaces();
  $("#ptSave").textContent = T("pp_save"); $("#ptScratch").textContent = T("tl_scratch"); $("#ptColor").textContent = T("tl_color");
  kit = MZKit.mount($("#kit"), { T, bar: false, tab: "scratch", get: k => chrome.storage.local.get(k), set: o => chrome.storage.local.set(o),
    toJournal: async text => { const notes = (await chrome.storage.local.get("notes")).notes || []; notes.push({ id: newId(), at: Date.now(), text: text.slice(0, 4000), url: "", title: "", space, shot: false, kind: "note" }); await chrome.storage.local.set({ notes }); } });
  let pt = "save"; try { pt = localStorage.getItem("mz:popTab") || "save"; } catch {}
  popTab(pt);
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const web = tab && /^https?:/i.test(tab.url || "");
  $("#pageTitle").textContent = tab?.title || "";
  $("#pageUrl").textContent = web ? tab.url : "";
  $("#fav").src = !web ? "icons/icon32.png" : /Firefox\//.test(navigator.userAgent) ? (tab.favIconUrl || "icons/icon32.png") : `${chrome.runtime.getURL("/_favicon/")}?pageUrl=${encodeURIComponent(tab.url)}&size=32`;
  if (!$("#cap").hidden) $("#text").focus();
  try {
    if (!web) throw new Error();
    shotData = await shrink(await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 85 }));
    $("#shot").src = shotData; $("#shotBox").hidden = false;
  } catch { $("#withShot").checked = false; $("#withShot").disabled = true; $("#shotLabel").textContent = T("no_shot"); }
})();
$("#spaces").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (!b) return; space = b.dataset.id; renderSpaces(); });
$("#withShot").addEventListener("change", e => { $("#shotBox").hidden = !e.target.checked || !shotData; });
$("#text").addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) $("#cap").requestSubmit(); });
$("#cap").addEventListener("submit", async e => {
  e.preventDefault();
  const web = tab && /^https?:/i.test(tab.url || ""), id = newId(), withShot = $("#withShot").checked && !!shotData;
  const note = { id, at: Date.now(), text: $("#text").value.trim().slice(0, 4000), url: web ? tab.url.slice(0, 2000) : "", title: String(tab?.title || "").slice(0, 200), space, shot: withShot };
  if (!note.text && !note.url) return;
  const notes = (await chrome.storage.local.get("notes")).notes || [];
  notes.push(note);
  const set = { notes };
  if (withShot) set[`shot:${id}`] = shotData;
  await chrome.storage.local.set(set);
  $("#saveBtn").textContent = T("saved"); $("#cap").classList.add("saved");
  setTimeout(() => window.close(), 650);
});

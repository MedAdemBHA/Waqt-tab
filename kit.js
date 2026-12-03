"use strict";
/* Small everyday tools, shared by the new-tab "Tools" drawer and the toolbar popup:
   a scratchpad that saves as you type, and a colour picker with a saved palette.
   MZKit.mount(host, { T, get, set, tab, bar, toJournal }) → { show(tab), refresh() } */
(() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
  const normHex = h => { const m = String(h).trim().match(HEX); if (!m) return null; let x = m[1].toLowerCase(); if (x.length === 3) x = [...x].map(c => c + c).join(""); return "#" + x; };
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hslOf = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
    return [h, Math.round(s * 100), Math.round(l * 100)];
  };
  const fromRgb = (r, g, b) => "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const fromHsl = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return fromRgb(f(0) * 255, f(8) * 255, f(4) * 255); };
  // Accepts #hex, rgb(…), hsl(…) or "r, g, b"
  const parseAny = v => {
    v = String(v).trim(); const h = normHex(v); if (h) return h;
    const n = v.match(/-?\d+(\.\d+)?/g)?.map(Number); if (!n || n.length < 3) return null;
    return /^hsl/i.test(v) ? fromHsl(n[0], n[1], n[2]) : fromRgb(n[0], n[1], n[2]);
  };
  const lum = h => { const [r, g, b] = rgbOf(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const shades = h => { const [H, S, L] = hslOf(rgbOf(h)); return [-36, -24, -12, 0, 12, 24, 36].map(d => fromHsl(H, S, Math.max(4, Math.min(96, L + d)))); };
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };

  const IC = {
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5l4 4M17 3l4 4-3 3-4-4zM14 6L5 15l-1 5 5-1 9-9"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  };

  function mount(host, o) {
    const T = o.T;
    let tab = o.tab || "scratch", scratch = { text: "", at: 0 }, prev = null, palette = [], color = "#3e63dd", saveT = 0, flashT = 0;
    host.classList.add("kit");
    host.innerHTML = `
      ${o.bar === false ? "" : `<div class="kit-tabs" role="tablist">
        <button type="button" role="tab" data-kt="scratch">📝 <b>${esc(T("tl_scratch"))}</b></button>
        <button type="button" role="tab" data-kt="color">🎨 <b>${esc(T("tl_color"))}</b></button></div>`}
      <section class="kit-pane" data-pane="scratch">
        <textarea class="kit-pad" dir="auto" spellcheck="false" placeholder="${esc(T("tl_scratch_ph"))}"></textarea>
        <div class="kit-row">
          <span class="kit-meta mono-label" aria-live="polite"></span>
          <span class="kit-acts">
            <button type="button" class="btn small" data-k="undo" hidden>${esc(T("tl_undo"))}</button>
            <button type="button" class="icon-btn small" data-k="clear" title="${esc(T("tl_clear"))}" aria-label="${esc(T("tl_clear"))}">${IC.trash}</button>
            ${o.toJournal ? `<button type="button" class="btn small" data-k="journal">${IC.book}<span>${esc(T("tl_to_journal"))}</span></button>` : ""}
            <button type="button" class="btn small primary" data-k="copy-pad">${IC.copy}<span>${esc(T("tl_copy"))}</span></button>
          </span>
        </div>
      </section>
      <section class="kit-pane" data-pane="color">
        <div class="kit-pick">
          <label class="kit-swatch" title="${esc(T("tl_color"))}"><input type="color" class="kit-native"><span class="kit-big"></span></label>
          <div class="kit-pick-side">
            <input type="text" class="kit-hex" spellcheck="false" autocomplete="off" aria-label="HEX / RGB / HSL" maxlength="40">
            <div class="kit-pick-btns">
              ${"EyeDropper" in window ? `<button type="button" class="btn small" data-k="eye">${IC.drop}<span>${esc(T("tl_pick"))}</span></button>` : ""}
              <button type="button" class="btn small" data-k="add">${IC.plus}<span>${esc(T("tl_add"))}</span></button>
            </div>
          </div>
        </div>
        <div class="kit-codes"></div>
        <div class="kit-shades" aria-label="${esc(T("tl_shades"))}"></div>
        <div class="kit-contrast mono-label" title="${esc(T("tl_contrast"))}"></div>
        <div class="kit-pal-head"><h4>${esc(T("tl_palette"))}</h4></div>
        <div class="kit-pal"></div>
      </section>`;
    const $ = s => host.querySelector(s), pad = $(".kit-pad"), hex = $(".kit-hex"), meta = $(".kit-meta");

    const flash = (msg) => { clearTimeout(flashT); meta.textContent = msg; flashT = setTimeout(paintMeta, 1400); };
    const paintMeta = () => {
      const n = pad.value.length;
      meta.textContent = n ? `${T("tl_chars", { n })}${scratch.at ? " · " + T("tl_saved") + " " + new Date(scratch.at).toLocaleTimeString(document.documentElement.lang || undefined, { hour: "2-digit", minute: "2-digit" }) : ""}` : "";
    };
    const saveScratch = () => { scratch = { text: pad.value.slice(0, 20000), at: Date.now() }; o.set({ scratch }); paintMeta(); };
    const paintColor = (from) => {
      const rgb = rgbOf(color), [h, s, l] = hslOf(rgb);
      host.style.setProperty("--kit-c", color);
      $(".kit-native").value = color;
      if (from !== "hex") hex.value = color;
      const codes = [["HEX", color.toUpperCase()], ["RGB", `rgb(${rgb.join(", ")})`], ["HSL", `hsl(${h}, ${s}%, ${l}%)`]];
      $(".kit-codes").innerHTML = codes.map(([k, v]) => `<button type="button" class="kit-code" data-copy="${esc(v)}"><i>${k}</i><code dir="ltr">${esc(v)}</code>${IC.copy}</button>`).join("");
      $(".kit-shades").innerHTML = shades(color).map(c => `<button type="button" class="kit-chip${c === color ? " on" : ""}" style="--c:${c}" data-c="${c}" title="${c}" aria-label="${c}"></button>`).join("");
      const w = ratio(color, "#ffffff"), b = ratio(color, "#000000");
      $(".kit-contrast").innerHTML = `<span class="kit-aa" style="--c:${color};color:#fff">Aa ${w.toFixed(1)}</span><span class="kit-aa" style="--c:${color};color:#000">Aa ${b.toFixed(1)}</span>`;
    };
    const paintPalette = () => {
      $(".kit-pal").innerHTML = palette.length
        ? palette.map(c => `<span class="kit-pal-it"><button type="button" class="kit-chip" style="--c:${c}" data-c="${c}" title="${c}" aria-label="${c}"></button><button type="button" class="kit-x" data-del="${c}" aria-label="${esc(T("delete"))} ${c}">×</button></span>`).join("")
        : `<p class="muted kit-empty">${esc(T("tl_palette_empty"))}</p>`;
    };
    const setColor = (c, from) => { const n = parseAny(c); if (!n) return false; color = n; paintColor(from); o.set({ kitColor: color }); return true; };
    const show = t => {
      tab = t === "color" ? "color" : "scratch";
      host.querySelectorAll(".kit-pane").forEach(p => (p.hidden = p.dataset.pane !== tab));
      host.querySelectorAll("[data-kt]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.kt === tab)));
      try { localStorage.setItem("mz:kitTab", tab); } catch {}
      if (tab === "scratch") setTimeout(() => { pad.focus(); pad.setSelectionRange(pad.value.length, pad.value.length); }, 30);
    };

    pad.addEventListener("input", () => { prev = null; $('[data-k="undo"]').hidden = true; clearTimeout(saveT); saveT = setTimeout(saveScratch, 350); paintMeta(); });
    pad.addEventListener("blur", () => { if (saveT) { clearTimeout(saveT); saveT = 0; saveScratch(); } });
    pad.addEventListener("keydown", e => {
      if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); document.execCommand("insertText", false, "  "); }
    });
    hex.addEventListener("input", () => setColor(hex.value, "hex"));
    hex.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); A.add(); } });
    hex.addEventListener("blur", () => { hex.value = color; });
    $(".kit-native").addEventListener("input", e => setColor(e.target.value));

    const A = {
      "copy-pad": async () => { if (pad.value && await copy(pad.value)) flash("✓ " + T("tl_copied")); },
      clear: () => { if (!pad.value) return; prev = pad.value; pad.value = ""; saveScratch(); $('[data-k="undo"]').hidden = false; pad.focus(); },
      undo: () => { if (prev == null) return; pad.value = prev; prev = null; saveScratch(); $('[data-k="undo"]').hidden = true; pad.focus(); },
      journal: async () => { const t = pad.value.trim(); if (!t) return; await o.toJournal(t); flash("✓ " + T("tl_sent")); },
      eye: async () => { try { const r = await new EyeDropper().open(); setColor(r.sRGBHex); } catch {} },
      add: () => { palette = [color, ...palette.filter(c => c !== color)].slice(0, 30); o.set({ palette }); paintPalette(); },
    };
    host.addEventListener("click", async e => {
      const t = e.target.closest("button"); if (!t || !host.contains(t)) return;
      if (t.dataset.kt) return show(t.dataset.kt);
      if (t.dataset.k) return A[t.dataset.k]?.();
      if (t.dataset.del) { palette = palette.filter(c => c !== t.dataset.del); o.set({ palette }); paintPalette(); return; }
      if (t.dataset.c) return setColor(t.dataset.c);
      if (t.dataset.copy) { if (await copy(t.dataset.copy)) { t.classList.add("done"); setTimeout(() => t.classList.remove("done"), 900); } }
    });

    const refresh = async () => {
      const r = await o.get(["scratch", "palette", "kitColor"]);
      scratch = r.scratch || { text: "", at: 0 }; palette = Array.isArray(r.palette) ? r.palette.filter(c => normHex(c)) : [];
      if (document.activeElement !== pad) pad.value = scratch.text || "";
      if (r.kitColor && normHex(r.kitColor) && document.activeElement !== hex) color = normHex(r.kitColor);
      paintMeta(); paintColor(); paintPalette();
    };
    let saved = null; try { saved = localStorage.getItem("mz:kitTab"); } catch {}
    show(o.tab || saved || "scratch");
    refresh();
    // another window (popup ↔ new tab) changed the pad or the palette
    try { globalThis.chrome?.storage?.onChanged?.addListener((ch, area) => { if (area === "local" && host.isConnected && (ch.scratch || ch.palette)) refresh(); }); } catch {}
    return { show, refresh };
  }
  globalThis.MZKit = { mount };
})();

// Waqt sketch: a small hand-drawn whiteboard for ideas (pen, shapes, arrows, text, sticky notes).
// Everything is plain SVG; boards are saved in chrome.storage under "sketch".
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const COLORS = { ink: null, red: "#e5484d", blue: "#3e63dd", green: "#2f9e5b", orange: "#f08c00", violet: "#8e4ec6" };
  const NOTE = { yellow: "#ffe58a", pink: "#ffc6dd", mint: "#bff0d4", blue: "#c6dcff", lilac: "#e0d4ff" };
  const SIZES = [2, 4, 7];
  const TOOLS = [
    ["hand", "H", '<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10V5a1.5 1.5 0 0 1 3 0v6M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.2L3.2 15a1.5 1.5 0 0 1 2.3-1.9L8 15.5"/>'],
    ["select", "V", '<path d="M5 3l14 7-6 2-2 6z"/>'],
    ["pen", "P", '<path d="M4 20c2-1 3-4 5-6l8-8a2 2 0 0 1 3 3l-8 8c-2 2-5 3-8 3z"/>'],
    ["rect", "R", '<rect x="4" y="6" width="16" height="12" rx="2"/>'],
    ["ellipse", "O", '<ellipse cx="12" cy="12" rx="8" ry="6"/>'],
    ["arrow", "A", '<path d="M4 20L19 5M11 5h8v8"/>'],
    ["line", "L", '<path d="M4 20L20 4"/>'],
    ["text", "T", '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'],
    ["note", "N", '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/>'],
    ["eraser", "E", '<path d="M8 20h12M4.5 15.5l9-9a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3l-8 8.5H7z"/>'],
  ];
  const ICON = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = seed => { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const isRtl = s => /[֐-ࣿ]/.test(s || "");
  const escX = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- hand-drawn geometry ----
  function roughLine(x1, y1, x2, y2, r, amp) {
    const len = Math.hypot(x2 - x1, y2 - y1), a = Math.min(amp, len * 0.04 + 0.6), j = () => (r() - 0.5) * 2 * a;
    const mx = x1 + (x2 - x1) * (0.4 + r() * 0.2) + j(), my = y1 + (y2 - y1) * (0.4 + r() * 0.2) + j();
    return `M${(x1 + j()).toFixed(1)} ${(y1 + j()).toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${(x2 + j()).toFixed(1)} ${(y2 + j()).toFixed(1)}`;
  }
  function roughRect(x, y, w, h, seed) {
    let d = "";
    for (let pass = 0; pass < 2; pass++) { const r = rng(seed + pass * 97); d += roughLine(x, y, x + w, y, r, 2.2) + roughLine(x + w, y, x + w, y + h, r, 2.2) + roughLine(x + w, y + h, x, y + h, r, 2.2) + roughLine(x, y + h, x, y, r, 2.2); }
    return d;
  }
  function roughEllipse(cx, cy, rx, ry, seed) {
    let d = "";
    for (let pass = 0; pass < 2; pass++) {
      const r = rng(seed + pass * 131), n = 18, off = r() * Math.PI * 2, pts = [];
      for (let i = 0; i <= n + 1; i++) { const t = off + (i / n) * Math.PI * 2, k = 1 + (r() - 0.5) * 0.06; pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]); }
      d += smooth(pts, false);
    }
    return d;
  }
  function smooth(pts, closeIt) {
    if (!pts.length) return "";
    if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]}` + pts.slice(1).map(p => `L${p[0]} ${p[1]}`).join("") + (pts.length === 1 ? `l0.1 0` : "");
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], [nx, ny] = pts[i + 1]; d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`; }
    const l = pts[pts.length - 1]; return d + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}` + (closeIt ? "Z" : "");
  }
  function arrowHead(x1, y1, x2, y2, size, seed) {
    const a = Math.atan2(y2 - y1, x2 - x1), L = clamp(Math.hypot(x2 - x1, y2 - y1) * 0.3, 8, 16 + size * 2), r = rng(seed + 7);
    return [0.45, -0.45].map(s => roughLine(x2, y2, x2 - L * Math.cos(a + s), y2 - L * Math.sin(a + s), r, 1)).join("");
  }

  // ---- text measuring ----
  let mctx;
  const font = (fs, el) => `${el && el.t === "note" ? 500 : 600} ${fs}px ${getComputedStyle(document.body).fontFamily}`;
  function measure(s, fs, el) { mctx ||= document.createElement("canvas").getContext("2d"); mctx.font = font(fs, el); return mctx.measureText(s).width; }
  function wrap(text, fs, maxW, el) {
    const out = [];
    for (const para of String(text || "").split("\n")) {
      let line = "";
      for (const w of para.split(/(\s+)/)) {
        const t = line + w;
        if (line && measure(t.trimEnd(), fs, el) > maxW) { out.push(line.trimEnd()); line = w.trimStart(); } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  function bbox(el) {
    if (el.t === "pen") { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of el.pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { x: a, y: b, w: c - a, h: d - b }; }
    if (el.t === "arrow" || el.t === "line") return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
    if (el.t === "text") { const lines = String(el.text || " ").split("\n"), w = Math.max(20, ...lines.map(l => measure(l, el.fs, el))); return { x: isRtl(el.text) ? el.x - w : el.x, y: el.y, w, h: lines.length * el.fs * 1.3 }; }
    return { x: Math.min(el.x, el.x + el.w), y: Math.min(el.y, el.y + el.h), w: Math.abs(el.w), h: Math.abs(el.h) };
  }
  function segDist(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function hit(el, p, tol) {
    if (el.t === "pen") { for (let i = 1; i < el.pts.length; i++) if (segDist(p, el.pts[i - 1], el.pts[i]) < tol + el.size) return true; return el.pts.length === 1 && Math.hypot(p[0] - el.pts[0][0], p[1] - el.pts[0][1]) < tol + el.size; }
    if (el.t === "arrow" || el.t === "line") return segDist(p, [el.x1, el.y1], [el.x2, el.y2]) < tol + el.size;
    const b = bbox(el);
    if (el.t === "rect" && !el.fill) { const inO = p[0] > b.x - tol && p[0] < b.x + b.w + tol && p[1] > b.y - tol && p[1] < b.y + b.h + tol, inI = p[0] > b.x + tol && p[0] < b.x + b.w - tol && p[1] > b.y + tol && p[1] < b.y + b.h - tol; return inO && !inI; }
    if (el.t === "ellipse" && !el.fill) { const rx = b.w / 2, ry = b.h / 2, cx = b.x + rx, cy = b.y + ry, k = Math.hypot((p[0] - cx) / Math.max(rx, 1), (p[1] - cy) / Math.max(ry, 1)); return Math.abs(k - 1) * Math.min(rx, ry) < tol + 4; }
    return p[0] > b.x - tol && p[0] < b.x + b.w + tol && p[1] > b.y - tol && p[1] < b.y + b.h + tol;
  }

  // ---- the board ----
  function mount(host, o) {
    const T = o.T || (k => k);
    let data = null, board = null, tool = "pen", color = "ink", size = 1, fill = false, noteColor = "yellow";
    let view = { x: 0, y: 0, z: 1 }, sel = null, drag = null, past = [], future = [], editing = null, saveT, raf = 0, spaceDown = false;
    host.innerHTML = `
      <div class="sk-bar">
        <div class="sk-boards">
          <select class="sk-board" aria-label="${escX(T("sk_board"))}"></select>
          <button type="button" class="sk-ib" data-sk="new" title="${escX(T("sk_new"))}">${ICON('<path d="M12 5v14M5 12h14"/>')}</button>
          <button type="button" class="sk-ib" data-sk="rename" title="${escX(T("sk_rename"))}">${ICON('<path d="M4 20h4L19 9l-4-4L4 16z"/>')}</button>
          <button type="button" class="sk-ib" data-sk="delboard" title="${escX(T("sk_delete"))}">${ICON('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')}</button>
        </div>
        <div class="sk-tools" role="toolbar">${TOOLS.map(([k, key, p], i) => `<button type="button" class="sk-t" data-tool="${k}" title="${escX(T("sk_" + k))} (${key})" aria-label="${escX(T("sk_" + k))}">${ICON(p)}<small>${i < 9 ? i + 1 : 0}</small></button>`).join("")}</div>
        <div class="sk-actions">
          <button type="button" class="sk-ib" data-sk="undo" title="${escX(T("sk_undo"))} (Ctrl+Z)">${ICON('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
          <button type="button" class="sk-ib" data-sk="redo" title="${escX(T("sk_redo"))} (Ctrl+Shift+Z)">${ICON('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
          <button type="button" class="sk-zoom" data-sk="zoom" title="${escX(T("sk_zoom"))}">100%</button>
          <button type="button" class="sk-ib" data-sk="png" title="${escX(T("sk_png"))}">${ICON('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>')}</button>
          <button type="button" class="sk-ib" data-sk="clear" title="${escX(T("sk_clear"))}">${ICON('<path d="M4 4l16 16M20 4L4 20"/>')}</button>
        </div>
      </div>
      <div class="sk-stage" tabindex="0" aria-label="${escX(T("sk_canvas"))}">
        <svg class="sk-svg" xmlns="${NS}"><defs><pattern id="skDots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" class="sk-dot"/></pattern></defs>
          <rect class="sk-bg" width="100%" height="100%" fill="url(#skDots)"/><g class="sk-world"></g><g class="sk-ui"></g></svg>
        <div class="sk-style">
          <div class="sk-row sk-colors">${Object.keys(COLORS).map(c => `<button type="button" class="sk-c" data-color="${c}" style="--c:${COLORS[c] || "var(--fg)"}" aria-label="${c}"></button>`).join("")}</div>
          <div class="sk-row sk-notes">${Object.keys(NOTE).map(c => `<button type="button" class="sk-c sq" data-note="${c}" style="--c:${NOTE[c]}" aria-label="${c}"></button>`).join("")}</div>
          <div class="sk-row">${SIZES.map((s, i) => `<button type="button" class="sk-s" data-size="${i}" aria-label="${s}px"><i style="--w:${s + 1}px"></i></button>`).join("")}
            <button type="button" class="sk-s sk-fill" data-sk="fill" title="${escX(T("sk_fill"))}">${ICON('<rect x="5" y="5" width="14" height="14" rx="2"/>')}</button></div>
        </div>
        <p class="sk-empty">${escX(T("sk_empty"))}</p>
      </div>`;
    const $ = s => host.querySelector(s), stage = $(".sk-stage"), svg = $(".sk-svg"), world = $(".sk-world"), ui = $(".sk-ui");
    const ink = () => getComputedStyle(host).getPropertyValue("--fg").trim() || "#222";
    const col = c => COLORS[c] || ink();

    // ---- data ----
    const spaceBoards = () => Object.values(data.boards).filter(b => b.space === o.space()).sort((a, b) => a.created - b.created);
    function newBoard(name) { const b = { id: uid(), name: name || `${T("sk_board")} ${spaceBoards().length + 1}`, space: o.space(), items: [], created: Date.now(), updated: Date.now() }; data.boards[b.id] = b; return b; }
    function pick(id) { board = data.boards[id] || spaceBoards()[0] || newBoard(); data.cur[o.space()] = board.id; past = []; future = []; sel = null; view = board.view ? { ...board.view } : { x: 0, y: 0, z: 1 }; boardsUI(); render(); }
    function boardsUI() { const el = $(".sk-board"); el.innerHTML = spaceBoards().map(b => `<option value="${b.id}" ${b.id === board.id ? "selected" : ""}>${escX(b.name)}</option>`).join(""); el.value = board.id; el._ddSync?.(); }
    function persist() { clearTimeout(saveT); saveT = setTimeout(() => { board.updated = Date.now(); board.view = { ...view }; o.save(data); }, 350); }
    function snap() { past.push(JSON.stringify(board.items)); if (past.length > 80) past.shift(); future = []; }
    function undo() { if (!past.length) return; future.push(JSON.stringify(board.items)); board.items = JSON.parse(past.pop()); sel = null; render(); persist(); }
    function redo() { if (!future.length) return; past.push(JSON.stringify(board.items)); board.items = JSON.parse(future.pop()); sel = null; render(); persist(); }

    // ---- render ----
    function draw(el) {
      const c = el.t === "note" ? "#2a2620" : col(el.color), sw = el.size;
      let s = "";
      if (el.t === "pen") s = `<path d="${smooth(el.pts)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
      else if (el.t === "rect") { const b = bbox(el); s = (el.fill ? `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" fill="${c}" fill-opacity=".18"/>` : "") + `<path d="${roughRect(b.x, b.y, b.w, b.h, el.seed)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`; }
      else if (el.t === "ellipse") { const b = bbox(el); s = (el.fill ? `<ellipse cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" rx="${b.w / 2}" ry="${b.h / 2}" fill="${c}" fill-opacity=".18"/>` : "") + `<path d="${roughEllipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, el.seed)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`; }
      else if (el.t === "arrow" || el.t === "line") { const r = rng(el.seed); s = `<path d="${roughLine(el.x1, el.y1, el.x2, el.y2, r, 2) + (el.t === "arrow" ? arrowHead(el.x1, el.y1, el.x2, el.y2, sw, el.seed) : "")}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`; }
      else if (el.t === "text") {
        const rtl = isRtl(el.text), lines = String(el.text || "").split("\n");
        s = `<text font-size="${el.fs}" font-weight="600" fill="${c}" ${rtl ? 'direction="rtl" text-anchor="start"' : ""}>${lines.map((l, i) => `<tspan x="${el.x}" y="${el.y + el.fs * (i + 1) * 1.3 - el.fs * 0.3}">${escX(l) || " "}</tspan>`).join("")}</text>`;
      } else if (el.t === "note") {
        const b = bbox(el), pad = 12, fs = el.fs, rtl = isRtl(el.text), lines = wrap(el.text, fs, b.w - pad * 2, el);
        s = `<rect x="${b.x + 3}" y="${b.y + 5}" width="${b.w}" height="${b.h}" rx="6" fill="#000" opacity=".12"/><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${NOTE[el.color] || NOTE.yellow}"/>`
          + `<text font-size="${fs}" font-weight="500" fill="${c}" ${rtl ? 'direction="rtl"' : ""}>${lines.map((l, i) => `<tspan x="${rtl ? b.x + b.w - pad : b.x + pad}" y="${b.y + pad + fs * (i + 1) * 1.3 - fs * 0.3}">${escX(l) || " "}</tspan>`).join("")}</text>`;
      }
      return `<g data-id="${el.id}" ${editing && editing.id === el.id ? 'opacity="0"' : ""}>${s}</g>`;
    }
    function render() {
      cancelAnimationFrame(raf); raf = 0;
      world.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.z})`);
      $(".sk-bg").setAttribute("fill", "url(#skDots)");
      svg.querySelector("#skDots").setAttribute("patternTransform", `translate(${view.x} ${view.y}) scale(${view.z})`);
      world.innerHTML = board.items.map(draw).join("");
      let u = "";
      const s = sel && board.items.find(x => x.id === sel);
      if (s) {
        const b = bbox(s), p = 6 / view.z, X = view.x + (b.x - p) * view.z, Y = view.y + (b.y - p) * view.z, W = (b.w + p * 2) * view.z, H = (b.h + p * 2) * view.z;
        u = `<rect class="sk-selbox" x="${X}" y="${Y}" width="${W}" height="${H}" rx="6"/>`;
        if (["rect", "ellipse", "note"].includes(s.t)) u += `<rect class="sk-handle" data-h="br" x="${X + W - 6}" y="${Y + H - 6}" width="12" height="12" rx="3"/>`;
        if (s.t === "arrow" || s.t === "line") u += [["a", s.x1, s.y1], ["b", s.x2, s.y2]].map(([h, x, y]) => `<circle class="sk-handle" data-h="${h}" cx="${view.x + x * view.z}" cy="${view.y + y * view.z}" r="6"/>`).join("");
      }
      ui.innerHTML = u;
      host.querySelectorAll(".sk-t").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tool === tool)));
      host.querySelectorAll("[data-color]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.color === color)));
      host.querySelectorAll("[data-note]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.note === noteColor)));
      host.querySelectorAll("[data-size]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.size === size)));
      $(".sk-fill").setAttribute("aria-pressed", String(fill));
      $(".sk-zoom").textContent = `${Math.round(view.z * 100)}%`;
      $(".sk-notes").hidden = tool !== "note"; $(".sk-colors").hidden = tool === "note";
      $(".sk-empty").hidden = board.items.length > 0;
      stage.dataset.tool = spaceDown ? "hand" : tool;
      $("[data-sk=undo]").disabled = !past.length; $("[data-sk=redo]").disabled = !future.length;
    }
    const later = () => { if (!raf) raf = requestAnimationFrame(render); };

    // ---- input ----
    const toWorld = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.z, (e.clientY - r.top - view.y) / view.z]; };
    const topHit = p => { for (let i = board.items.length - 1; i >= 0; i--) if (hit(board.items[i], p, 6 / view.z)) return board.items[i]; return null; };
    const sw = () => SIZES[size];
    svg.addEventListener("pointerdown", e => {
      if (editing) { commitEdit(); return; }
      stage.focus({ preventScroll: true });
      const p = toWorld(e), t = spaceDown || e.button === 1 ? "hand" : tool;
      svg.setPointerCapture(e.pointerId);
      if (t === "hand") { drag = { k: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; return; }
      if (t === "select") {
        const h = e.target.closest?.(".sk-handle"), s = sel && board.items.find(x => x.id === sel);
        if (h && s) { snap(); drag = { k: "handle", h: h.dataset.h, el: s }; return; }
        const el = topHit(p); sel = el ? el.id : null;
        if (el) { snap(); drag = { k: "move", el, last: p, moved: false }; }
        render(); return;
      }
      if (t === "eraser") { snap(); drag = { k: "erase", n: 0 }; eraseAt(p); return; }
      if (t === "text") { const el = { id: uid(), t: "text", x: p[0], y: p[1] - 10, fs: 16 + size * 6, color, text: "", seed: 1 }; snap(); board.items.push(el); startEdit(el, true); return; }
      snap();
      const base = { id: uid(), color: t === "note" ? noteColor : color, size: sw(), seed: Math.floor(Math.random() * 1e6) };
      let el;
      if (t === "pen") el = { ...base, t, pts: [[+p[0].toFixed(1), +p[1].toFixed(1)]] };
      else if (t === "arrow" || t === "line") el = { ...base, t, x1: p[0], y1: p[1], x2: p[0], y2: p[1] };
      else el = { ...base, t, x: p[0], y: p[1], w: 0, h: 0, fill, fs: 16 };
      board.items.push(el); drag = { k: "create", el, start: p }; later();
    });
    svg.addEventListener("pointermove", e => {
      if (!drag) return;
      const p = toWorld(e);
      if (drag.k === "pan") { view.x = drag.vx + e.clientX - drag.sx; view.y = drag.vy + e.clientY - drag.sy; return later(); }
      if (drag.k === "erase") return eraseAt(p);
      if (drag.k === "move") { const dx = p[0] - drag.last[0], dy = p[1] - drag.last[1]; drag.last = p; drag.moved = true; shift(drag.el, dx, dy); return later(); }
      if (drag.k === "handle") { const el = drag.el; if (drag.h === "a") { el.x1 = p[0]; el.y1 = p[1]; } else if (drag.h === "b") { el.x2 = p[0]; el.y2 = p[1]; } else { el.w = Math.max(20, p[0] - el.x); el.h = Math.max(20, p[1] - el.y); } return later(); }
      if (drag.k === "create") {
        const el = drag.el;
        if (el.t === "pen") { const l = el.pts[el.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * view.z > 1.5) el.pts.push([+p[0].toFixed(1), +p[1].toFixed(1)]); }
        else if (el.t === "arrow" || el.t === "line") { el.x2 = p[0]; el.y2 = p[1]; if (e.shiftKey) { const a = Math.round(Math.atan2(p[1] - el.y1, p[0] - el.x1) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(p[0] - el.x1, p[1] - el.y1); el.x2 = el.x1 + Math.cos(a) * L; el.y2 = el.y1 + Math.sin(a) * L; } }
        else { el.w = p[0] - drag.start[0]; el.h = p[1] - drag.start[1]; if (e.shiftKey) { const m = Math.max(Math.abs(el.w), Math.abs(el.h)); el.w = Math.sign(el.w || 1) * m; el.h = Math.sign(el.h || 1) * m; } }
        later();
      }
    });
    const up = () => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.k === "pan") { persist(); return; }
      if (d.k === "move" && !d.moved) { past.pop(); return; }
      if (d.k === "erase" && !d.n) { past.pop(); return; }
      if (d.k === "create") {
        const el = d.el;
        if (el.t === "rect" || el.t === "ellipse" || el.t === "note") {
          if (Math.abs(el.w) < 6 && Math.abs(el.h) < 6) { if (el.t === "note") { el.w = 180; el.h = 130; } else { board.items.pop(); past.pop(); render(); return; } }
          const b = bbox(el); Object.assign(el, { x: b.x, y: b.y, w: b.w, h: b.h });
          if (el.t === "note") { el.text = ""; render(); startEdit(el, true); return; }
        }
        if ((el.t === "arrow" || el.t === "line") && Math.hypot(el.x2 - el.x1, el.y2 - el.y1) < 4) { board.items.pop(); past.pop(); render(); return; }
      }
      render(); persist();
    };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("dblclick", e => { const el = topHit(toWorld(e)); if (el && (el.t === "text" || el.t === "note")) { snap(); startEdit(el, false); } else if (!el && tool === "select") { const p = toWorld(e), n = { id: uid(), t: "text", x: p[0], y: p[1] - 10, fs: 22, color, text: "", seed: 1 }; snap(); board.items.push(n); startEdit(n, true); } });
    svg.addEventListener("wheel", e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, nz = clamp(view.z * Math.exp(-e.deltaY * 0.01), 0.2, 4); view.x = mx - (mx - view.x) * nz / view.z; view.y = my - (my - view.y) * nz / view.z; view.z = nz; }
      else { view.x -= e.deltaX; view.y -= e.deltaY; }
      later(); persist();
    }, { passive: false });
    function shift(el, dx, dy) {
      if (el.t === "pen") el.pts = el.pts.map(([x, y]) => [+(x + dx).toFixed(1), +(y + dy).toFixed(1)]);
      else if (el.t === "arrow" || el.t === "line") { el.x1 += dx; el.y1 += dy; el.x2 += dx; el.y2 += dy; }
      else { el.x += dx; el.y += dy; }
    }
    function eraseAt(p) { const el = topHit(p); if (!el) return; board.items = board.items.filter(x => x !== el); if (sel === el.id) sel = null; drag.n++; later(); persist(); }

    // ---- text editing ----
    function startEdit(el, fresh) {
      editing = { id: el.id, fresh };
      const ta = document.createElement("textarea"), b = bbox(el), z = view.z, rtl = isRtl(el.text);
      ta.className = "sk-edit" + (el.t === "note" ? " note" : ""); ta.value = el.text || ""; ta.dir = "auto";
      ta.placeholder = T(el.t === "note" ? "sk_note_ph" : "sk_text_ph");
      const left = el.t === "text" ? view.x + (rtl ? b.x : el.x) * z : view.x + b.x * z, top = view.y + b.y * z;
      Object.assign(ta.style, { left: `${left}px`, top: `${top}px`, fontSize: `${el.fs * z}px`, color: el.t === "note" ? "#2a2620" : col(el.color) });
      if (el.t === "note") Object.assign(ta.style, { width: `${b.w * z}px`, height: `${b.h * z}px`, background: NOTE[el.color] || NOTE.yellow, padding: `${12 * z}px` });
      else Object.assign(ta.style, { minWidth: `${160 * z}px`, height: `${Math.max(1, (el.text || "").split("\n").length) * el.fs * 1.3 * z + 8}px` });
      stage.append(ta); render();
      const grow = () => { if (el.t !== "note") { ta.style.height = "auto"; ta.style.height = `${ta.scrollHeight}px`; ta.style.width = "auto"; ta.style.width = `${Math.max(160 * z, ta.scrollWidth + 12)}px`; } };
      ta.addEventListener("input", grow); grow();
      ta.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); commitEdit(); } });
      ta.addEventListener("blur", () => setTimeout(commitEdit, 0));
      setTimeout(() => ta.focus(), 0);
    }
    function commitEdit() {
      if (!editing) return;
      const ta = host.querySelector(".sk-edit"), el = board.items.find(x => x.id === editing.id), fresh = editing.fresh;
      editing = null; ta?.remove();
      if (el) { el.text = (ta?.value || "").replace(/\s+$/, ""); if (!el.text && el.t === "text") { board.items = board.items.filter(x => x !== el); if (fresh) past.pop(); } }
      tool === "text" || tool === "note" ? (sel = null) : null;
      render(); persist();
    }

    // ---- toolbar ----
    host.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b || !host.contains(b)) return;
      if (b.dataset.tool) { tool = b.dataset.tool; sel = null; render(); return; }
      if (b.dataset.color) { color = b.dataset.color; recolor(); return; }
      if (b.dataset.note) { noteColor = b.dataset.note; recolor(); return; }
      if (b.dataset.size) { size = +b.dataset.size; const s = sel && board.items.find(x => x.id === sel); if (s && s.t !== "note" && s.t !== "text") { snap(); s.size = sw(); persist(); } render(); return; }
      const a = b.dataset.sk;
      if (a === "fill") { fill = !fill; const s = sel && board.items.find(x => x.id === sel); if (s && (s.t === "rect" || s.t === "ellipse")) { snap(); s.fill = fill; persist(); } render(); }
      else if (a === "undo") undo(); else if (a === "redo") redo();
      else if (a === "zoom") { const r = svg.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2; view.x = cx - (cx - view.x) / view.z; view.y = cy - (cy - view.y) / view.z; view.z = 1; render(); persist(); }
      else if (a === "clear") { if (!board.items.length || !confirm(T("sk_clear_q"))) return; snap(); board.items = []; sel = null; render(); persist(); }
      else if (a === "new") { const b2 = newBoard(); o.save(data); pick(b2.id); }
      else if (a === "rename") { const n = prompt(T("sk_rename"), board.name); if (n && n.trim()) { board.name = n.trim().slice(0, 40); boardsUI(); persist(); } }
      else if (a === "delboard") { if (!confirm(T("sk_delete_q", { name: board.name }))) return; delete data.boards[board.id]; o.save(data); pick(null); }
      else if (a === "png") exportPng();
    });
    function recolor() { const s = sel && board.items.find(x => x.id === sel); if (s) { snap(); s.color = s.t === "note" ? noteColor : color; persist(); } render(); }
    $(".sk-board").addEventListener("change", e => { o.save(data); pick(e.target.value); });
    const KEYS = Object.fromEntries(TOOLS.map(([k, key], i) => [[key.toLowerCase(), k], [String(i < 9 ? i + 1 : 0), k]]).flat());
    stage.addEventListener("keydown", e => {
      if (editing || e.target.closest("textarea,input,select")) return;
      const k = e.key.toLowerCase(), mod = e.metaKey || e.ctrlKey;
      if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && k === "y") { e.preventDefault(); redo(); return; }
      if (mod && k === "d" && sel) { e.preventDefault(); const s = board.items.find(x => x.id === sel); if (s) { snap(); const c = JSON.parse(JSON.stringify(s)); c.id = uid(); shift(c, 20, 20); board.items.push(c); sel = c.id; render(); persist(); } return; }
      if ((k === "delete" || k === "backspace") && sel) { e.preventDefault(); snap(); board.items = board.items.filter(x => x.id !== sel); sel = null; render(); persist(); return; }
      if (k === "escape") { sel = null; render(); return; }
      if (k === " " && !spaceDown) { e.preventDefault(); spaceDown = true; render(); return; }
      if (!mod && !e.altKey && KEYS[k]) { e.preventDefault(); tool = KEYS[k]; sel = null; render(); }
    });
    stage.addEventListener("keyup", e => { if (e.key === " ") { spaceDown = false; render(); } });

    // ---- export ----
    function exportPng() {
      if (!board.items.length) return;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const el of board.items) { const x = bbox(el); a = Math.min(a, x.x); b = Math.min(b, x.y); c = Math.max(c, x.x + x.w); d = Math.max(d, x.y + x.h); }
      const pad = 32, W = c - a + pad * 2, H = d - b + pad * 2, scale = 2, bg = getComputedStyle(host).getPropertyValue("--surface").trim() || "#fff";
      const markup = `<svg xmlns="${NS}" width="${W * scale}" height="${H * scale}" viewBox="${a - pad} ${b - pad} ${W} ${H}" style="font-family:${escX(getComputedStyle(document.body).fontFamily)}"><rect x="${a - pad}" y="${b - pad}" width="${W}" height="${H}" fill="${bg}"/>${board.items.map(draw).join("")}</svg>`;
      const img = new Image();
      img.onload = () => { const cv = document.createElement("canvas"); cv.width = W * scale; cv.height = H * scale; cv.getContext("2d").drawImage(img, 0, 0); cv.toBlob(bl => { const u = URL.createObjectURL(bl), l = document.createElement("a"); l.href = u; l.download = `${board.name.replace(/[\\/:*?"<>|]+/g, "-")}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
    }

    // ---- boot ----
    Promise.resolve(o.load()).then(d => {
      data = d && typeof d === "object" && d.boards ? d : { boards: {}, cur: {} };
      data.cur ||= {};
      pick(data.cur[o.space()]);
      const r = svg.getBoundingClientRect();
      if (!board.view && !board.items.length) { view = { x: r.width / 2, y: r.height / 3, z: 1 }; render(); }
    });
    return {
      refresh(d) { if (drag || editing || !d?.boards) return; data = d; data.cur ||= {}; if (!data.boards[board?.id]) return pick(data.cur[o.space()]); board = data.boards[board.id]; boardsUI(); render(); },
      space() { o.save(data); pick(data.cur[o.space()]); },
      get board() { return board; },
    };
  }
  root.MZSketch = { mount };
})(globalThis);

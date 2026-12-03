// Waqt scenes: painterly, risograph-style landscapes drawn on a canvas.
// Every theme is a view from a train window. The scenery only moves while the timer runs,
// and a dither pass gives the printed, grainy look.
"use strict";
(function () {
  const TAU = Math.PI * 2;
  const rng = seed => { let s = (seed >>> 0) || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
  const hsh = (a, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join(""); };

  // Smooth wave that repeats exactly every period, so layers loop without a seam.
  const WAVES = new Map();
  function wave(seed, n, rough) {
    const key = seed + ":" + n + ":" + rough; if (WAVES.has(key)) return WAVES.get(key);
    const r = rng(seed * 97 + 13), h = []; let a = 1, norm = 0;
    for (let k = 1; k <= n; k++) { h.push([k + (k > 2 ? Math.floor(r() * 3) : 0), a * (0.6 + r() * 0.4), r() * TAU]); norm += h[h.length - 1][1]; a *= rough; }
    const f = u => { let v = 0; for (const [k, a2, p] of h) v += a2 * Math.sin(k * u * TAU + p); return v / norm; };
    WAVES.set(key, f); return f;
  }
  const ry = (L, x) => { const p = L.period || 1600, v = wave(L.seed, L.n || 5, L.rough || 0.5)((x + (L.off % p)) / p); return L.y - L.amp * (L.sharp ? 1 - Math.abs(v) * 1.8 : v); };
  function ridgePath(c, L) { c.beginPath(); c.moveTo(-30, 960); for (let x = -30; x <= 1630; x += L.step || 10) c.lineTo(x, ry(L, x)); c.lineTo(1630, 960); c.closePath(); }
  function ridge(c, L, fill) { ridgePath(c, L); c.fillStyle = fill; c.fill(); }
  const lin = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
  const rect = (c, fill, x = 0, y = 0, w = 1600, h = 900) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
  function glow(c, x, y, r, col, a = 1, op = "screen") {
    c.save(); c.globalCompositeOperation = op; c.globalAlpha = a;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, 1)); g.addColorStop(0.35, rgba(col, 0.45)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }
  function haze(c, y, h, col, a) { const g = c.createLinearGradient(0, y - h, 0, y + h * 0.6); g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.62, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(0, y - h, 1600, h * 1.6); }

  // Things placed along a looping strip of scenery (trees, houses, poles…).
  const ITEMS = new Map();
  function each(period, n, off, seed, fn, pad = 320) {
    const key = seed + ":" + n; let it = ITEMS.get(key);
    if (!it) { const r = rng(seed * 31 + 7); it = Array.from({ length: n }, (_, i) => ({ u: (i + r() * 0.8) / n, a: r(), b: r(), c: r(), i })); ITEMS.set(key, it); }
    const o = ((off % period) + period) % period;
    for (const p of it) { let x = p.u * period - o; while (x > -pad) x -= period; while (x < -pad) x += period; for (; x < 1600 + pad; x += period) fn(x, p); }
  }

  // ---- shapes ----
  function pine(c, x, y, h, w) {
    const n = h > 80 ? 6 : 4, R = [];
    for (let i = 1; i <= n; i++) { const yy = y - h + h * 0.86 * i / n, ww = w * (0.28 + 0.72 * i / n); R.push([x + ww, yy]); if (i < n) R.push([x + ww * 0.36, yy - h * 0.015]); }
    c.moveTo(x, y - h); for (const p of R) c.lineTo(p[0], p[1]);
    c.lineTo(x + w * 0.09, y - h * 0.12); c.lineTo(x + w * 0.09, y + 4); c.lineTo(x - w * 0.09, y + 4); c.lineTo(x - w * 0.09, y - h * 0.12);
    for (let i = R.length - 1; i >= 0; i--) c.lineTo(2 * x - R[i][0], R[i][1]); c.closePath();
  }
  function bush(c, x, y, r) { c.moveTo(x + r, y - r); c.arc(x, y - r, r, 0, TAU); c.moveTo(x + r * 1.3, y - r * 0.6); c.arc(x + r * 0.6, y - r * 0.6, r * 0.7, 0, TAU); c.moveTo(x - r * 0.0, y - r * 0.6); c.arc(x - r * 0.65, y - r * 0.6, r * 0.65, 0, TAU); }
  function tree(c, x, y, r, leaf, trunk, light) {
    c.fillStyle = trunk; c.fillRect(x - r * 0.1, y - r * 1.1, r * 0.2, r * 1.15);
    c.beginPath(); bush(c, x, y - r * 0.9, r); c.fillStyle = leaf; c.fill();
    if (light) { c.beginPath(); c.arc(x - r * 0.3, y - r * 2.15, r * 0.45, 0, TAU); c.fillStyle = light; c.fill(); }
  }
  function cloud(c, x, y, w, col, shade) {
    const r = w / 5; c.beginPath();
    for (const [dx, dy, k] of [[-1.6, 0, 0.8], [-0.7, -0.5, 1.1], [0.4, -0.7, 1.3], [1.5, -0.2, 0.95], [2.2, 0.2, 0.6]]) { c.moveTo(x + dx * r + k * r, y + dy * r); c.arc(x + dx * r, y + dy * r, k * r, 0, TAU); }
    c.rect(x - 2.4 * r, y, 5 * r, r * 0.6); c.fillStyle = col; c.fill();
    if (shade) { c.beginPath(); c.rect(x - 2.4 * r, y + r * 0.15, 5 * r, r * 0.45); c.fillStyle = shade; c.fill(); }
  }
  function rays(c, x, y, n, len, col, a, rot) {
    c.save(); c.globalCompositeOperation = "screen"; c.translate(x, y); c.rotate(rot);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, len); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g;
    for (let i = 0; i < n; i++) { const a0 = i / n * TAU, w = 0.04 + (i % 3) * 0.035; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, len, a0, a0 + w); c.fill(); }
    c.restore();
  }
  const STARS = new Map();
  function stars(c, n, t, maxY, col = "#FFF6E0") {
    let s = STARS.get(n); if (!s) { const r = rng(n * 3 + 1); s = Array.from({ length: n }, () => [r() * 1600, Math.pow(r(), 1.4), 0.6 + r() * 1.8, r() * TAU]); STARS.set(n, s); }
    c.fillStyle = col;
    for (const [x, yy, size, ph] of s) { c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + ph)); c.fillRect(x, yy * maxY, size * 1.6, size * 1.6); }
    c.globalAlpha = 1;
  }
  function crescent(c, x, y, r, col, bg) { glow(c, x, y, r * 5, col, 0.35); c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.arc(x + r * 0.42, y - r * 0.22, r * 0.86, 0, TAU); c.fillStyle = col; c.fill("evenodd"); c.restore(); }
  function poles(c, off, col, top = 170) {
    c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 2.4;
    const xs = []; each(980, 1, off, 900, x => xs.push(x), 1000);
    xs.sort((a, b) => a - b);
    for (const x of xs) { c.fillRect(x - 7, top, 14, 760); c.fillRect(x - 46, top + 26, 92, 9); c.fillRect(x - 38, top + 62, 76, 7); }
    c.beginPath();
    for (let i = 0; i < xs.length - 1; i++) for (const [dx, dy] of [[-40, 26], [40, 26], [-30, 62], [30, 62]]) { const a = xs[i] + dx, b = xs[i + 1] + dx, y = top + dy; c.moveTo(a, y); c.quadraticCurveTo((a + b) / 2, y + 70, b, y); }
    c.stroke();
  }
  // Fields that run off toward the horizon in real perspective; nearer rows slide past faster.
  function fields(c, hy, camX, pal, line, hedge, trunk) {
    const K = 2200, F = 220, pw = 5;
    const zs = []; for (let z = 46; ; z *= 0.85) { zs.push(z); if (hy + K / z > 980) break; }
    const sx = (xw, z) => 800 + (xw - camX) * F / z;
    rect(c, pal[0], 0, hy, 1600, 900 - hy);
    for (let k = 0; k < zs.length - 1; k++) {
      const z0 = zs[k], z1 = zs[k + 1], y0 = hy + K / z0, y1 = hy + K / z1, band = k + 3;
      const j0 = Math.floor((camX - 830 * z0 / F) / pw), j1 = Math.ceil((camX + 830 * z0 / F) / pw);
      for (let j = j0; j <= j1; j++) {
        const xa = j * pw, xb = xa + pw, hc = hsh(band, j);
        c.beginPath(); c.moveTo(sx(xa, z0), y0); c.lineTo(sx(xb, z0), y0); c.lineTo(sx(xb, z1), y1 + 1); c.lineTo(sx(xa, z1), y1 + 1); c.closePath();
        c.fillStyle = pal[Math.floor(hc * pal.length)]; c.fill();
        if (hc > 0.3) {
          c.beginPath(); const m = 4 + Math.floor(hsh(band, j, 3) * 5);
          for (let q = 1; q < m; q++) { const xw = xa + pw * q / m; c.moveTo(sx(xw, z0), y0); c.lineTo(sx(xw, z1), y1); }
          c.strokeStyle = line; c.lineWidth = Math.min(3, 9 / z0 + 0.4); c.stroke();
        }
      }
      if (hedge && k % 2 === 1 && z0 < 30 && z0 > 4) {
        c.beginPath();
        for (let j = j0; j <= j1; j++) if (hsh(band, j, 7) < 0.3) { const r = Math.min(38, (30 + hsh(band, j, 8) * 30) / z0 * 4); bush(c, sx(j * pw + hsh(band, j, 9) * pw, z0), y0 + r * 0.3, r); }
        c.fillStyle = hedge; c.fill();
      }
    }
  }
  function rain(c, t, k) {
    rect(c, `rgba(43,58,140,${0.14 * k})`);
    c.strokeStyle = "rgba(220,230,244,.32)"; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 110; i++) { const x = ((hsh(i, 1) * 1800 - t * 140) % 1800 + 1800) % 1800 - 100, y = ((hsh(i, 2) * 1000 + t * (650 + hsh(i, 3) * 350)) % 1000) - 60; c.moveTo(x, y); c.lineTo(x - 10, y + 44); }
    c.stroke();
    for (let i = 0; i < 70 * k; i++) {
      const x = hsh(i, 11) * 1600, r = 3 + hsh(i, 12) * 9, slide = hsh(i, 13) < 0.16, y = slide ? ((hsh(i, 14) * 1000 + t * (40 + hsh(i, 15) * 70)) % 1100) - 80 : hsh(i, 14) * 900;
      if (slide) { c.strokeStyle = "rgba(220,230,244,.28)"; c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(x, y - 120); c.lineTo(x, y); c.stroke(); }
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = "rgba(225,234,246,.30)"; c.fill();
      c.beginPath(); c.arc(x, y + r * 0.35, r * 0.75, 0, Math.PI); c.fillStyle = "rgba(30,40,100,.25)"; c.fill();
      c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU); c.fillStyle = "rgba(255,255,255,.85)"; c.fill();
    }
  }
  function mosque(c, x, y, s, col, win) {
    c.fillStyle = col; c.beginPath();
    c.rect(x - 70 * s, y - 70 * s, 140 * s, 70 * s);
    c.moveTo(x + 52 * s, y - 70 * s); c.arc(x, y - 70 * s, 52 * s, 0, Math.PI, true);
    c.rect(x - 2 * s, y - 150 * s, 4 * s, 30 * s);
    for (const d of [-96, 96]) { c.rect(x + d * s - 9 * s, y - 190 * s, 18 * s, 190 * s); c.moveTo(x + d * s - 12 * s, y - 190 * s); c.lineTo(x + d * s, y - 222 * s); c.lineTo(x + d * s + 12 * s, y - 190 * s); }
    c.fill();
    c.fillStyle = win;
    for (const d of [-40, -14, 12, 38]) { c.beginPath(); c.moveTo(x + d * s, y - 14 * s); c.lineTo(x + d * s, y - 40 * s); c.arc(x + d * s + 5 * s, y - 40 * s, 5 * s, Math.PI, 0); c.lineTo(x + d * s + 10 * s, y - 14 * s); c.fill(); }
    glow(c, x, y - 40 * s, 120 * s, "#F6D26B", 0.4);
    c.beginPath(); c.arc(x, y - 158 * s, 7 * s, 0, TAU); c.fillStyle = "#F6D26B"; c.fill();
  }
  function palm(c, x, y, h, col, sway) {
    c.strokeStyle = col; c.lineWidth = h * 0.05; c.lineCap = "round";
    const tx = x + h * 0.18, ty = y - h;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - h * 0.04, y - h * 0.5, tx, ty); c.stroke();
    c.fillStyle = col;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i - 3.5) * 0.45 + Math.sin(sway + i) * 0.04, L = h * (0.42 + (i % 2) * 0.1);
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.55 + L * 0.35 * Math.abs(Math.cos(a));
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo((tx + ex) / 2 + Math.sin(a) * h * 0.06, Math.min(ty, ey) - h * 0.12, ex, ey); c.quadraticCurveTo((tx + ex) / 2, Math.min(ty, ey) - h * 0.02, tx, ty + h * 0.02); c.fill();
    }
  }
  function house(c, x, y, s, wall, roof, win, lit) {
    c.fillStyle = wall; c.fillRect(x - 30 * s, y - 40 * s, 60 * s, 40 * s);
    c.beginPath(); c.moveTo(x - 38 * s, y - 38 * s); c.lineTo(x, y - 70 * s); c.lineTo(x + 38 * s, y - 38 * s); c.closePath(); c.fillStyle = roof; c.fill();
    c.fillStyle = win; c.fillRect(x - 18 * s, y - 28 * s, 10 * s, 12 * s); c.fillRect(x + 8 * s, y - 28 * s, 10 * s, 12 * s);
    if (lit) glow(c, x, y - 22 * s, 60 * s, "#F6D26B", 0.35);
  }
  function tower(c, x, y, s, wall, roof) {
    c.fillStyle = wall; c.fillRect(x - 22 * s, y - 120 * s, 44 * s, 120 * s); c.fillRect(x - 60 * s, y - 60 * s, 120 * s, 60 * s);
    c.beginPath(); c.moveTo(x - 28 * s, y - 118 * s); c.lineTo(x, y - 170 * s); c.lineTo(x + 28 * s, y - 118 * s); c.closePath(); c.fillStyle = roof; c.fill();
    for (const d of [-60, -36, -12, 12, 36]) c.fillRect(x + d * s, y - 68 * s, 12 * s, 10 * s);
  }
  function boat(c, x, y, s, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(x - 40 * s, y); c.lineTo(x + 40 * s, y); c.lineTo(x + 30 * s, y + 10 * s); c.lineTo(x - 30 * s, y + 10 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y - 4 * s); c.lineTo(x, y - 70 * s); c.lineTo(x + 34 * s, y - 6 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x - 3 * s, y - 60 * s); c.lineTo(x - 26 * s, y - 6 * s); c.lineTo(x - 3 * s, y - 6 * s); c.closePath(); c.fill();
  }
  function birds(c, t, col, n = 6, y0 = 220) {
    c.strokeStyle = col; c.lineWidth = 3; c.lineCap = "round"; c.beginPath();
    for (let i = 0; i < n; i++) {
      const x = ((hsh(i, 41) * 2000 + t * (26 + hsh(i, 42) * 18)) % 2000) - 200, y = y0 + hsh(i, 43) * 160 + Math.sin(t * 0.6 + i) * 10, w = 12 + hsh(i, 44) * 10, f = Math.sin(t * 6 + i * 2) * 0.6;
      c.moveTo(x - w, y - w * (0.3 + f * 0.5)); c.quadraticCurveTo(x - w * 0.4, y - w * 0.4, x, y); c.quadraticCurveTo(x + w * 0.4, y - w * 0.4, x + w, y - w * (0.3 + f * 0.5));
    }
    c.stroke();
  }
  function shimmer(c, y0, y1, t, col, a, n = 70, speed = 14) {
    c.fillStyle = rgba(col, a);
    for (let i = 0; i < n; i++) { const d = hsh(i, 51), y = y0 + (y1 - y0) * d * d, w = (20 + hsh(i, 52) * 80) * (0.4 + d), x = ((hsh(i, 53) * 1800 + t * speed * (0.5 + d)) % 1800) - 100; c.fillRect(x, y, w, 2 + d * 3); }
  }
  function reflection(c, x, y0, y1, t, col, w0) {
    c.fillStyle = col;
    for (let y = y0, i = 0; y < y1; i++) { const k = (y - y0) / (y1 - y0), w = w0 * (1 - k * 0.5) * (0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.9)), h = 3 + k * 6; c.globalAlpha = 0.9 - k * 0.6; c.fillRect(x - w / 2 + Math.sin(t + i) * 8, y, w, h); y += h + 3 + k * 6; }
    c.globalAlpha = 1;
  }
  function mist(c, y, t, off, col, a) {
    c.save(); c.globalAlpha = a; c.fillStyle = col;
    each(2400, 5, off + t * 10, Math.round(y), (x, p) => { c.beginPath(); c.ellipse(x, y + p.a * 40, 260 + p.b * 260, 26 + p.c * 20, 0, 0, TAU); c.fill(); }, 600);
    c.restore();
  }
  function curtains(c, t, flip, a) {
    const cols = ["#5CE0B0", "#7FD3E6", "#B48CF0"];
    c.save(); c.globalCompositeOperation = "lighter";
    for (let b = 0; b < 3; b++) {
      const g = c.createLinearGradient(0, 0, 0, 1); g.addColorStop(0, rgba(cols[b], 0)); g.addColorStop(0.55, rgba(cols[b], 0.55 * a)); g.addColorStop(0.85, rgba(cols[b], 0.9 * a)); g.addColorStop(1, rgba(cols[b], 0)); c.fillStyle = g;
      for (let x = -20; x < 1620; x += 7) {
        const y0 = 120 + b * 40 + 70 * Math.sin(x / 260 + t * 0.25 + b * 2) + 30 * Math.sin(x / 90 - t * 0.4 + b), h = 160 + 90 * Math.sin(x / 170 - t * 0.35 + b * 1.3) + 40 * Math.sin(x / 47 + t);
        const al = 0.35 + 0.65 * Math.max(0, Math.sin(x / 210 + t * 0.3 + b * 2.4));
        c.globalAlpha = al;
        c.save(); if (flip) { c.translate(x, 1200 - y0 * 0.8); c.scale(1, -h * 0.55); } else { c.translate(x, y0); c.scale(1, h); } c.fillRect(0, 0, 8, 1); c.restore();
      }
    }
    c.restore();
  }
  function fireworks(c, t, sea) {
    const cols = ["#F6D26B", "#F2A0B6", "#7FD3E6", "#F7F0E0", "#B48CF0"];
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const P = 3.4 + i * 0.45, tt = t + i * 1.3, cyc = Math.floor(tt / P), a = tt - cyc * P;
      const cx = 260 + hsh(i, cyc) * 1080, cy = 140 + hsh(i, cyc, 2) * 200, col = cols[Math.floor(hsh(i, cyc, 3) * cols.length)], R = 110 + hsh(i, cyc, 4) * 90;
      const draw = (mirror) => {
        const Y = y => (mirror ? sea + (sea - y) * 0.45 : y), al = mirror ? 0.35 : 1;
        if (a < 0.8) { c.fillStyle = rgba(col, 0.8 * al); const yy = 600 - (600 - cy) * (a / 0.8); c.fillRect(cx - 2, Y(yy), 4, mirror ? 6 : 18); return; }
        const b = a - 0.8; if (b > 2.5) return;
        const fade = Math.max(0, 1 - b / 2.5), ex = 1 - Math.exp(-b * 3);
        if (b < 0.4 && !mirror) glow(c, cx, cy, 260, col, 0.5 * (1 - b / 0.4), "lighter");
        c.fillStyle = rgba(col, fade * al);
        for (let j = 0; j < 64; j++) { const ang = j / 64 * TAU + hsh(i, cyc, j) * 0.1, sp = R * (0.75 + hsh(j, cyc, i) * 0.35); const x = cx + Math.cos(ang) * sp * ex, y = cy + Math.sin(ang) * sp * ex + b * b * 26; c.fillRect(x - 3.5, Y(y) - 3.5, 7, mirror ? 3 : 7); if (!mirror && b < 1.6) c.fillRect(cx + (x - cx) * 0.82 - 1.5, cy + (y - cy) * 0.82 - 1.5, 3, 3); }
      };
      draw(false); if (sea) draw(true);
    }
    c.restore();
  }
  function city(c, off, slot, base, hmin, hvar, fill, win, lit, seed, t, wsize = 8) {
    const j0 = Math.floor((off - 200) / slot), j1 = Math.ceil((off + 1800) / slot);
    c.fillStyle = fill;
    for (let j = j0; j <= j1; j++) { const x = j * slot - off, w = slot * (0.72 + hsh(j, seed) * 0.28), h = hmin + hsh(j, seed, 1) * hvar; c.fillRect(x, base - h, w, h); if (hsh(j, seed, 9) < 0.25) c.fillRect(x + w * 0.4, base - h - 30, 4, 30); }
    c.fillStyle = win;
    for (let j = j0; j <= j1; j++) {
      const x = j * slot - off, w = slot * (0.72 + hsh(j, seed) * 0.28), h = hmin + hsh(j, seed, 1) * hvar;
      for (let yy = base - h + 14, r = 0; yy < base - 16; yy += wsize * 2.3, r++) for (let xx = x + 9, q = 0; xx < x + w - wsize - 6; xx += wsize * 2, q++) {
        const hv = hsh(j * 64 + r, q, seed); let on = hv < lit; if (hv < 0.05) on = Math.sin(t * 0.8 + j + r * 3) > 0;
        if (on) c.fillRect(xx, yy, wsize, wsize * 1.2);
      }
    }
  }

  // ---------- the scenes ----------
  const SC = {};
  SC.dawn = (c, D, t) => {
    rect(c, lin(c, 0, 640, [[0, "#7F7BB4"], [0.42, "#E2A6A6"], [0.72, "#F6CB9E"], [1, "#FBE7BF"]]));
    glow(c, 960, 470, 560, "#F7C97A", 0.75);
    rays(c, 960, 470, 16, 1000, "#FFF1CF", 0.28, t * 0.015);
    c.beginPath(); c.arc(960, 470, 64, 0, TAU); c.fillStyle = "#FFF4D8"; c.fill();
    const L1 = { y: 440, amp: 150, period: 2600, seed: 1, off: D * 0.05, sharp: 1, n: 4 };
    ridge(c, L1, lin(c, 260, 600, [[0, "#A99AC9"], [1, "#D6B4C6"]])); haze(c, 520, 120, "#F6D6C4", 0.75);
    const L2 = { y: 520, amp: 120, period: 2100, seed: 2, off: D * 0.12, sharp: 1, n: 4 };
    ridge(c, L2, lin(c, 380, 640, [[0, "#8C82BC"], [1, "#BFA2C4"]])); haze(c, 600, 110, "#F3D2C6", 0.7);
    mist(c, 590, t, D * 0.2, "#FBE7DA", 0.35);
    const L3 = { y: 615, amp: 70, period: 1800, seed: 3, off: D * 0.3 };
    ridge(c, L3, lin(c, 540, 700, [[0, "#6A64A0"], [1, "#857AB0"]])); haze(c, 680, 90, "#E9C6CC", 0.55);
    const L4 = { y: 735, amp: 40, period: 1600, seed: 4, off: D * 1 };
    c.beginPath(); each(1600, 30, D * 1, 4, (x, p) => pine(c, x, ry(L4, x) + 10, 50 + p.a * 80, 18 + p.b * 14)); c.fillStyle = "#3B3F8E"; c.fill();
    ridge(c, L4, "#3B3F8E");
    mist(c, 760, t, D * 1.2, "#C9B4D6", 0.25);
    ridge(c, { y: 845, amp: 14, period: 1600, seed: 5, off: D * 2.4 }, "#232B70");
    poles(c, D * 8, "#1B2260");
  };
  const fieldScene = pal => (c, D, t) => {
    rect(c, lin(c, 0, 560, pal.sky));
    glow(c, pal.sun[0], pal.sun[1], pal.sun[3], pal.sun[2], pal.sun[4]);
    if (pal.rays) rays(c, pal.sun[0], pal.sun[1], 14, 900, pal.sun[2], pal.rays, t * 0.012);
    c.beginPath(); c.arc(pal.sun[0], pal.sun[1], pal.sun[5], 0, TAU); c.fillStyle = pal.disc; c.fill();
    each(3000, 6, D * 0.03 + t * 7, 21, (x, p) => cloud(c, x, 90 + p.a * 170, 170 + p.b * 230, pal.cloud, pal.cloudShade), 500);
    ridge(c, { y: 470, amp: 50, period: 2400, seed: 22, off: D * 0.05, n: 4 }, pal.far); haze(c, 500, 80, pal.haze, 0.7);
    const L = { y: 515, amp: 26, period: 1900, seed: 23, off: D * 0.14 };
    ridge(c, L, pal.mid);
    c.beginPath(); each(1900, 26, D * 0.14, 23, (x, p) => { if (p.a < 0.6) bush(c, x, ry(L, x) + 4, 7 + p.b * 9); }); c.fillStyle = pal.midTree; c.fill();
    haze(c, 540, 40, pal.haze, 0.45);
    fields(c, 520, D * 0.08, pal.fields, pal.line, pal.hedge);
    poles(c, D * 8, pal.pole);
  };
  SC.day = fieldScene({ sky: [[0, "#5F95D0"], [0.55, "#9EC3E6"], [1, "#E8EEDF"]], sun: [1260, 130, "#FFF6DA", 300, 0.6, 38], disc: "#FFFBEA", cloud: "#FBFCFA", cloudShade: "rgba(150,175,210,.35)",
    far: "#8DAFC6", haze: "#E6EEE2", mid: "#6E9C88", midTree: "#4F8070", fields: ["#79B067", "#A3C766", "#E0CC6A", "#5D9B6C", "#C7B258", "#8ABF82", "#B8D27A"], line: "rgba(40,70,40,.18)", hedge: "#3F7A5E", pole: "#26306F" });
  SC.golden = fieldScene({ sky: [[0, "#B886B4"], [0.5, "#F0A27C"], [1, "#FCD8A0"]], sun: [430, 420, "#FFD99A", 620, 0.85, 72], rays: 0.18, disc: "#FFF0C8", cloud: "#F6C3A8", cloudShade: "rgba(170,100,140,.35)",
    far: "#B88AA8", haze: "#F7CFA6", mid: "#9A7092", midTree: "#7A5680", fields: ["#E09E48", "#F0BE62", "#C98A3E", "#D8B05A", "#B5773E", "#EEC97A", "#D49452"], line: "rgba(110,50,40,.2)", hedge: "#7A4E6E", pole: "#4A3358" });
  SC.dusk = (c, D, t) => {
    rect(c, lin(c, 0, 570, [[0, "#33397F"], [0.38, "#A975A2"], [0.72, "#EE9E52"], [1, "#F8CB7C"]]));
    glow(c, 880, 540, 640, "#F7B267", 0.85);
    c.beginPath(); c.arc(880, 540, 92, 0, TAU); c.fillStyle = "#FFE6A6"; c.fill();
    c.fillStyle = "rgba(120,70,120,.45)"; each(2600, 6, D * 0.03 + t * 5, 31, (x, p) => { c.beginPath(); c.ellipse(x, 160 + p.a * 260, 160 + p.b * 220, 7 + p.c * 8, 0, 0, TAU); c.fill(); }, 500);
    ridge(c, { y: 555, amp: 40, period: 2600, seed: 32, off: D * 0.05, n: 3 }, "#7C5E95");
    c.beginPath(); const Ls = { y: 562, amp: 6, period: 1600, seed: 33, off: D * 0.18 }; each(1600, 60, D * 0.18, 33, (x, p) => pine(c, x, ry(Ls, x), 22 + p.a * 30, 8 + p.b * 5)); c.fillStyle = "#4A3A72"; c.fill(); ridge(c, Ls, "#4A3A72");
    rect(c, lin(c, 568, 900, [[0, "#E9A47A"], [0.35, "#8E6E9E"], [1, "#2B3A8C"]]), 0, 568, 1600, 332);
    reflection(c, 880, 572, 820, t, "#FFDE9A", 190);
    shimmer(c, 575, 880, t, "#F7C97A", 0.35);
    c.beginPath(); each(1700, 9, D * 1.6, 34, (x, p) => pine(c, x, 905, 230 + p.a * 260, 70 + p.b * 50)); c.fillStyle = "#1C1946"; c.fill();
    rect(c, "#1C1946", 0, 870, 1600, 40);
    poles(c, D * 8, "#141236");
  };
  SC.night = (c, D, t) => {
    rect(c, lin(c, 0, 700, [[0, "#121848"], [0.6, "#2B3A8C"], [1, "#6E5A9E"]]));
    stars(c, 90, t, 420);
    crescent(c, 1250, 150, 44, "#F6E7C8", "#1A2260");
    glow(c, 800, 680, 900, "#F2A541", 0.3);
    city(c, D * 0.12, 74, 640, 60, 200, "#3C4290", "#B9A6C4", 0.16, 61, t, 6);
    haze(c, 640, 60, "#6E5A9E", 0.5);
    city(c, D * 0.5, 118, 710, 90, 250, "#262F78", "#F6D26B", 0.3, 62, t, 9);
    rect(c, lin(c, 705, 900, [[0, "#1D2766"], [1, "#121848"]]), 0, 705, 1600, 195);
    shimmer(c, 715, 880, t + D * 0.01, "#F6D26B", 0.3, 60, 30);
    each(520, 2, D * 1.4, 63, x => { c.fillStyle = "#11174A"; c.fillRect(x - 4, 470, 8, 430); c.fillRect(x - 4, 470, 50, 7); glow(c, x + 44, 482, 160, "#F6D26B", 0.55); c.beginPath(); c.arc(x + 44, 482, 9, 0, TAU); c.fillStyle = "#FFF0B8"; c.fill(); });
    poles(c, D * 8, "#0F1442");
  };
  SC.midnight = (c, D, t) => {
    rect(c, lin(c, 0, 640, [[0, "#10164A"], [0.55, "#2B3A8C"], [1, "#7E5FA0"]]));
    glow(c, 500, 300, 700, "#8E7FC0", 0.25);
    stars(c, 130, t, 460);
    crescent(c, 1180, 170, 58, "#F6E7C8", "#1C2462");
    ridge(c, { y: 570, amp: 36, period: 2800, seed: 41, off: D * 0.07, n: 3, rough: 0.4 }, lin(c, 520, 620, [[0, "#6A5A9E"], [1, "#46408A"]])); haze(c, 590, 60, "#8C72AE", 0.45);
    const L2 = { y: 650, amp: 44, period: 2200, seed: 42, off: D * 0.25, n: 3, rough: 0.4 };
    ridge(c, L2, lin(c, 590, 760, [[0, "#433C88"], [1, "#2D2A70"]]));
    each(2200, 1, D * 0.25, 44, x => mosque(c, x, ry(L2, x) + 14, 0.95, "#2C2A6C", "#F6D26B"), 400);
    ridgePath(c, L2); c.strokeStyle = "rgba(190,175,230,.55)"; c.lineWidth = 3; c.stroke();
    const L3 = { y: 790, amp: 46, period: 1800, seed: 43, off: D * 0.9, n: 3, rough: 0.4 };
    each(1800, 3, D * 0.9, 45, (x, p) => { palm(c, x, ry(L3, x) + 20, 220 + p.a * 120, "#1A1850", t); palm(c, x + 60, ry(L3, x + 60) + 20, 150 + p.b * 80, "#1A1850", t + 2); });
    ridge(c, L3, "#1D1B52");
    each(1800, 2, D * 0.9, 46, x => { glow(c, x, ry(L3, x) - 10, 90, "#F2A541", 0.5); c.fillStyle = "#FFD98A"; c.fillRect(x - 5, ry(L3, x) - 18, 10, 14); });
    poles(c, D * 8, "#13123E");
  };
  SC.aurora = (c, D, t) => {
    rect(c, lin(c, 0, 640, [[0, "#0A1236"], [0.6, "#14385A"], [1, "#2C5A70"]]));
    stars(c, 150, t, 520, "#F0F6FF");
    curtains(c, t, false, 1);
    const L = { y: 540, amp: 190, period: 2600, seed: 51, off: D * 0.06, sharp: 1, n: 4 };
    ridge(c, L, lin(c, 330, 620, [[0, "#2E4870"], [1, "#1A3050"]]));
    c.save(); ridgePath(c, L); c.clip();
    c.beginPath(); c.moveTo(-30, 0); for (let x = -30; x <= 1630; x += 10) c.lineTo(x, Math.max(ry(L, x) + 34 + 14 * Math.sin((x + D * 0.06) * 0.09), 440 + 18 * Math.sin((x + D * 0.06) * 0.031))); c.lineTo(1630, 0); c.closePath();
    c.fillStyle = lin(c, 340, 520, [[0, "#E8F0FA"], [1, "#9FB8D2"]]); c.fill();
    c.beginPath(); for (let x = -30; x <= 1630; x += 10) c.lineTo(x + 26, ry(L, x) + 6); c.lineTo(1630, 900); c.lineTo(-30, 900); c.fillStyle = "rgba(30,50,90,.28)"; c.fill(); c.restore();
    haze(c, 600, 70, "#5E8CA0", 0.45);
    rect(c, lin(c, 610, 900, [[0, "#1C3C5A"], [1, "#0B1A36"]]), 0, 610, 1600, 290);
    curtains(c, t, true, 0.45);
    shimmer(c, 615, 880, t, "#9FE6D0", 0.18);
    const Ls = { y: 625, amp: 8, period: 1600, seed: 52, off: D * 0.3 };
    c.beginPath(); each(1600, 70, D * 0.3, 52, (x, p) => { if (p.c < 0.75) pine(c, x, ry(Ls, x), 26 + p.a * 40, 9 + p.b * 6); }); c.fillStyle = "#0C1A34"; c.fill();
    c.beginPath(); c.rect(0, 612, 1600, 16); each(1600, 3, D * 0.3, 53, (x, p) => c.rect(x, 610, 300 + p.a * 300, 18)); c.fillStyle = "#0C1A34"; c.fill();
    const Lb = { y: 830, amp: 26, period: 1700, seed: 54, off: D * 1.6 };
    c.beginPath(); each(1700, 10, D * 1.6, 54, (x, p) => pine(c, x, ry(Lb, x) + 8, 140 + p.a * 160, 44 + p.b * 30)); c.fillStyle = "#08122A"; c.fill();
    ridge(c, Lb, lin(c, 790, 900, [[0, "#C9D8EA"], [1, "#8FA6C4"]]));
    poles(c, D * 8, "#08122A");
  };
  SC.sunset = (c, D, t) => {
    rect(c, lin(c, 0, 565, [[0, "#454799"], [0.35, "#C57AA0"], [0.7, "#F09E78"], [1, "#FCD8A0"]]));
    glow(c, 800, 550, 760, "#F7B267", 0.9);
    c.fillStyle = "rgba(160,90,140,.4)"; each(2800, 7, D * 0.03 + t * 6, 71, (x, p) => { c.beginPath(); c.ellipse(x, 150 + p.a * 280, 180 + p.b * 240, 8 + p.c * 9, 0, 0, TAU); c.fill(); }, 500);
    c.save(); c.beginPath(); c.rect(0, 0, 1600, 562); c.clip(); c.beginPath(); c.arc(800, 560, 118, 0, TAU); c.fillStyle = "#FFE5A8"; c.fill(); c.restore();
    birds(c, t, "#4A3A72", 7, 220);
    c.fillStyle = "#7A5C93"; each(3600, 2, D * 0.05, 72, (x, p) => { const w = 260 + p.a * 300, h = 30 + p.b * 40; c.beginPath(); c.moveTo(x - w, 563); c.bezierCurveTo(x - w * 0.5, 563 - h * 1.3, x + w * 0.3, 563 - h, x + w, 563); c.fill(); }, 700);
    rect(c, lin(c, 562, 900, [[0, "#F2A884"], [0.3, "#B07A9E"], [0.7, "#5A5398"], [1, "#2B3A8C"]]), 0, 562, 1600, 338);
    reflection(c, 800, 566, 860, t, "#FFE0A0", 260);
    shimmer(c, 568, 890, t, "#FCD8A0", 0.3, 80);
    each(2600, 3, D * 0.14 + t * 5, 73, (x, p) => boat(c, x, 600 + p.a * 60, 0.6 + p.a * 0.5, "#3B2F66"), 300);
    const Lb = { y: 868, amp: 10, period: 1600, seed: 74, off: D * 2.2 };
    ridge(c, Lb, "#2A2458");
    c.strokeStyle = "#2A2458"; c.lineWidth = 3; c.beginPath(); each(1600, 50, D * 2.2, 75, (x, p) => { const y = ry(Lb, x) + 4; c.moveTo(x, y); c.quadraticCurveTo(x + 4, y - 30, x + 10 + p.a * 12, y - 40 - p.b * 50); });
    c.stroke();
    poles(c, D * 8, "#1E1A46");
  };
  SC.forest = (c, D, t) => {
    rect(c, lin(c, 0, 620, [[0, "#93BFBA"], [0.55, "#D6E2CA"], [1, "#F2EAC8"]]));
    glow(c, 1150, 110, 600, "#FFF4D0", 0.8);
    rays(c, 1150, 110, 12, 1100, "#FFF6DA", 0.2 + 0.05 * Math.sin(t * 0.4), Math.PI * 0.12 + Math.sin(t * 0.05) * 0.05);
    rays(c, 1150, 110, 9, 1300, "#FFF8E0", 0.1, Math.PI * 0.55 + Math.sin(t * 0.07) * 0.04);
    const cols = ["#A6C2B4", "#7FA597", "#5A8478", "#3A6358", "#1F3D35"];
    for (let i = 0; i < 5; i++) {
      const L = { y: 430 + i * 100, amp: 30 + i * 6, period: 1600 + i * 200, seed: 81 + i, off: D * [0.05, 0.14, 0.32, 0.7, 1.5][i] };
      c.beginPath(); each(L.period, 26 + i * 4, L.off, 81 + i, (x, p) => pine(c, x, ry(L, x) + 8, (60 + p.a * 70) * (1 + i * 0.55), (20 + p.b * 12) * (1 + i * 0.5)));
      c.fillStyle = cols[i]; c.fill(); ridge(c, i === 4 ? { ...L, y: L.y - 46 } : L, cols[i]);
      if (i === 3) ridge(c, { y: 790, amp: 18, period: 1600, seed: 89, off: L.off }, cols[3]);
      if (i < 3) { haze(c, L.y + 40, 120, "#EEF1DC", 0.55 - i * 0.08); if (i < 3) mist(c, L.y + 30, t, L.off * 1.1, "#F4F2DE", 0.3); }
    }
  };
  SC.ocean = (c, D, t) => {
    rect(c, lin(c, 0, 570, [[0, "#56658E"], [0.6, "#8A99B6"], [1, "#B8C2D2"]]));
    glow(c, 1050, 330, 520, "#F3D6B0", 0.45);
    each(3200, 8, D * 0.03 + t * 9, 91, (x, p) => cloud(c, x, 80 + p.a * 220, 240 + p.b * 320, p.c < 0.5 ? "#6E7B9E" : "#7D8AAA", "rgba(60,70,110,.35)"), 600);
    ridge(c, { y: 548, amp: 40, period: 2400, seed: 92, off: D * 0.06, n: 4 }, "#6C7898"); haze(c, 560, 60, "#A9B4C8", 0.6);
    const Ls = { y: 580, amp: 8, period: 1600, seed: 93, off: D * 0.2 };
    c.beginPath(); each(1600, 60, D * 0.2, 93, (x, p) => { if (p.c < 0.8) pine(c, x, ry(Ls, x), 20 + p.a * 34, 7 + p.b * 5); }); c.fillStyle = "#4B5A80"; c.fill(); ridge(c, { ...Ls, y: 584 }, "#4B5A80");
    each(2600, 2, D * 0.2, 99, x => { const y = ry(Ls, x) + 4; house(c, x, y, 0.42, "#3E4A70", "#2E3858", "#F6D26B", true); c.fillStyle = "rgba(246,210,107,.35)"; for (let i = 0; i < 9; i++) c.fillRect(x - 10 + Math.sin(t * 2 + i) * 4, y + 14 + i * 9, 20 - i, 3); });
    rect(c, lin(c, 586, 900, [[0, "#9AA8C2"], [0.45, "#5E6E95"], [1, "#2B3A68"]]), 0, 586, 1600, 314);
    shimmer(c, 590, 890, t, "#C9D3E4", 0.25, 60, 6);
    c.strokeStyle = "rgba(220,230,244,.55)"; c.lineWidth = 2;
    for (let i = 0; i < 34; i++) { const ph = (t * 0.5 + hsh(i, 94)) % 1, cyc = Math.floor(t * 0.5 + hsh(i, 94)), d = hsh(i, cyc, 95), y = 600 + d * d * 290, x = hsh(i, cyc, 96) * 1600, k = 0.3 + d * 1.4; c.globalAlpha = (1 - ph) * 0.7; c.beginPath(); c.ellipse(x, y, (6 + ph * 50) * k, (2 + ph * 10) * k, 0, 0, TAU); c.stroke(); }
    c.globalAlpha = 1;
    const Lb = { y: 860, amp: 14, period: 1600, seed: 97, off: D * 2 };
    c.strokeStyle = "#232E58"; c.lineWidth = 4; c.beginPath(); each(1600, 60, D * 2, 98, (x, p) => { const y = ry(Lb, x) + 6; c.moveTo(x, y); c.quadraticCurveTo(x + 6, y - 60, x + 14 + p.a * 20, y - 90 - p.b * 110); }); c.stroke();
    ridge(c, Lb, "#232E58");
    poles(c, D * 8, "#1B2448");
  };
  SC.stars = (c, D, t) => {
    rect(c, lin(c, 0, 620, [[0, "#0D113E"], [0.7, "#232D78"], [1, "#3E3A88"]]));
    glow(c, 1100, 260, 700, "#6E5A9E", 0.4);
    stars(c, 140, t, 520);
    fireworks(c, t, 0);
    c.fillStyle = "#1A1F5A"; each(3000, 3, D * 0.06, 101, (x, p) => { const w = 180 + p.a * 280, h = 40 + p.b * 70; c.beginPath(); c.moveTo(x - w, 602); c.bezierCurveTo(x - w * 0.4, 602 - h * 1.4, x + w * 0.4, 602 - h * 1.2, x + w, 602); c.fill(); }, 700);
    rect(c, lin(c, 600, 900, [[0, "#26307A"], [1, "#0D113E"]]), 0, 600, 1600, 300);
    fireworks(c, t, 600);
    each(1600, 26, D * 0.12, 102, (x, p) => { c.fillStyle = "#151A52"; c.fillRect(x - 10, 580 + p.a * 8, 22, 22 - p.a * 8); c.fillStyle = "#F6D26B"; c.fillRect(x - 4, 588 + p.a * 6, 5, 5); });
    glow(c, 800, 600, 600, "#F2A541", 0.18);
    each(3000, 1, D * 0.06, 105, x => { c.fillStyle = "#151A52"; c.beginPath(); c.moveTo(x - 12, 600); c.lineTo(x - 7, 520); c.lineTo(x + 7, 520); c.lineTo(x + 12, 600); c.fill(); c.fillStyle = "#FFF0B8"; c.fillRect(x - 6, 508, 12, 12);
      c.save(); c.globalCompositeOperation = "screen"; const a = t * 0.8; c.translate(x, 514); const g = c.createLinearGradient(0, 0, 500 * Math.cos(a), 0); g.addColorStop(0, "rgba(255,240,184,.5)"); g.addColorStop(1, "rgba(255,240,184,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(500 * Math.cos(a), -30); c.lineTo(500 * Math.cos(a), 30); c.fill(); c.restore(); glow(c, x, 514, 70, "#FFF0B8", 0.6); }, 600);
    shimmer(c, 605, 890, t, "#F6D26B", 0.18, 50, 10);
    each(2200, 2, D * 0.3 + t * 4, 103, (x, p) => boat(c, x, 690 + p.a * 80, 0.8 + p.a * 0.4, "#0B0E33"), 300);
    ridge(c, { y: 870, amp: 12, period: 1600, seed: 104, off: D * 2.2 }, "#0B0E33");
    poles(c, D * 8, "#090C2C");
  };
  SC.paper = (c, D, t) => {
    rect(c, lin(c, 0, 560, [[0, "#F1C4CE"], [0.6, "#F7DACA"], [1, "#FBEAD6"]]));
    glow(c, 330, 150, 380, "#FFF6E0", 0.8); c.beginPath(); c.arc(330, 150, 46, 0, TAU); c.fillStyle = "#FFF8E8"; c.fill();
    each(3000, 6, D * 0.03 + t * 7, 111, (x, p) => cloud(c, x, 80 + p.a * 150, 150 + p.b * 200, "#FFF6F4", "rgba(230,170,190,.4)"), 500);
    const L = { y: 450, amp: 140, period: 2600, seed: 112, off: D * 0.05, sharp: 1, n: 4 };
    ridge(c, L, lin(c, 300, 520, [[0, "#B8B2DA"], [1, "#CDBFE0"]]));
    c.save(); ridgePath(c, L); c.clip(); c.beginPath(); c.moveTo(-30, 0); for (let x = -30; x <= 1630; x += 12) c.lineTo(x, 380 + 20 * Math.sin((x + D * 0.05) * 0.024)); c.lineTo(1630, 0); c.closePath(); c.fillStyle = "#FBF4F6"; c.fill(); c.restore();
    haze(c, 500, 80, "#FBE6DC", 0.6);
    const L2 = { y: 525, amp: 40, period: 2000, seed: 113, off: D * 0.15, n: 4 };
    ridge(c, L2, "#A8D5BA");
    each(2000, 7, D * 0.15, 114, (x, p) => { const y = ry(L2, x) + 6; if (p.i === 2) tower(c, x, y, 0.8, "#F6E7C8", "#8E7FC0"); else house(c, x, y, 0.55 + p.a * 0.3, p.b < 0.5 ? "#F2B8C6" : "#F6E7C8", p.c < 0.5 ? "#E9806E" : "#8E7FC0", "#B9A6C4"); });
    c.beginPath(); each(2000, 18, D * 0.15, 115, (x, p) => bush(c, x, ry(L2, x) + 8, 8 + p.a * 10)); c.fillStyle = "#7FBF8F"; c.fill();
    fields(c, 560, D * 0.08, ["#BFE3C0", "#A8D5BA", "#F6E2A8", "#CDE8B8", "#F4C9D2", "#B6DDB0"], "rgba(90,120,90,.15)", "#8CC59F");
    each(900, 4, D * 1.4, 116, (x, p) => tree(c, x, 920, 60 + p.a * 50, p.b < 0.5 ? "#F4B6C2" : "#8CCB9C", "#9A7A6E", p.b < 0.5 ? "#F8CCD6" : "#A8D9B4"));
    poles(c, D * 8, "#8E7FC0");
  };

  // ---------- engine ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const NOISE = new Int8Array(8192); { const r = rng(5); for (let i = 0; i < NOISE.length; i++) NOISE[i] = Math.round((r() - 0.5) * 14); }
  const Q = 26, LUT = new Uint8ClampedArray(512); for (let v = -128; v < 384; v++) LUT[v + 128] = Math.round(v / Q) * Q;
  function dither(c, w, h) {
    const img = c.getImageData(0, 0, w, h), d = img.data, no = (Math.random() * 8192) | 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const b = ((BAYER[((y & 3) << 2) | (x & 3)] - 7.5) * Q / 16 + NOISE[(i + no) & 8191]) | 0;
      d[i] = LUT[d[i] + b + 128]; d[i + 1] = LUT[d[i + 1] + b + 128]; d[i + 2] = LUT[d[i + 2] + b + 128];
    }
    c.putImageData(img, 0, 0);
  }
  const Riso = window.Riso = { D: 0, t: 0, v: 0, opts: () => ({ running: false, view: "day", rain: false }) };
  const keys = new WeakMap();
  let last = performance.now(), lastDraw = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function draw(cv, o) {
    const where = cv.dataset.where || "card", k = where === "card" ? 0.6 : 0.5;
    const cw = cv.clientWidth, ch = cv.clientHeight; if (!cw || !ch) return;
    const w = Math.max(80, Math.min(where === "page" ? 1400 : 900, Math.round(cw * k))), h = Math.max(60, Math.round(w * ch / cw));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = cv.getContext("2d", { willReadFrequently: true }), s = Math.max(w / 1600, h / 900);
    c.setTransform(s, 0, 0, s, (w - 1600 * s) / 2, (h - 900 * s) / 2);
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    const th = cv.dataset.th, scene = SC[th === "journey" ? o.view : th] || SC.day;
    scene(c, Riso.D, Riso.t);
    if ((o.rain && where !== "page") || th === "ocean") rain(c, Riso.t, o.rain ? 1 : 0.7);
    c.setTransform(1, 0, 0, 1, 0, 0); if (where !== "page") dither(c, w, h);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const cvs = document.querySelectorAll("canvas.riso-cv"); if (!cvs.length) return;
    const o = Riso.opts(), go = o.running && !reduce.matches ? 1 : 0;
    Riso.v += (go - Riso.v) * Math.min(1, dt * 1.2); if (Math.abs(Riso.v) < 0.002 && !go) Riso.v = 0;
    Riso.D += Riso.v * dt * 70; Riso.t += Riso.v * dt;
    const moving = Riso.v > 0;
    if (moving && now - lastDraw < 1000 / 24) return;
    let drew = false;
    for (const cv of cvs) {
      if (!cv.getClientRects().length || getComputedStyle(cv).visibility === "hidden") continue;
      // The page backdrop stays still (it only repaints when the hour's scene or the size changes),
      // and rests while the full-screen timer covers it.
      const page = cv.dataset.where === "page";
      if (page && document.getElementById("fsTimer")) continue;
      const key = `${cv.dataset.th}|${o.view}|${page ? "" : o.rain}|${cv.clientWidth}x${cv.clientHeight}`;
      if ((!moving || page) && keys.get(cv) === key) continue;
      keys.set(cv, key); draw(cv, o); drew = true;
    }
    if (drew) lastDraw = now;
  }
  requestAnimationFrame(frame);
  Riso.paintOnce = (cv, th, view, rain, D = 0, t = 0) => { const sD = Riso.D, st = Riso.t; Riso.D = D; Riso.t = t; cv.dataset.th = th; draw(cv, { view, rain }); Riso.D = sD; Riso.t = st; };
})();

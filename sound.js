/* Waqt sounds: the athan at prayer time, calm focus noise (rain, waves, brown noise) made with WebAudio,
   and a few instrumental focus tracks that loop without a seam.
   Used by sound.html (an offscreen page the worker opens) and by the new tab page in preview. */
(function (root) {
  let ctx, amb = null;
  const ac = () => (ctx ||= new (root.AudioContext || root.webkitAudioContext)());
  // Athan: a real recording, streamed when it's time to pray.
  let athanEl = null;
  // Focus noise goes quiet while the athan or a Quran recitation plays ("ducking"), and new tabs pause their music.
  let vol = 0.7; const ducks = new Set();
  const ambLevel = () => (ducks.size ? 0 : vol * (amb?.music ? 0.85 : 0.5));
  // Focus music: files in music/, decoded once and turned into a seamless loop.
  const MUSIC = { lofi: "lofi.mp3", piano: "piano.mp3", pads: "pads.mp3", oud: "oud.mp3", train: "train.mp3" };
  const loops = new Map();
  // Trim the silent edges, then fold the last few seconds over the first ones (equal-power crossfade),
  // so the end runs straight into the start with no gap and no jump.
  function seamless(c, buf, fade = 5) {
    const sr = buf.sampleRate, chs = buf.numberOfChannels, d0 = buf.getChannelData(0), th = 0.002;
    let a = 0, b = buf.length - 1;
    while (a < b && Math.abs(d0[a]) < th) a++;
    while (b > a && Math.abs(d0[b]) < th) b--;
    // Skip a slow fade-in or fade-out too (up to 15 s each), so the loop never dips in volume.
    const win = Math.floor(sr / 4), rms = i => { let x = 0; for (let j = i; j < i + win; j++) x += d0[j] * d0[j]; return Math.sqrt(x / win); };
    const levels = []; for (let i = a; i + win < b; i += win * 8) levels.push(rms(i));
    const ref = levels.sort((x, y) => x - y)[Math.floor(levels.length / 2)] * 0.45, lim = 15 * sr;
    for (let i = a; i < a + lim && i + win < b && rms(i) < ref; i += win) a = i + win;
    for (let i = b - win; i > b - lim && i > a && rms(i) < ref; i -= win) b = i;
    const n = b - a + 1, F = Math.min(Math.floor(fade * sr), Math.floor(n / 4)), L = n - F;
    const out = c.createBuffer(chs, L, sr);
    for (let ch = 0; ch < chs; ch++) {
      const src = buf.getChannelData(ch), dst = out.getChannelData(ch);
      dst.set(src.subarray(a, a + L));
      for (let i = 0; i < F; i++) { const t = (i / F) * Math.PI / 2; dst[i] = src[a + i] * Math.sin(t) + src[a + L + i] * Math.cos(t); }
    }
    return out;
  }
  function loadMusic(c, kind) {
    if (!loops.has(kind)) {
      const url = new URL("music/" + MUSIC[kind], root.location?.href || "").href;
      loops.set(kind, fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(ab => c.decodeAudioData(ab)).then(b => seamless(c, b)).catch(e => { loops.delete(kind); throw e; }));
    }
    return loops.get(kind);
  }
  function duck(why, on) { if (on) ducks.add(why); else ducks.delete(why); if (amb) try { amb.gain.gain.setTargetAtTime(ambLevel(), ac().currentTime, on ? 0.25 : 1); } catch {} }
  function tell(on) {
    duck("athan", on);
    try { root.dispatchEvent?.(new CustomEvent("mz-athan", { detail: on })); } catch {}
    try { root.chrome?.runtime?.sendMessage?.({ target: "page", type: "athan-state", on })?.catch?.(() => {}); } catch {}
  }
  function athan(url, volume = 0.8) {
    stopAthan();
    if (!/^https:\/\/cdn\.aladhan\.com\//.test(String(url))) return;
    athanEl = new Audio(url); athanEl.volume = Math.max(0.05, Math.min(1, Number(volume) || 0.8));
    athanEl.addEventListener("ended", () => { athanEl = null; tell(false); });
    athanEl.play().then(() => tell(true)).catch(e => { console.warn("Waqt athan:", e?.message); athanEl = null; });
  }
  function stopAthan() { if (athanEl) { athanEl.pause(); athanEl.removeAttribute("src"); athanEl.load(); athanEl = null; tell(false); } }
  function noise(c, type) {
    const len = c.sampleRate * 6, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === "white") d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
    }
    const s = c.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  }
  function ambient(kind = "off", volume = 0.7) {
    if (amb) { const a = amb; amb = null; try { a.gain.gain.setTargetAtTime(0, ac().currentTime, 0.4); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch {} }), 1500); } catch {} }
    if (!kind || kind === "off") return;
    const c = ac(); c.resume();
    const gain = c.createGain(); gain.gain.value = 0; gain.connect(c.destination);
    const nodes = [], music = !!MUSIC[kind];
    if (music) {
      // The track starts (and fades in) as soon as it is decoded; a newer choice wins if the person switches quickly.
      const s = c.createBufferSource(); s.loop = true; s.connect(gain);
      loadMusic(c, kind).then(b => { if (!amb || amb.src !== s) return; s.buffer = b; s.start(); gain.gain.setTargetAtTime(ambLevel(), c.currentTime, 1.2); })
        .catch(e => console.warn("Waqt music:", e?.message));
      vol = Math.max(0, Math.min(1, Number(volume) || 0.7));
      amb = { kind, gain, nodes: [s], src: s, music: true };
      return;
    }
    if (kind === "brown") {
      const s = noise(c, "brown"), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
      s.connect(lp).connect(gain); nodes.push(s);
    } else if (kind === "rain") {
      const s = noise(c, "white"), hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 600; lp.type = "lowpass"; lp.frequency.value = 7000;
      const body = noise(c, "brown"), blp = c.createBiquadFilter(), bg = c.createGain(); blp.type = "lowpass"; blp.frequency.value = 400; bg.gain.value = 0.5;
      s.connect(hp).connect(lp).connect(gain); body.connect(blp).connect(bg).connect(gain); nodes.push(s, body);
    } else if (kind === "waves") {
      const s = noise(c, "brown"), lp = c.createBiquadFilter(), swell = c.createGain();
      lp.type = "lowpass"; lp.frequency.value = 700; swell.gain.value = 0.55;
      const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 0.085; depth.gain.value = 0.45;
      const flfo = c.createOscillator(), fdepth = c.createGain(); flfo.frequency.value = 0.085; fdepth.gain.value = 450;
      lfo.connect(depth).connect(swell.gain); flfo.connect(fdepth).connect(lp.frequency);
      s.connect(lp).connect(swell).connect(gain); nodes.push(s, lfo, flfo);
    }
    nodes.forEach(n => n.start());
    vol = Math.max(0, Math.min(1, Number(volume) || 0.7));
    gain.gain.setTargetAtTime(ambLevel(), c.currentTime, 1.2);
    amb = { kind, gain, nodes };
  }
  // A soft bell: three rising notes when focus ends, two falling ones when a break ends.
  function drop(c, t, v, hi = 1500, lo = 420) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(hi, t); o.frequency.exponentialRampToValueAtTime(lo, t + 0.09); o.frequency.exponentialRampToValueAtTime(lo * 1.9, t + 0.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.35);
  }
  function chime(kind = "focus", volume = 0.8) {
    const c = ac(); c.resume();
    const v = Math.max(0.05, Math.min(1, Number(volume) || 0.8)) * 0.35;
    // water: one drop for a glass, three falling drops to remind
    if (kind === "water") { drop(c, c.currentTime + 0.02, v * 1.4); return; }
    if (kind === "water-remind") { [0, 0.22, 0.5].forEach((d, i) => drop(c, c.currentTime + 0.05 + d, v * 1.3, 1700 - i * 180, 460 - i * 30)); return; }
    if (kind === "stretch" || kind === "stretch-remind") {
      const notes = kind === "stretch" ? [659, 880] : [523, 659, 784, 1047];
      notes.forEach((f, i) => { const t = c.currentTime + 0.05 + i * 0.14, o = c.createOscillator(), g = c.createGain();
        o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.9, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1); });
      return;
    }
    const notes = kind === "focus" ? [784, 988, 1175] : [988, 784];
    notes.forEach((f, i) => {
      const t = c.currentTime + 0.05 + i * 0.32;
      for (const [mul, amp] of [[1, 1], [2.76, 0.18], [5.4, 0.06]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = "sine"; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.9);
      }
    });
  }
  function setVolume(v) { const x = Math.max(0, Math.min(1, Number(v))); vol = x; if (amb) try { amb.gain.gain.setTargetAtTime(ambLevel(), ac().currentTime, 0.15); } catch {} if (athanEl) athanEl.volume = Math.max(0.05, x); }
  root.MZSound = { athan, stopAthan, ambient, chime, setVolume, duck, playing: () => amb?.kind || "off", athanPlaying: () => !!athanEl };
  // In the offscreen page, take orders from the worker.
  if (root.chrome?.runtime?.onMessage && /sound\.html$/.test(root.location?.pathname || "")) {
    chrome.runtime.onMessage.addListener((msg, _s, reply) => {
      if (msg?.target !== "offscreen") return;
      if (msg.type === "athan") { athan(msg.url, msg.volume); reply({}); }
      else if (msg.type === "athan-stop") { stopAthan(); reply({}); }
      else if (msg.type === "ambient") { ambient(msg.kind, msg.volume); reply({}); }
      else if (msg.type === "chime") { chime(msg.kind, msg.volume); reply({}); }
      else if (msg.type === "volume") { setVolume(msg.volume); reply({}); }
      else if (msg.type === "duck") { duck(String(msg.why), !!msg.on); reply({}); }
      else if (msg.type === "status") reply({ ambient: amb?.kind || "off", athan: !!athanEl && !athanEl.paused });
    });
  }
})(typeof self !== "undefined" ? self : this);

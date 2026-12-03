/* Waqt sounds: the athan at prayer time, and calm focus noise (rain, waves, brown noise) made with WebAudio.
   No music.
   Used by sound.html (an offscreen page the worker opens) and by the new tab page in preview. */
(function (root) {
  let ctx, amb = null;
  const ac = () => (ctx ||= new (root.AudioContext || root.webkitAudioContext)());
  // Athan: a real recording, streamed when it's time to pray.
  let athanEl = null;
  // Focus noise goes quiet while the athan or a Quran recitation plays ("ducking"), and new tabs pause their music.
  let vol = 0.7; const ducks = new Set();
  const ambLevel = () => (ducks.size ? 0 : vol * 0.5);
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
    const nodes = [];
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
  function chime(kind = "focus", volume = 0.8) {
    const c = ac(); c.resume();
    const v = Math.max(0.05, Math.min(1, Number(volume) || 0.8)) * 0.35;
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

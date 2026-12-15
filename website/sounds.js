// Picasso sound mixer: three layers made live in the browser.
// No music files, so no copyright and no ads.
window.PicassoSound = (() => {
  let ctx = null, master = null, playing = false;
  const layers = {};            // name -> { gain, start(), stop() }
  const levels = { music: 0.6, water: 0.2, rain: 0, waves: 0, fire: 0, birds: 0, chimes: 0 };
  let masterLevel = 0.7;

  // Phones: iPhone mutes web sounds when the silent switch is on. Asking for
  // "playback" audio (and playing a silent audio file) makes it play like music.
  let keepAlive = null;
  function silentWav() {
    const n = 8000, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true);
    v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function unlockPhone() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      if (!keepAlive) {
        keepAlive = new Audio(silentWav());
        keepAlive.loop = true;
        keepAlive.setAttribute('playsinline', '');
      }
      const p = keepAlive.play(); if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  function wake() {
    if (ctx && ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  }
  // After the screen locks or you switch apps, start the sound again when you come back.
  ['visibilitychange', 'pageshow', 'focus'].forEach((ev) =>
    window.addEventListener(ev, () => { if (playing && !document.hidden) { wake(); if (keepAlive) keepAlive.play().catch(() => {}); } }));
  ['touchend', 'click'].forEach((ev) =>
    document.addEventListener(ev, () => { if (playing) wake(); }, { passive: true }));

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 3.5;
    const imp = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = imp.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    verb.buffer = imp;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    const dry = ctx.createGain(); dry.gain.value = 0.65;
    master.connect(dry).connect(ctx.destination);
    master.connect(verb).connect(wet).connect(ctx.destination);
    layers.music = makeLayer(musicLayer);
    layers.water = makeLayer(waterLayer);
    layers.rain = makeLayer(rainLayer);
    layers.waves = makeLayer(wavesLayer);
    layers.fire = makeLayer(fireLayer);
    layers.birds = makeLayer(birdsLayer);
    layers.chimes = makeLayer(chimesLayer);
  }

  function makeLayer(builder) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const state = { timers: [], nodes: [] };
    const api = {
      gain,
      running: false,
      later(fn, ms) { state.timers.push(setTimeout(fn, ms)); },
      keep(n) { state.nodes.push(n); return n; },
      start() { if (api.running) return; api.running = true; builder(api); },
      stop() {
        api.running = false;
        state.timers.forEach(clearTimeout); state.timers = [];
        state.nodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} });
        state.nodes = [];
      }
    };
    return api;
  }

  function noiseBuffer(seconds, brown) {
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w;
    }
    return buf;
  }

  // Slow chords and soft bell notes.
  const chords = [[130.81, 196.0, 246.94, 329.63], [110.0, 164.81, 196.0, 261.63], [87.31, 130.81, 164.81, 220.0], [98.0, 146.83, 196.0, 246.94]];
  const bells = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  function musicLayer(L) {
    const pad = (i) => {
      if (!L.running) return;
      const now = ctx.currentTime, dur = 9;
      const f = L.keep(ctx.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = 900;
      const g = L.keep(ctx.createGain());
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.07, now + 3);
      g.gain.linearRampToValueAtTime(0.0001, now + dur + 2);
      f.connect(g).connect(L.gain);
      chords[i % chords.length].forEach((hz) => [-4, 4].forEach((det) => {
        const o = L.keep(ctx.createOscillator());
        o.type = 'triangle'; o.frequency.value = hz; o.detune.value = det;
        o.connect(f); o.start(now); o.stop(now + dur + 2.2);
      }));
      L.later(() => pad(i + 1), (dur - 1) * 1000);
    };
    const bell = () => {
      if (!L.running) return;
      const now = ctx.currentTime;
      const o = L.keep(ctx.createOscillator()), g = L.keep(ctx.createGain());
      o.type = 'sine'; o.frequency.value = bells[Math.floor(Math.random() * bells.length)];
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);
      o.connect(g).connect(L.gain); o.start(now); o.stop(now + 3.6);
      L.later(bell, 1800 + Math.random() * 3500);
    };
    pad(0); L.later(bell, 2500);
  }

  // Flowing water and little bubbles.
  function waterLayer(L) {
    const src = L.keep(ctx.createBufferSource());
    src.buffer = noiseBuffer(4, true); src.loop = true;
    const f = L.keep(ctx.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = 650;
    const lfo = L.keep(ctx.createOscillator()); lfo.frequency.value = 0.08;
    const lg = L.keep(ctx.createGain()); lg.gain.value = 250;
    lfo.connect(lg).connect(f.frequency);
    const g = L.keep(ctx.createGain()); g.gain.value = 0.55;
    src.connect(f).connect(g).connect(L.gain);
    src.start(); lfo.start();
    const bubble = () => {
      if (!L.running) return;
      const now = ctx.currentTime, hz = 300 + Math.random() * 500;
      const o = L.keep(ctx.createOscillator()), bg = L.keep(ctx.createGain());
      o.type = 'sine';
      o.frequency.setValueAtTime(hz, now);
      o.frequency.exponentialRampToValueAtTime(hz * 2.2, now + 0.09);
      bg.gain.setValueAtTime(0, now);
      bg.gain.linearRampToValueAtTime(0.06, now + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      o.connect(bg).connect(L.gain); o.start(now); o.stop(now + 0.15);
      L.later(bubble, Math.random() < 0.3 ? 120 + Math.random() * 200 : 900 + Math.random() * 2500);
    };
    bubble();
  }

  // Soft rain: filtered noise plus light drops.
  function rainLayer(L) {
    const src = L.keep(ctx.createBufferSource());
    src.buffer = noiseBuffer(3, false); src.loop = true;
    const hp = L.keep(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = L.keep(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 5200;
    const g = L.keep(ctx.createGain()); g.gain.value = 0.16;
    src.connect(hp).connect(lp).connect(g).connect(L.gain);
    src.start();
    const dropBuf = noiseBuffer(0.05, false);
    const drop = () => {
      if (!L.running) return;
      const now = ctx.currentTime;
      const s = L.keep(ctx.createBufferSource()); s.buffer = dropBuf;
      const bp = L.keep(ctx.createBiquadFilter()); bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 2500; bp.Q.value = 6;
      const dg = L.keep(ctx.createGain());
      dg.gain.setValueAtTime(0.25 * Math.random(), now);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      s.connect(bp).connect(dg).connect(L.gain); s.start(now);
      L.later(drop, 30 + Math.random() * 160);
    };
    drop();
  }

  // Ocean waves: deep noise that slowly rises and falls.
  function wavesLayer(L) {
    const src = L.keep(ctx.createBufferSource());
    src.buffer = noiseBuffer(6, true); src.loop = true;
    const lp = L.keep(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 900;
    const swell = L.keep(ctx.createGain()); swell.gain.value = 0.35;
    const lfo = L.keep(ctx.createOscillator()); lfo.frequency.value = 0.09;
    const depth = L.keep(ctx.createGain()); depth.gain.value = 0.3;
    lfo.connect(depth).connect(swell.gain);
    const lfo2 = L.keep(ctx.createOscillator()); lfo2.frequency.value = 0.09;
    const depth2 = L.keep(ctx.createGain()); depth2.gain.value = 500;
    lfo2.connect(depth2).connect(lp.frequency);
    src.connect(lp).connect(swell).connect(L.gain);
    src.start(); lfo.start(); lfo2.start();
  }

  // Fireplace: a low warm rumble with soft crackles.
  function fireLayer(L) {
    const src = L.keep(ctx.createBufferSource());
    src.buffer = noiseBuffer(4, true); src.loop = true;
    const lp = L.keep(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 350;
    const g = L.keep(ctx.createGain()); g.gain.value = 0.35;
    src.connect(lp).connect(g).connect(L.gain); src.start();
    const pop = noiseBuffer(0.03, false);
    const crackle = () => {
      if (!L.running) return;
      const now = ctx.currentTime;
      const s2 = L.keep(ctx.createBufferSource()); s2.buffer = pop;
      const bp = L.keep(ctx.createBiquadFilter()); bp.type = 'bandpass';
      bp.frequency.value = 1200 + Math.random() * 3000; bp.Q.value = 2;
      const cg = L.keep(ctx.createGain());
      cg.gain.setValueAtTime(0.15 + Math.random() * 0.35, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.03 + Math.random() * 0.04);
      s2.connect(bp).connect(cg).connect(L.gain); s2.start(now);
      L.later(crackle, Math.random() < 0.35 ? 40 + Math.random() * 90 : 250 + Math.random() * 900);
    };
    crackle();
  }

  // Forest birds: gentle little chirps now and then.
  function birdsLayer(L) {
    const song = () => {
      if (!L.running) return;
      const notes = 2 + Math.floor(Math.random() * 4);
      const base = 2200 + Math.random() * 1800;
      for (let i = 0; i < notes; i++) {
        const now = ctx.currentTime + i * (0.09 + Math.random() * 0.06);
        const o = L.keep(ctx.createOscillator()), g = L.keep(ctx.createGain());
        o.type = 'sine';
        const f = base * (0.9 + Math.random() * 0.3);
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.4 : 0.7), now + 0.07);
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(0.035, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        o.connect(g).connect(L.gain); o.start(now); o.stop(now + 0.1);
      }
      L.later(song, 1500 + Math.random() * 5000);
    };
    L.later(song, 600);
  }

  // Wind chimes: soft metallic notes that ring for a long time.
  const chimeNotes = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
  function chimesLayer(L) {
    const ring = () => {
      if (!L.running) return;
      const now = ctx.currentTime;
      const f = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
      [[1, 0.05], [2.76, 0.012], [5.4, 0.006]].forEach(([mult, vol]) => {
        const o = L.keep(ctx.createOscillator()), g = L.keep(ctx.createGain());
        o.type = 'sine'; o.frequency.value = f * mult;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 4.5 / mult + 1);
        o.connect(g).connect(L.gain); o.start(now); o.stop(now + 5.6);
      });
      L.later(ring, Math.random() < 0.4 ? 200 + Math.random() * 400 : 1500 + Math.random() * 4000);
    };
    ring();
  }

  function apply(name) {
    const L = layers[name];
    const v = levels[name];
    if (playing && v > 0) L.start();
    L.gain.gain.setTargetAtTime(playing ? v : 0, ctx.currentTime, 0.4);
    if (playing && v === 0) L.later(() => { if (levels[name] === 0) L.stop(); }, 2000);
  }

  return {
    isPlaying: () => playing,
    play() {
      unlockPhone();
      ensure();
      wake();
      playing = true;
      Object.keys(layers).forEach(apply);
      master.gain.setTargetAtTime(masterLevel * 0.6, ctx.currentTime, 0.6);
    },
    pause() {
      if (!ctx) return;
      playing = false;
      if (keepAlive) keepAlive.pause();
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => { if (!playing) Object.values(layers).forEach((L) => L.stop()); }, 1200);
    },
    setLevel(name, v) { levels[name] = v; if (ctx) apply(name); },
    setMaster(v) { masterLevel = v; if (ctx && playing) master.gain.setTargetAtTime(v * 0.6, ctx.currentTime, 0.1); },
    levels: () => ({ ...levels }),
    chime() {
      ensure();
      wake();
      [659.25, 783.99, 1046.5].forEach((hz, i) => {
        const now = ctx.currentTime + i * 0.35;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = hz;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
        o.connect(g).connect(ctx.destination); o.start(now); o.stop(now + 2.6);
      });
    }
  };
})();

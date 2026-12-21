// Focus with Picasso: sound mixer UI, pomodoro timer and focus mode.
(() => {
  const S = window.PicassoSound;
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent('picasso:' + name, { detail: detail || {} }));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('picasso.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('picasso.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- Sound mixer ----------
  const toggle = document.getElementById('sound-toggle');
  const toggleLabel = document.getElementById('sound-label');
  const sliders = document.querySelectorAll('[data-layer]');
  const masterSlider = document.getElementById('volume');
  const presetButtons = document.querySelectorAll('[data-preset]');
  const presets = {
    focus: { music: 0.6, water: 0.2, rain: 0, waves: 0, fire: 0, birds: 0, chimes: 0 },
    rain: { music: 0.3, water: 0, rain: 0.7, waves: 0, fire: 0, birds: 0, chimes: 0 },
    aquarium: { music: 0.15, water: 0.8, rain: 0, waves: 0, fire: 0, birds: 0, chimes: 0 },
    seaside: { music: 0.2, water: 0, rain: 0, waves: 0.75, fire: 0, birds: 0, chimes: 0.25 },
    cabin: { music: 0.25, water: 0, rain: 0.45, waves: 0, fire: 0.6, birds: 0, chimes: 0 },
    forest: { music: 0.2, water: 0.35, rain: 0, waves: 0, fire: 0, birds: 0.5, chimes: 0 }
  };

  const saved = store.get('mix', null);
  const start = saved && typeof saved === 'object' ? saved : presets.focus;
  sliders.forEach((s) => {
    const v = Number((start[s.dataset.layer] ?? presets.focus[s.dataset.layer])) || 0;
    s.value = Math.round(v * 100);
    S.setLevel(s.dataset.layer, v);
  });
  masterSlider.value = store.get('volume', 70);
  S.setMaster(masterSlider.value / 100);

  function markPreset(name) {
    presetButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === name)));
  }
  function saveMix() {
    const mix = {};
    sliders.forEach((s) => { mix[s.dataset.layer] = s.value / 100; });
    store.set('mix', mix);
  }
  function setPlaying(on) {
    on ? S.play() : S.pause();
    if (on) emit('sound-on');
    toggle.setAttribute('aria-pressed', String(on));
    toggle.classList.toggle('is-playing', on);
    toggleLabel.textContent = on ? 'Pause sound' : 'Play sound';
    document.querySelectorAll('.sound-wave').forEach((w) => w.classList.toggle('on', on));
  }

  toggle.addEventListener('click', () => setPlaying(!S.isPlaying()));
  sliders.forEach((s) => s.addEventListener('input', () => {
    S.setLevel(s.dataset.layer, s.value / 100);
    markPreset(null); saveMix();
  }));
  masterSlider.addEventListener('input', () => { S.setMaster(masterSlider.value / 100); store.set('volume', Number(masterSlider.value)); });
  presetButtons.forEach((b) => b.addEventListener('click', () => {
    const p = presets[b.dataset.preset];
    sliders.forEach((s) => { s.value = Math.round(p[s.dataset.layer] * 100); S.setLevel(s.dataset.layer, p[s.dataset.layer]); });
    markPreset(b.dataset.preset); saveMix();
    if (!S.isPlaying()) setPlaying(true);
  }));

  // ---------- Pomodoro timer ----------
  const plans = { short: { focus: 25, break: 5, long: 15 }, long: { focus: 50, break: 10, long: 20 } };
  const display = document.getElementById('timer-display');
  const phaseLabel = document.getElementById('timer-phase');
  const note = document.getElementById('timer-note');
  const startBtn = document.getElementById('timer-start');
  const resetBtn = document.getElementById('timer-reset');
  const skipBtn = document.getElementById('timer-skip');
  const planButtons = document.querySelectorAll('[data-plan]');
  const dots = document.querySelectorAll('.session-dots i');
  const todayEl = document.getElementById('sessions-today');
  const ring = document.getElementById('timer-ring');
  const task = document.getElementById('focus-task');
  const baseTitle = document.title;

  let plan = store.get('plan', 'short');
  if (!plans[plan]) plan = 'short';
  let phase = 'focus', round = 0, total = 0, left = 0, tick = null, endAt = 0;
  let flags = {};

  const todayKey = () => new Date().toISOString().slice(0, 10);
  const sessionsToday = () => { const s = store.get('sessions', {}); return s[todayKey()] || 0; };
  function addSession() {
    const s = store.get('sessions', {});
    const k = todayKey();
    store.set('sessions', { [k]: (s[k] || 0) + 1 });
  }

  const fmt = (sec) => String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  const phaseNames = { focus: 'Focus', break: 'Short break', long: 'Long break' };

  function render() {
    display.textContent = fmt(left);
    phaseLabel.textContent = phaseNames[phase];
    document.body.dataset.phase = phase;
    const frac = total ? left / total : 1;
    ring.style.setProperty('--p', String(frac));
    dots.forEach((d, i) => d.classList.toggle('done', i < round));
    const n = sessionsToday();
    todayEl.textContent = n === 0 ? 'No focus sessions yet today' : n === 1 ? '1 focus session today' : n + ' focus sessions today';
    document.title = tick ? fmt(left) + ' · ' + phaseNames[phase] + ' — Picasso' : baseTitle;
  }

  function setPhase(p) {
    phase = p;
    flags = {};
    total = plans[plan][p] * 60;
    left = total;
  }

  function stopTick() {
    clearInterval(tick); tick = null;
    startBtn.textContent = left < total ? 'Resume' : (phase === 'focus' ? 'Start focus' : 'Start break');
    render();
  }

  function finishPhase(skipped) {
    stopTick();
    if (!skipped) S.chime();
    if (phase === 'focus') {
      if (!skipped) { addSession(); round = Math.min(round + 1, 4); emit(round >= 4 ? 'round-done' : 'focus-done', { today: sessionsToday(), task: task.value.trim(), minutes: plans[plan].focus }); }
      const longNow = round >= 4;
      setPhase(longNow ? 'long' : 'break');
      note.textContent = skipped ? 'Focus skipped. Take a break if you like.' : longNow ? 'Great work! Four sessions done. Take a long break with Picasso.' : 'Well done! Take a short break and say hi to Picasso.';
    } else {
      if (phase === 'long') round = 0;
      if (!skipped) emit('break-done');
      setPhase('focus');
      note.textContent = 'Break is over. Ready for the next focus session?';
    }
    startBtn.textContent = phase === 'focus' ? 'Start focus' : 'Start break';
    render();
  }

  startBtn.addEventListener('click', () => {
    if (tick) { stopTick(); return; }
    endAt = Date.now() + left * 1000;
    if (phase === 'focus') note.textContent = task.value.trim() ? 'Working on: ' + task.value.trim() : 'Focus time. Picasso is keeping you company.';
    else note.textContent = 'Relax. Look away from the screen for a bit.';
    startBtn.textContent = 'Pause';
    if (phase === 'focus' && !flags.started) { flags.started = true; emit('focus-start', { task: task.value.trim(), minutes: plans[plan].focus }); }
    else if (phase === 'focus') emit('focus-resume');
    tick = setInterval(() => {
      left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      if (phase === 'focus') {
        const done = total - left;
        if (!flags.half && left <= total / 2 && total >= 600) { flags.half = true; emit('halfway', { task: task.value.trim() }); }
        if (!flags.last && left <= 300 && left > 0 && total > 600) { flags.last = true; emit('last-five'); }
        const nudgeAt = Math.floor(done / 600);
        if (nudgeAt > 0 && !flags['n' + nudgeAt] && Math.abs(left - total / 2) > 90 && left > 330) { flags['n' + nudgeAt] = true; emit('nudge'); }
      }
      render();
      if (left === 0) finishPhase();
    }, 250);
    render();
  });
  resetBtn.addEventListener('click', () => {
    clearInterval(tick); tick = null; round = 0; setPhase('focus');
    note.textContent = 'Write your task, then press Start.';
    startBtn.textContent = 'Start focus'; render();
  });
  skipBtn.addEventListener('click', () => { left = 0; finishPhase(true); });
  planButtons.forEach((b) => b.addEventListener('click', () => {
    plan = b.dataset.plan; store.set('plan', plan);
    planButtons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    clearInterval(tick); tick = null; setPhase(phase);
    startBtn.textContent = phase === 'focus' ? 'Start focus' : 'Start break'; render();
  }));
  planButtons.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.plan === plan)));

  task.value = store.get('task', '');
  task.addEventListener('input', () => store.set('task', task.value));

  setPhase('focus');
  render();

  // ---------- Focus mode ----------
  const modeBtn = document.getElementById('focus-mode');
  const exitBtn = document.getElementById('focus-exit');
  function setFocusMode(on) {
    document.body.classList.toggle('focus-mode', on);
    modeBtn.setAttribute('aria-pressed', String(on));
    if (on) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      exitBtn.focus();
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
  modeBtn.addEventListener('click', () => setFocusMode(!document.body.classList.contains('focus-mode')));
  exitBtn.addEventListener('click', () => setFocusMode(false));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('focus-mode'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (document.getElementById('picasso-chat')?.hidden ?? true)) setFocusMode(false);
  });
})();

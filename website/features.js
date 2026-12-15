// Small extras: your focus history, the community focus counter, a snack for Picasso after each session,
// day and night, and "install as app".
(() => {
  const live = location.protocol !== 'file:'; // the server parts only work on the real site
  const $ = (id) => document.getElementById(id);
  const local = {
    get(k, d) { try { const v = localStorage.getItem('picasso.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('picasso.' + k, JSON.stringify(v)); } catch {} },
  };
  const dayKey = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in your own time zone
  const hm = (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };

  /* ---------- 1. Your focus history (only in this browser) ---------- */
  const historyEl = $('focus-history');
  function streak(hist) {
    let n = 0;
    const d = new Date();
    if (!hist[dayKey(d)]) d.setDate(d.getDate() - 1); // today doesn't break the streak yet
    while (hist[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function showHistory() {
    if (!historyEl) return;
    const hist = local.get('history', {});
    const total = Object.values(hist).reduce((a, b) => a + b, 0);
    if (!total) { historyEl.hidden = true; return; }
    const s = streak(hist);
    const parts = [];
    if (s >= 2) parts.push(`🔥 ${s} days in a row`);
    else if (s === 1) parts.push('🔥 1 day so far');
    parts.push(`${hm(total)} focused in total`);
    historyEl.textContent = parts.join(' · ');
    historyEl.hidden = false;
  }
  function addMinutes(minutes) {
    const hist = local.get('history', {});
    const k = dayKey();
    hist[k] = (hist[k] || 0) + minutes;
    // keep about one year
    const keys = Object.keys(hist).sort();
    while (keys.length > 400) delete hist[keys.shift()];
    local.set('history', hist);
    showHistory();
  }

  /* ---------- 2. Community focus counter ---------- */
  const commBox = $('community-focus'), commText = $('community-text');
  function showCommunity(min) {
    if (!commBox) return;
    if (!min) { commBox.hidden = true; return; }
    const amount = min >= 120 ? `${Math.round(min / 60)} hours` : `${min} minutes`;
    commText.textContent = `People focused ${amount} with Picasso today`;
    commBox.hidden = false;
  }
  async function loadCommunity() {
    if (!live || document.hidden) return;
    try { const r = await fetch('/api/focus', { cache: 'no-store' }); if (r.ok) showCommunity((await r.json()).minutes); } catch {}
  }
  async function sendFocus(minutes) {
    if (!live) return;
    try {
      const r = await fetch('/api/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ minutes }) });
      const j = await r.json();
      if (typeof j.minutes === 'number') showCommunity(j.minutes);
    } catch {}
  }

  function sessionDone(e) {
    const minutes = Number(e.detail && e.detail.minutes);
    if (minutes !== 25 && minutes !== 50) return;
    addMinutes(minutes);
    sendFocus(minutes);
  }
  addEventListener('picasso:focus-done', sessionDone);
  addEventListener('picasso:round-done', sessionDone);
  showHistory();
  loadCommunity();
  setInterval(loadCommunity, 60000);

  /* ---------- 3. A pretend snack for the cartoon Picasso, earned by finishing a focus session ---------- */
  const reward = $('snack-reward'), snackBtn = $('snack-btn'), snackCount = $('snack-count');
  const btnHTML = snackBtn ? snackBtn.innerHTML : '';
  function showSnacks(n) {
    if (!snackCount) return;
    snackCount.textContent = n > 0 ? (n === 1 ? 'Picasso got 1 snack today' : `Picasso got ${n} snacks today`) : '';
  }
  function offerSnack() {
    if (!reward) return;
    snackBtn.disabled = false;
    snackBtn.innerHTML = btnHTML;
    reward.hidden = false;
    if (live) fetch('/api/snack', { cache: 'no-store' }).then((r) => r.json()).then((j) => showSnacks(j.snacks)).catch(() => {});
  }
  addEventListener('picasso:focus-done', offerSnack);
  addEventListener('picasso:round-done', offerSnack);
  if (snackBtn) {
    snackBtn.addEventListener('click', async () => {
      if (snackBtn.disabled) return;
      snackBtn.disabled = true;
      snackBtn.innerHTML = '<span aria-hidden="true">💙</span> Picasso says thank you!';
      // drop the snack just above the button, and Picasso comes to eat it
      const r = snackBtn.getBoundingClientRect();
      const px = r.left + scrollX + r.width * (0.3 + Math.random() * 0.4);
      const top = r.top + scrollY - 150, bottom = r.top + scrollY - 30;
      const pellet = document.createElement('div');
      pellet.className = 'snack-pellet';
      pellet.style.left = px + 'px';
      pellet.style.top = top + 'px';
      document.body.appendChild(pellet);
      requestAnimationFrame(() => { pellet.style.transform = `translateY(${bottom - top}px)`; });
      const eat = () => {
        pellet.classList.add('eaten');
        const yum = document.createElement('div');
        yum.className = 'snack-yum';
        yum.textContent = 'Yum!';
        yum.style.left = px + 'px';
        yum.style.top = (bottom - 40) + 'px';
        document.body.appendChild(yum);
        setTimeout(() => { pellet.remove(); yum.remove(); }, 1600);
        setTimeout(() => { if (snackBtn.disabled) reward.hidden = true; }, 4000);
      };
      setTimeout(() => { if (window.PicassoFish) window.PicassoFish.feed(px, bottom, eat); else eat(); }, 500);
      if (live) {
        try { const res = await fetch('/api/snack', { method: 'POST' }); showSnacks((await res.json()).snacks); } catch {}
      }
    });
  }

  /* ---------- 4. Time of day (Picasso's time in Calgary) ---------- */
  // Morning, day, evening and night each get their own look.
  // Picasso's tank light is on from 7 in the morning to 10 at night.
  const TIMES = {
    morning: { color: '#1a7f8c', label: '🌅 Good morning. Picasso is waking up.' },
    day:     { color: '#0f6476', label: '☀️ Daytime. Picasso is awake and swimming.' },
    evening: { color: '#3a3f63', label: '🌇 Evening. The light goes off at 10.' },
    night:   { color: '#040d18', label: '🌙 Night. Picasso\'s light is off. Shh…' }
  };
  const sky = document.querySelector('.night-sky');
  if (sky && sky.children.length < 40) {
    for (let i = 0; i < 46; i++) {
      const st = document.createElement('i');
      const big = Math.random() < 0.2;
      st.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 55).toFixed(1)}%;` +
        `animation-delay:${(Math.random() * 4).toFixed(1)}s;` + (big ? 'width:4px;height:4px;' : 'width:2px;height:2px;');
      sky.appendChild(st);
    }
    const moon = document.createElement('b'); moon.className = 'moon'; sky.appendChild(moon);
  }
  function setNight() {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Edmonton', hour: 'numeric', hour12: false }).format(new Date()));
    const t = hour >= 22 || hour < 7 ? 'night' : hour < 11 ? 'morning' : hour < 17 ? 'day' : 'evening';
    Object.keys(TIMES).forEach((k) => document.body.classList.toggle('tod-' + k, k === t));
    document.body.classList.toggle('night', t === 'night');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = TIMES[t].color;
    const pill = $('time-pill');
    if (pill) pill.textContent = TIMES[t].label;
  }
  setNight();
  setInterval(setNight, 60 * 1000);

  /* ---------- 5. Install as an app ---------- */
  if ('serviceWorker' in navigator && live) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  const installBtn = $('install-btn');
  let promptEvent = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    promptEvent = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!promptEvent) return;
      promptEvent.prompt();
      await promptEvent.userChoice.catch(() => {});
      promptEvent = null;
      installBtn.hidden = true;
    });
  }
  addEventListener('appinstalled', () => { if (installBtn) installBtn.hidden = true; });
})();

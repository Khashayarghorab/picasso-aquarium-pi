// Draws where Picasso spends his time. The Raspberry Pi sends counts for a 16 x 12 grid of the picture.
(() => {
  const COLS = 16, ROWS = 12, $ = (id) => document.getElementById(id);
  const tabs = [...document.querySelectorAll('[data-when]')];
  // Parts of the tank, as the live camera sees it: name, how to say it, first column, end column, first row, end row.
  const ZONES = [
    ['Top left', 'near the top, on the left', 0, 6, 0, 3], ['Top middle', 'near the top, in the middle', 6, 11, 0, 3], ['Top right', 'near the top, on the right', 11, 16, 0, 3],
    ['Small plants', 'by the small plants', 0, 6, 3, 7], ['Between the plants', 'between the plants', 6, 8, 3, 7], ['Big plant', 'in the big plant', 8, 13, 3, 7], ['Right side', 'on the right side', 13, 16, 3, 7],
    ['Left corner', 'in the left corner', 0, 3, 7, 12], ['Driftwood', 'by the driftwood', 3, 7, 7, 12], ['Gravel', 'over the gravel', 7, 11, 7, 12], ['Cave', 'by the cave', 11, 16, 7, 12]];
  let data = null, when = 'today', picked = -1, past = null;     // past: an older day that is shown, or null
  function ring(i) {
    if (i !== picked) { picked = i; glow(); }
    document.querySelectorAll('.zones button').forEach((b) => b.classList.toggle('on', Number(b.dataset.z) === i));
  }
  // The glow in the 3D tank: one count for each part of the picture. When a place is picked, only that place glows.
  let counts = [];
  function glow() { if (tank3d) tank3d.setGlow(who === 'fish' ? counts : [], ZONES[picked]?.slice(2)); }
  // ---- The small story of the day: made from the counts, no AI.
  const TANK_CM = 40;                                   // how wide the tank is in the picture, in centimetres
  const localDay = (t) => new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  const ofToday = (l) => (l || []).filter((p) => localDay(p[0]) === data.day);
  const length = (px) => { const cm = px * TANK_CM / 640; return cm < 95 ? `about ${Math.max(5, Math.round(cm / 5) * 5)} centimetres` : `about ${(cm / 100).toFixed(1).replace('.0', '')} ${Math.round(cm / 10) === 10 ? 'metre' : 'metres'}`; };
  // The same distance as the server counts: only parts where the snail was really seen.
  const crawled = (l) => l.slice(1).reduce((sum, p, i) => { const q = l[i], far = Math.hypot(p[1] - q[1], p[2] - q[2]); return sum + (p[0] - q[0] > 600 && far > 35 ? 0 : far); }, 0);
  const NICE = ['the top left', 'the top, in the middle', 'the top right', 'the small plants', 'the space between the plants', 'the big plant', 'the right side', 'the left corner', 'the driftwood', 'the gravel', 'the cave'];
  const SNAIL_AT = ['at the top left', 'at the top, in the middle', 'at the top right', 'by the small plants', 'in the middle of the glass', 'by the big plant', 'on the right side', 'in the left corner', 'by the driftwood', 'near the gravel', 'by the cave'];
  const zoneOf = (p) => { const c = Math.min(15, p[1] / 40 | 0), r = Math.min(11, p[2] / 40 | 0); return ZONES.findIndex((z) => c >= z[2] && c < z[3] && r >= z[4] && r < z[5]); };
  function fishStory(rows, total, checks) {
    const day = when !== 'today' ? '' : past || data.day, turn = day ? Number(day.slice(-2)) % 3 : 0;
    const first = when !== 'today' ? 'Since we started' : past ? 'On ' + dayName(past).replace('Yesterday, ', '') : 'Today';
    const [a, b] = rows, rare = rows.filter((z) => ![4, 0, 1, 2].includes(z.i)).pop(),     // only real places: he just swims through the others
      seen = Math.round(Math.min(1, total / checks) * 100);
    if (checks < 150) return past || !day ? `${first}, Picasso was seen only a few times, mostly ${ZONES[a.i][1]}.` : `${first}, Picasso started ${ZONES[a.i][1]}. The day is still young.`;
    let s = `${first}, Picasso ` + (a.share > .4 ? `spent most of his time ${ZONES[a.i][1]}.`
      : b.share > a.share * .8 ? `could not choose between ${NICE[a.i]} and ${NICE[b.i]}.`
      : [`loved ${NICE[a.i]}.`, `was most often ${ZONES[a.i][1]}.`, `had one favourite place: ${NICE[a.i]}.`][turn]);
    if (a.share > .4 || b.share <= a.share * .8) { if (b.share > .1) s += ` ${['He also liked', 'His second choice was', 'He also visited'][turn]} ${NICE[b.i]}.`; }
    if (rare.share < .03 && rare !== b) s += ` He did not visit ${NICE[rare.i]} much.`;
    return s + ` The camera found him ${seen}% of the time.`;
  }
  function snailStory(list, day) {
    if (!list || list.length < 2) return past ? '' : 'The snail is resting or hiding.';
    const px = crawled(list), from = zoneOf(list[0]), to = zoneOf(list[list.length - 1]), others = Object.entries(data.trips || {}).filter(([d]) => d !== day).map(([, v]) => v);
    let s = `The snail crawled ${length(px)}`;
    s += from === to ? `, and came back to where it started, ${SNAIL_AT[to]}.` : `. It started ${SNAIL_AT[from]} and ${past ? 'stopped' : 'is now'} ${SNAIL_AT[to]}.`;
    if (!past && Date.now() / 1000 - list[list.length - 1][0] > 3600) s = s.replace('is now', 'was last seen');
    if (others.length && px > Math.max(...others)) s += ' That is its longest trip so far!';
    return s;
  }
  function draw() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.when === when)));
    const d = (data && data[when]) || {}, cells = d.cells || [], total = cells.reduce((a, b) => a + b, 0);
    counts = cells; glow();
    const rows = ZONES.map((z, i) => {
      let n = 0; for (let r = z[4]; r < z[5]; r++) for (let c = z[2]; c < z[3]; c++) n += cells[r * COLS + c] || 0;
      return { i, name: z[0], n, share: total ? n / total : 0 };
    });
    if (total) rows.sort((a, b) => b.n - a.n);
    const pct = (s) => s && s < .01 ? 'under 1%' : Math.round(s * 100) + '%';
    if (data) { $('fish-days').classList.toggle('off', when !== 'today'); $('fish-days').nextElementSibling.classList.toggle('off', when !== 'today'); }
    if (data) $('snail-story').textContent = when === 'today' && !d.failed ? snailStory(past ? (loaded[past] || {}).snail : ofToday(data.snail), past || data.day) : '';
    if (data) $('say').textContent = total
      ? fishStory(rows, total, d.checks)
      : d.failed ? 'This day did not load. Please try again.' : when === 'today' && past ? 'Nobody saw him on this day.' : when === 'today' ? 'No sightings yet today. The map fills in while his light is on, from 7 am to 10 pm in Calgary.' : 'The map is new. It fills in while his light is on, from 7 am to 10 pm in Calgary.';
    const most = rows[0].share || 1;
    $('zones').replaceChildren(...rows.map((z) => {
      const li = document.createElement('li'), b = document.createElement('button'), a = document.createElement('span'), v = document.createElement('b');
      b.type = 'button'; b.dataset.z = z.i; a.textContent = z.name; b.append(a);
      if (total) { const bar = document.createElement('i'); v.textContent = pct(z.share); bar.style.width = z.share / most * 100 + '%'; bar.hidden = !z.n; b.append(v, bar); }
      b.addEventListener('pointerenter', () => ring(z.i)); b.addEventListener('focus', () => ring(z.i)); b.addEventListener('click', () => ring(z.i));
      li.append(b); return li;
    }));
    ring(picked);
  }
  // The snail: the words beside the 3D tank. The path itself is in the 3D tank.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let who = 'fish', oldPath = null;                  // oldPath: an older day of the snail that is shown, or null
  const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'} ago`;
  function snail(list, past) {
    show3d(list || []);
    if (!list || !list.length) { $('snail-say').textContent = past ? 'Nobody saw the snail on this day.' : 'Not found yet. The path starts when the snail crawls a little in front of the camera.'; return; }
    const min = Math.max(0, Math.round((Date.now() / 1000 - list[list.length - 1][0]) / 60)), ago = min < 2 ? 'just now' : min < 60 ? n(min, 'minute') : min < 1440 ? n(Math.round(min / 60), 'hour') : n(Math.round(min / 1440), 'day');
    const far = list.length > 1 ? `It crawled ${length(crawled(list))}.` : '';
    $('snail-say').textContent = past ? far || 'It was seen only one time.' : `Last seen ${ago}. ${far}`;
  }
  document.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => {
    who = b.dataset.who; document.querySelectorAll('[data-who]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-panel]').forEach((x) => { x.hidden = x.dataset.panel !== who; }); layers();
  }));
  // Picasso: the glow. The snail: the dots.
  function layers() {
    $('scale').style.visibility = who === 'fish' ? '' : 'hidden';
    if (tank3d) { if (who === 'fish' && moving3d) tank3d.stop(); tank3d.showPath(who === 'snail'); }
    views.find((b) => b.dataset.view === 'snail').hidden = who !== 'snail' || !path3d.length; glow();
  }
  // The tank in 3D. It loads only when somebody scrolls to it, and rests when it is out of sight.
  let tank3d = null, path3d = [], drawn3d = '', live3d = true;
  const views = [...document.querySelectorAll('[data-view]')];
  function show3d(list) {
    path3d = list; const now = JSON.stringify(list);
    $('play3d').hidden = !tank3d || list.length < 3; views.find((b) => b.dataset.view === 'snail').hidden = who !== 'snail' || !list.length;
    if (tank3d && now !== drawn3d && !(moving3d && live3d === !oldPath && live3d)) { drawn3d = now; live3d = !oldPath; tank3d.setPath(list); }
  }
  let moving3d = false;
  function where3d(place, time, moving) {
    if (moving !== moving3d) { moving3d = moving; $('play3d').textContent = moving ? 'Stop' : 'Play its path'; }
    const at = time ? new Date(time * 1000).toLocaleTimeString('en', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' }) : '';
    $('where3d').setAttribute('role', moving ? 'none' : 'status');
    $('where3d').textContent = !place ? '' : moving ? `At ${at}, it was ${place}.` : `The last place: ${place}, at ${at}.`;
  }
  async function open3d() {
    try {
      const { start: fillTank } = await import('/tank3d.js?v=21');
      tank3d = fillTank($('tank3d'), { onPlace: where3d, still: calm }); $('wait3d').remove(); setTimeout(() => { still3d.classList.add('gone'); setTimeout(() => still3d.remove(), 600); }, 500); show3d(path3d); layers();
    } catch (e) { still3d.remove(); $('wait3d').textContent = 'The 3D tank could not open in this browser.'; }
  }
  // Until the 3D is ready: a still picture of the same 3D tank (at night, Picasso is in bed).
  const hourNow = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Edmonton', hour: '2-digit', hourCycle: 'h23' }).format(new Date())), still3d = new Image();
  still3d.alt = ''; still3d.className = 'still3d'; still3d.src = `/photos/twin-${hourNow >= 22 || hourNow < 7 ? 'night' : 'day'}-square.webp?v=2`;
  $('stage3d').prepend(still3d);
  let asked3d = false;
  new IntersectionObserver((all) => { const e = all[all.length - 1]; if (e.isIntersecting && !asked3d) { asked3d = true; open3d(); } if (tank3d) tank3d.awake(e.isIntersecting); }, { rootMargin: '250px' }).observe($('stage3d'));
  const mark3d = (v) => views.forEach((b) => b.setAttribute('aria-pressed', String(b === v)));
  views.forEach((b) => b.addEventListener('click', () => { if (tank3d) { tank3d.look(b.dataset.view); mark3d(b); } }));
  $('tank3d').addEventListener('free', () => mark3d(null));
  $('play3d').addEventListener('click', () => tank3d && (moving3d ? tank3d.stop() : tank3d.play()));
  document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => { if (tank3d) { tank3d.zoom(Number(b.dataset.zoom)); mark3d(null); } }));
  // Two arrows to step through saved days. The first view is live: today, or the last 24 hours.
  const loaded = {};
  const oneDay = async (x) => { const d = await (await fetch('/api/tank?day=' + x)).json(); if (!d.ready) throw 0; return (loaded[x] = d); };
  const dayName = (x) => {
    const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
    return (x === y ? 'Yesterday, ' : '') + new Date(x + 'T12:00:00Z').toLocaleDateString('en', { timeZone: 'UTC', month: 'long', day: 'numeric', ...(x.slice(0, 4) === y.slice(0, 4) ? {} : { year: 'numeric' }) });
  };
  function stepper(id, liveName, list, show) {
    const box = $(id), [older, newer] = box.querySelectorAll('button'), label = box.querySelector('b'), days = [null, ...list.slice().reverse()];
    let at = 0, asked = 0;
    const draw = () => { label.textContent = days[at] ? dayName(days[at]) : liveName; older.disabled = at >= days.length - 1; newer.disabled = at === 0; };
    const go = async (step) => {
      at = Math.min(days.length - 1, Math.max(0, at + step)); draw();
      const mine = ++asked, x = days[at];
      if (!x) return show(null);
      try { const d = loaded[x] || await oneDay(x); if (mine === asked) show(x, d); } catch { if (mine === asked) show(x, null); }
    };
    older.onclick = () => go(1); newer.onclick = () => go(-1);
    box.hidden = false; box.nextElementSibling.hidden = days.length > 1; draw();
  }
  function setDays(d) {
    stepper('snail-days', 'Last 24 hours', (d.days || []).filter((x) => x !== d.day), (x, got) => {
      oldPath = x;
      if (!x) return snail(d.snail);
      snail(got ? got.snail : [], true);
      if (!got) $('snail-say').textContent = 'This day did not load. Please try again.';
    });
    stepper('fish-days', 'Today, ' + dayName(d.day), (d.fishDays || []).filter((x) => x !== d.day), (x, got) => { data.today = x ? (got ? got.fish : { failed: true }) : d.live; past = x; when = 'today'; draw(); });
  }
  $('zones').addEventListener('pointerleave', () => ring(-1));
  tabs.forEach((b) => b.addEventListener('click', () => { when = b.dataset.when; draw(); }));
  draw();
  const get = async () => { const d = await (await fetch('/api/tank', { cache: 'no-cache' })).json(); if (!d.ready) throw 0; d.live = d.today; return d; };
  function start(d) { data = d; past = oldPath = null; snail(d.snail); setDays(d); draw(); }
  get().then((d) => { if (!d.today.checks && d.all.checks) when = 'all'; start(d); })
    .catch(() => { $('say').textContent = 'The map did not load. Refresh the page to try again.'; });
  // Stay up to date by itself: every minute while the page is open, without disturbing what the visitor is doing.
  async function refresh() {
    if (document.hidden || !data) return;
    let d; try { d = await get(); } catch { return; }
    if (d.day !== data.day && !past && !oldPath && !moving3d) return start(d);
    const shown = data.today;
    Object.assign(data, d, past ? { today: shown } : {});
    if (!$('zones').contains(document.activeElement)) draw();
    if (!oldPath && !moving3d) snail(data.snail);
  }
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
})();

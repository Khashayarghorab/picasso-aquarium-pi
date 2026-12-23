// Draws the numbers, the daily bars, the visitor map and the lists from /api/visits.
(() => {
  const MAP = window.PICASSO_MAP;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const svg = $('map'), tabs = [...document.querySelectorAll('[data-range]')];
  let names = null;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* old browser: show codes */ }
  const nameOf = (c) => { if (c === 'XX') return 'Unknown place'; try { return (names && names.of(c)) || c; } catch { return c; } };
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.appendChild(n); return n;
  };

  svg.setAttribute('viewBox', '0 0 ' + MAP.w + ' ' + MAP.h);
  const land = {};
  for (const c in MAP.p) land[c] = el('path', { d: MAP.p[c] }, svg);
  const pins = el('g', {}, svg);
  let data = null, range = 'month';

  function draw() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.range === range)));
    if (!data) return;
    const rows = Object.entries(data[range] || {}).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((n, r) => n + r[1], 0), max = rows.length ? rows[0][1] : 1;
    const known = rows.filter((r) => r[0] !== 'XX').length;
    $('visits').textContent = total.toLocaleString('en') + (total === 1 ? ' visit' : ' visits');
    $('places').textContent = total ? 'from ' + known + (known === 1 ? ' country' : ' countries') : range === 'today' ? 'No visits yet today.' : 'No visits yet.';
    for (const c in land) land[c].setAttribute('class', (data[range] || {})[c] ? 'on' : '');
    pins.replaceChildren();
    rows.forEach(([c, n]) => {
      const at = MAP.c[c]; if (!at) return;
      const r = 5 + 9 * Math.sqrt(n / max);
      const g = el('g', {}, pins);
      el('title', {}, g).textContent = nameOf(c) + ': ' + n;
      el('circle', { class: 'halo', cx: at[0], cy: at[1], r: r * 2 }, g);
      el('circle', { class: 'pin', cx: at[0], cy: at[1], r }, g);
    });
    fill($('list'), rows.map(([c, n]) => [nameOf(c), n, n.toLocaleString('en')]));
  }

  // A list with a small bar under each row: [name, number for the bar, text]
  function fill(list, rows) {
    const top = Math.max(1, ...rows.map((r) => r[1]));
    list.replaceChildren();
    if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nothing counted yet.'; list.append(li); }
    rows.forEach(([label, n, text]) => {
      const li = document.createElement('li'), line = document.createElement('div');
      const name = document.createElement('span'), num = document.createElement('b'), bar = document.createElement('i');
      name.textContent = label; num.textContent = text; bar.style.width = (n / top * 100) + '%';
      line.append(name, num); li.append(line, bar); list.append(li);
    });
  }
  function shares(id, counts, labels) {
    const rows = Object.entries(counts || {}).filter((r) => labels[r[0]] && r[1] > 0).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((n, r) => n + r[1], 0);
    fill($(id), rows.map(([k, n]) => [labels[k], n, n.toLocaleString('en') + ' (' + Math.round(n / total * 100) + '%)']));
  }

  const time = (m) => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
  const count = (one, many) => (n) => n.toLocaleString('en') + ' ' + (n === 1 ? one : many);
  const SHOW = { visits: count('visit', 'visits'), focus: time, answers: count('answer', 'answers') };
  const dateOf = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const showTabs = [...document.querySelectorAll('[data-show]')];
  let show = 'visits';
  function drawDays() {
    showTabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === show)));
    if (!data) return;
    const values = data[show], top = Math.max(1, ...values), say = SHOW[show], box = $('bars');
    const readout = (value, when) => {
      const b = document.createElement('b'); b.textContent = value;
      $('readout').replaceChildren(b, ' ' + when);
    };
    const total = () => readout(say(values.reduce((a, b) => a + b, 0)), 'in the last 30 days');
    box.replaceChildren(...values.map((n, i) => {
      const col = document.createElement('span'), bar = document.createElement('i');
      bar.style.height = n ? Math.max(3, n / top * 100) + '%' : '0';
      const pick = () => { box.querySelector('.pick')?.classList.remove('pick'); col.classList.add('pick'); readout(say(n), 'on ' + dateOf(data.days[i])); };
      col.addEventListener('pointerenter', pick); col.addEventListener('click', pick);
      col.append(bar); return col;
    }));
    box.onpointerleave = (e) => { if (e.pointerType === 'mouse') { box.querySelector('.pick')?.classList.remove('pick'); total(); } };
    box.setAttribute('aria-label', 'One bar per day. ' + data.days.map((d, i) => values[i] ? dateOf(d) + ': ' + say(values[i]) : '').filter(Boolean).join(', '));
    $('d-first').textContent = dateOf(data.days[0]);
    total();
  }
  showTabs.forEach((b) => b.addEventListener('click', () => { show = b.dataset.show; drawDays(); }));

  function drawToday() {
    const last = (k) => data[k][data[k].length - 1] || 0;
    $('t-here').textContent = data.here.toLocaleString('en');
    $('t-visits').textContent = last('visits').toLocaleString('en');
    $('t-focus').textContent = time(last('focus'));
    $('t-snacks').textContent = last('snacks').toLocaleString('en');
    $('t-answers').textContent = last('answers').toLocaleString('en');
    shares('source', data.source, { direct: 'Opened the link directly', youtube: 'YouTube', search: 'Search (Google and others)', github: 'GitHub', kofi: 'Ko-fi', social: 'Social media', other: 'Other websites' });
    shares('device', data.device, { phone: 'Phone or tablet', computer: 'Computer' });
  }
  tabs.forEach((b) => b.addEventListener('click', () => { range = b.dataset.range; draw(); }));
  fetch('/api/visits').then((r) => r.json()).then((d) => {
    if (!d.ready) throw new Error('not ready');
    // Visits per day were added a few hours after counting began, so the first ones belong to that first day.
    const first = d.days.indexOf('2026-12-22');
    if (first >= 0) {
      const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
      d.visits[first] += Math.max(0, sum(d.all) - sum(d.visits));
    }
    if (first === d.days.length - 1) d.today = d.all; // on that first day, all visits are today's
    data = d; draw(); drawDays(); drawToday();
  }).catch(() => { const p = $('problem'); p.hidden = false; p.textContent = 'The numbers can’t load right now. Please try again later.';
    $('places').textContent = ''; $('readout').textContent = ''; });
})();

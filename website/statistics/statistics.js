// Draws the visitor map and the country list from /api/visits.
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
    $('places').textContent = total ? 'from ' + known + (known === 1 ? ' country' : ' countries') : 'Counting has just started.';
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
    const list = $('list'); list.replaceChildren();
    if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No visits counted yet.'; list.append(li); }
    rows.forEach(([c, n]) => {
      const li = document.createElement('li'), top = document.createElement('div');
      const name = document.createElement('span'), num = document.createElement('b'), bar = document.createElement('i');
      name.textContent = nameOf(c); num.textContent = n.toLocaleString('en'); bar.style.width = (n / max * 100) + '%';
      top.append(name, num); li.append(top, bar); list.append(li);
    });
  }
  tabs.forEach((b) => b.addEventListener('click', () => { range = b.dataset.range; draw(); }));
  fetch('/api/visits').then((r) => r.json()).then((d) => {
    if (!d.ready) throw new Error('not ready');
    data = d; draw();
  }).catch(() => { $('places').textContent = 'The numbers can’t load right now. Please try again later.'; });
})();

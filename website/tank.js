// Draws where Picasso spends his time. The Raspberry Pi sends counts for a 16 x 12 grid of the picture.
(() => {
  const COLS = 16, ROWS = 12, $ = (id) => document.getElementById(id);
  const tabs = [...document.querySelectorAll('[data-when]')];
  // Names for parts of the tank, as the live camera sees it.
  function spot(i) {
    const c = i % COLS, r = Math.floor(i / COLS);
    if (r < 3) return c < 6 ? 'Top left, by the surface' : c < 11 ? 'Top middle, by the surface' : 'Top right, by the surface';
    if (r < 7) return c < 6 ? 'By the small plants' : c < 8 ? 'Open water' : c < 13 ? 'In the big plant' : 'Far right side';
    return c < 3 ? 'Bottom left corner' : c < 7 ? 'By the driftwood' : c < 11 ? 'On the gravel' : 'By the cave';
  }
  let data = null, when = 'today';
  function draw() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.when === when)));
    if (!data) return;
    const d = data[when] || {}, cells = d.cells || [], total = cells.reduce((a, b) => a + b, 0), ctx = $('heat').getContext('2d');
    ctx.clearRect(0, 0, 640, 480);
    if (total) {
      const top = Math.max(...cells);
      ctx.globalCompositeOperation = 'lighter';
      cells.forEach((n, i) => {
        if (!n) return;
        const x = (i % COLS + .5) * 40, y = (Math.floor(i / COLS) + .5) * 40, s = Math.sqrt(n / top);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 52);
        g.addColorStop(0, `rgba(${Math.round(60 + 195 * s)},${Math.round(190 - 10 * s)},${Math.round(180 - 130 * s)},${.18 + .72 * s})`);
        g.addColorStop(1, 'rgba(60,150,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 52, y - 52, 104, 104);
      });
    }
    const by = {};
    cells.forEach((n, i) => { if (n) by[spot(i)] = (by[spot(i)] || 0) + n; });
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
    $('fav').textContent = rows.length ? rows[0][0] : 'Not seen yet';
    $('seen').textContent = d.checks ? Math.round(total / d.checks * 100) + '%' : '–';
    $('top').replaceChildren(...(rows.length ? rows.slice(0, 5).map(([n, v]) => {
      const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
      a.textContent = n; b.textContent = Math.round(v / total * 100) + '%'; li.append(a, b); return li;
    }) : [Object.assign(document.createElement('li'), { textContent: when === 'today' ? 'Nothing yet today. Come back later, or see All time.' : 'Picasso’s computer has not sent anything yet.' })]));
    $('heat').setAttribute('aria-label', rows.length ? 'Map of where Picasso was seen. Most often: ' + rows[0][0] : 'No sightings yet');
  }
  tabs.forEach((b) => b.addEventListener('click', () => { when = b.dataset.when; draw(); }));
  fetch('/api/tank').then((r) => r.json()).then((d) => { if (!d.ready) throw 0; data = d; draw(); })
    .catch(() => { $('fav').textContent = 'Can’t load right now'; });
})();

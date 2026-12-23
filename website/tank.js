// Draws where Picasso spends his time. The Raspberry Pi sends counts for a 16 x 12 grid of the picture.
(() => {
  const COLS = 16, ROWS = 12, $ = (id) => document.getElementById(id);
  const tabs = [...document.querySelectorAll('[data-when]')];
  // Parts of the tank, as the live camera sees it: name, how to say it, first column, end column, first row, end row.
  const ZONES = [
    ['Top left', 'near the top, on the left', 0, 6, 0, 3], ['Top middle', 'near the top, in the middle', 6, 11, 0, 3], ['Top right', 'near the top, on the right', 11, 16, 0, 3],
    ['Small plants', 'by the small plants', 0, 6, 3, 7], ['Open water', 'in the open water', 6, 8, 3, 7], ['Big plant', 'in the big plant', 8, 13, 3, 7], ['Right side', 'on the right side', 13, 16, 3, 7],
    ['Left corner', 'in the left corner', 0, 3, 7, 12], ['Driftwood', 'by the driftwood', 3, 7, 7, 12], ['Gravel', 'over the gravel', 7, 11, 7, 12], ['Cave', 'by the cave', 11, 16, 7, 12]];
  // Colours of the glow, taken from Picasso: blue scales to red fins.
  const RAMP = [[43, 63, 196], [122, 63, 224], [232, 65, 92], [255, 179, 92]];
  let data = null, when = 'today', picked = -1;
  function ring(i) {
    picked = i;
    const z = ZONES[i];
    $('ring').innerHTML = z ? `<rect x="${z[2] * 40 + 4}" y="${z[4] * 40 + 4}" width="${(z[3] - z[2]) * 40 - 8}" height="${(z[5] - z[4]) * 40 - 8}"/>` : '';
    document.querySelectorAll('.zones button').forEach((b) => b.classList.toggle('on', Number(b.dataset.z) === i));
  }
  function glow(cells) {
    const c = $('heat'), ctx = c.getContext('2d'), out = ctx.createImageData(320, 240), top = Math.max(...cells, 0);
    if (top) {
      // Spread each count softly over its neighbours, so the map looks like a cloud and not like squares.
      const R = 28, blob = new Float32Array(320 * 240);
      cells.forEach((n, i) => {
        if (!n) return;
        const x = (i % COLS + .5) * 20, y = (Math.floor(i / COLS) + .5) * 20, r = R * 2;
        for (let v = Math.max(0, y - r | 0); v < Math.min(240, y + r); v++) for (let u = Math.max(0, x - r | 0); u < Math.min(320, x + r); u++) blob[v * 320 + u] += n * Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (R * R * .6));
      });
      const max = blob.reduce((a, b) => Math.max(a, b), 0);
      blob.forEach((n, i) => {
        const s = Math.sqrt(n / max); if (s < .06) return;
        const p = Math.min(s * 3, 2.999), k = p | 0, f = p - k;
        for (let q = 0; q < 3; q++) out.data[i * 4 + q] = RAMP[k][q] + (RAMP[k + 1][q] - RAMP[k][q]) * f;
        out.data[i * 4 + 3] = Math.min(1, (s - .06) * 1.7) * 205;
      });
    }
    ctx.putImageData(out, 0, 0);
  }
  function draw() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.when === when)));
    const d = (data && data[when]) || {}, cells = d.cells || [], total = cells.reduce((a, b) => a + b, 0);
    glow(cells);
    const rows = ZONES.map((z, i) => {
      let n = 0; for (let r = z[4]; r < z[5]; r++) for (let c = z[2]; c < z[3]; c++) n += cells[r * COLS + c] || 0;
      return { i, name: z[0], n, share: total ? n / total : 0 };
    });
    if (total) rows.sort((a, b) => b.n - a.n);
    const pct = (s) => s && s < .01 ? 'under 1%' : Math.round(s * 100) + '%';
    if (data) $('say').textContent = total
      ? `${when === 'today' ? 'Today' : 'Since we started'}, he was most often ${ZONES[rows[0].i][1]}. The camera found him ${pct(Math.min(1, total / d.checks))} of the time.`
      : when === 'today' ? 'No sightings yet today. The map fills in while his light is on, from 7 am to 10 pm in Calgary.' : 'The map is new. It fills in while his light is on, from 7 am to 10 pm in Calgary.';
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
  // The snail: a dotted line for its last day, and a small picture where it was last seen.
  function snail(list) {
    if (!list || !list.length) return;
    const [t, x, y] = list[list.length - 1], min = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
    const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'} ago`;
    const ago = min < 2 ? 'just now' : min < 60 ? n(min, 'minute') : min < 1440 ? n(Math.round(min / 60), 'hour') : n(Math.round(min / 1440), 'day');
    const where = `${y < 160 ? 'near the top' : y < 300 ? 'in the middle' : 'near the bottom'}${x < 213 ? ', on the left' : x < 427 ? '' : ', on the right'}`;
    $('snail-say').textContent = `On the glass, ${where}. Last seen ${ago}.`;
    $('snail').innerHTML = `<polyline points="${list.map((p) => p[1] + ',' + p[2]).join(' ')}"/><g transform="translate(${x} ${y})"><circle class="spot" r="24"/><path class="body" d="M-14 9Q-15 5-10 5H8q2-1 2-6 0-4 3-4 4 0 4 5 0 9-8 9H-12Q-14 9-14 9Z"/><path class="body" d="M12-4l-1-6M15-4l3-5" fill="none"/><circle class="shell" cx="-2" cy="-1" r="8.5"/><path class="curl" d="M-2-1q3-2 3 1t-5 2-4-6 7-4 5 5"/></g>`;
  }
  $('zones').addEventListener('pointerleave', () => ring(-1));
  tabs.forEach((b) => b.addEventListener('click', () => { when = b.dataset.when; draw(); }));
  draw();
  fetch('/api/tank').then((r) => r.json()).then((d) => { if (!d.ready) throw 0; data = d; snail(d.snail); if (!d.today.checks && d.all.checks) when = 'all'; draw(); })
    .catch(() => { $('say').textContent = 'The map did not load. Refresh the page to try again.'; });
})();

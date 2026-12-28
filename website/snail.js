// The digital twin on the first page: the tank in 3D, with the path of the snail (last 24 hours) or, after a click, the places where Picasso was.
// Browsers that cannot show 3D keep the flat picture.
(() => {
  const $ = (id) => document.getElementById(id), line = $('snail-line'), now = $('snail-now'), where = $('snail-where'), btn = $('snail-go');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let list = [], playing = false, tank = null, flat = false, drawn = null, got = false;
  // Until the 3D is ready, index.html shows a still picture of the same 3D tank (at night, Picasso is in bed). The flat picture is only for browsers without 3D.
  const still3d = $('still3d');
  const ago = (t) => { const min = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)), h = Math.round(min / 60); return min < 2 ? 'just now' : min < 60 ? min + ' minutes ago' : h === 1 ? '1 hour ago' : h + ' hours ago'; };
  // ---- Picasso's spots: the same places and colours as on the Spots page (tank.js).
  const ZONES = [['Top left', 0, 6, 0, 3], ['Top middle', 6, 11, 0, 3], ['Top right', 11, 16, 0, 3], ['Small plants', 0, 6, 3, 7], ['Between the plants', 6, 8, 3, 7], ['Big plant', 8, 13, 3, 7], ['Right side', 13, 16, 3, 7], ['Left corner', 0, 3, 7, 12], ['Driftwood', 3, 7, 7, 12], ['Gravel', 7, 11, 7, 12], ['Cave', 11, 16, 7, 12]];
  let who = 'snail', cells = [], picked = -1;
  function layers() { if (!tank) return; if (who === 'fish' && playing) tank.stop(); tank.showPath(who === 'snail'); tank.setGlow(who === 'fish' ? cells : [], picked < 0 ? undefined : ZONES[picked].slice(1)); }
  function spots(d) {
    const sum = (c) => (c || []).reduce((a, b) => a + b, 0), today = sum(d.today?.cells) >= 150;      // too few this morning? then all days together
    cells = (today ? d.today.cells : d.all?.cells) || []; const all = sum(cells), box = $('twin-zones');
    $('twin-note').textContent = !all ? 'The camera has not seen Picasso yet.' : (today ? 'The glow shows where the camera saw him today.' : 'The glow shows where the camera saw him, all days together.') + ' His top 3:';
    const top = ZONES.map(([name, a, b, r, s], i) => [i, name, cells.reduce((n, v, k) => n + (k % 16 >= a && k % 16 < b && Math.floor(k / 16) >= r && Math.floor(k / 16) < s ? v : 0), 0) / (all || 1)]).filter((z) => z[2] > 0).sort((a, b) => b[2] - a[2]).slice(0, 3);
    if (picked >= 0 && !top.some((z) => z[0] === picked)) picked = -1;
    const old = document.activeElement?.dataset?.zone; box.textContent = '';
    for (const [i, name, part] of top) {
      const li = document.createElement('li'), b = document.createElement('button'), bar = document.createElement('i'), a = document.createElement('span'), p = document.createElement('b');
      b.type = 'button'; b.dataset.zone = i; b.setAttribute('aria-pressed', String(i === picked)); a.textContent = name; p.textContent = part < .01 ? 'under 1%' : Math.round(part * 100) + '%'; bar.style.width = Math.max(2, part / top[0][2] * 100) + '%';
      b.append(a, p, bar); b.addEventListener('click', () => { picked = picked === i ? -1 : i; box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.zone) === picked))); layers(); });
      li.append(b); box.append(li); if (old === String(i)) b.focus();
    }
    layers();
  }
  document.querySelectorAll('[data-twin]').forEach((b) => b.addEventListener('click', () => {
    who = b.dataset.twin; document.querySelectorAll('[data-twin]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-twin-panel]').forEach((x) => { x.hidden = x.dataset.twinPanel !== who; }); layers();
  }));
  // ---- 3D: it loads only when somebody scrolls near it, and rests when it is out of sight.
  function say(place, time, moving) {
    if (playing !== moving) btn.lastChild.textContent = moving ? 'Stop' : 'Play the snail’s path';
    playing = moving;
    btn.classList.toggle('stop', moving);
    where.textContent = !place ? 'The snail is resting or hiding now.' : moving ? `At ${clock(time)}, the snail was ${place}.` : `The snail was last seen ${place}, ${ago(time)}.`;
  }
  function show3d() {
    btn.hidden = list.length < 3; btn.style.display = btn.hidden ? 'none' : '';
    const now = JSON.stringify(list);
    if (tank && got && !playing && now !== drawn) { drawn = now; tank.setPath(list); }
    else if (tank && got && !playing && list.length) where.textContent = where.textContent.replace(/, [^,]*$/, `, ${ago(list[list.length - 1][0])}.`);
  }
  async function open3d() {
    const canvas = $('snail-3d');
    if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));      // the top of the page comes first
    if (!seen) await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2500 }) : setTimeout(r, 800)));
    try {
      const get = () => import('/tank3d.js?v=25'), { start } = await get().catch(() => new Promise((r) => setTimeout(r, 1500)).then(get));      // a second try, if the internet was slow
      canvas.hidden = false; tank = start(canvas, { onPlace: say, still: calm }); $('snail-flat').remove(); setTimeout(() => { still3d.classList.add('gone'); setTimeout(() => still3d.remove(), 600); }, 500); $('snail-zoom').hidden = false; show3d(); layers(); setTimeout(() => tank && tank.awake(seen), 1500);
      document.querySelectorAll('#snail-zoom button').forEach((b) => b.addEventListener('click', () => tank.zoom(Number(b.dataset.zoom))));
    } catch { tank = null; canvas.remove(); still3d.remove(); $('snail-flat').style.display = 'block'; flat = true; $('twin-who').hidden = true; document.querySelectorAll('[data-twin-panel]').forEach((x) => { x.hidden = x.dataset.twinPanel !== 'snail'; }); $('snail-title').textContent = 'Follow the snail'; $('snail-title').nextElementSibling.textContent = 'Picasso has a slow neighbour. This is where it crawled in the last 24 hours.'; if (list.length) draw(); }
  }
  let asked = false, seen = false;
  new IntersectionObserver((all) => { const e = all[all.length - 1]; if (e.isIntersecting && !asked) { asked = true; open3d(); } }, { rootMargin: '1500px' }).observe($('snail-map'));
  new IntersectionObserver((all) => { seen = all[all.length - 1].isIntersecting; if (tank) tank.awake(seen); }, { rootMargin: '100px' }).observe($('snail-map'));      // it moves only when somebody can see it
  // ---- the flat picture
  const put = (x, y) => now.setAttribute('transform', `translate(${x} ${y}) scale(1)`);
  const clock = (t) => new Date(t * 1000).toLocaleTimeString('en', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' });
  function rest() {
    const [t, x, y] = list[list.length - 1];
    where.textContent = `It is ${y < 160 ? 'near the top' : y < 300 ? 'in the middle' : 'near the bottom'}${x < 213 ? ', on the left' : x < 427 ? '' : ', on the right'}. Seen ${ago(t)}.`;
    put(x, y);
  }
  function draw() {
    const hidden = (a, b) => b[0] - a[0] > 600 && Math.hypot(b[1] - a[1], b[2] - a[2]) > 35;
    line.innerHTML = list.slice(1).map((p, i) => `<line x1="${list[i][1]}" y1="${list[i][2]}" x2="${p[1]}" y2="${p[2]}"${hidden(list[i], p) ? ' class="gap"' : ''} opacity="${(.3 + .7 * (i + 1) / (list.length - 1)).toFixed(2)}"/>`).join('');
    btn.hidden = list.length < 3; btn.style.display = btn.hidden ? 'none' : ''; rest();
  }
  async function load() {
    if (document.hidden || playing) return;
    try {
      const d = await (await fetch('/api/tank', { cache: 'no-cache' })).json(), day = Date.now() / 1000 - 86400;
      if (!d.ready || playing) return;
      list = (d.snail || []).filter((p) => p[0] > day);
      got = true;
      if (!flat) { show3d(); spots(d); } else if (list.length) draw();
    } catch {}
  }
  btn.addEventListener('click', () => {
    if (tank) return playing ? tank.stop() : tank.play();
    if (playing) return;
    if (!flat) return;
    playing = true;
    // Move by distance, not by point: then a far point is reached in a straight, calm line and not in a jump.
    const sum = [0]; list.slice(1).forEach((p, j) => sum.push(sum[j] + Math.max(3, Math.hypot(p[1] - list[j][1], p[2] - list[j][2]))));
    const lines = [...line.children], ms = calm ? 0 : Math.max(5000, Math.min(75000, sum[sum.length - 1] / .06)), begin = performance.now();
    (function step(t) {
      const f = ms ? Math.min(1, Math.max(0, t - begin) / ms) : 1, at = f * sum[sum.length - 1], next = sum.findIndex((v) => v > at), i = next < 0 ? list.length - 2 : next - 1, k = (at - sum[i]) / (sum[i + 1] - sum[i]), p = list[i], q = list[i + 1];
      put(p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
      lines.forEach((l, j) => { l.style.visibility = j < i || f === 1 ? '' : 'hidden'; });
      where.textContent = 'At ' + clock(p[0] + (q[0] - p[0]) * k);
      if (f < 1) requestAnimationFrame(step); else { playing = false; rest(); }
    })(begin);
  });
  load(); setInterval(load, 60000); document.addEventListener('visibilitychange', load);
})();

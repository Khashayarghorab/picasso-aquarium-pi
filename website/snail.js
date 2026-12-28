// "Follow the snail" on the first page: the tank in 3D, with the path of the last 24 hours.
// Browsers that cannot show 3D keep the flat picture.
(() => {
  const $ = (id) => document.getElementById(id), line = $('snail-line'), now = $('snail-now'), where = $('snail-where'), btn = $('snail-go');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let list = [], playing = false, tank = null, flat = false, drawn = null, got = false;
  // Until the 3D is ready: a still picture of the same 3D tank (at night, Picasso is in bed).
  const hourNow = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Edmonton', hour: '2-digit', hourCycle: 'h23' }).format(new Date())), still3d = new Image();
  still3d.alt = ''; still3d.className = 'still3d'; still3d.src = `/photos/twin-${hourNow >= 22 || hourNow < 7 ? 'night' : 'day'}${innerWidth <= 820 ? '-square' : ''}.webp?v=2`;
  $('snail-flat').style.display = 'none'; $('snail-map').prepend(still3d);
  const ago = (t) => { const min = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)), h = Math.round(min / 60); return min < 2 ? 'just now' : min < 60 ? min + ' minutes ago' : h === 1 ? '1 hour ago' : h + ' hours ago'; };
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
    try {
      const { start } = await import('/tank3d.js?v=22');
      canvas.hidden = false; tank = start(canvas, { onPlace: say, still: calm }); $('snail-flat').remove(); setTimeout(() => { still3d.classList.add('gone'); setTimeout(() => still3d.remove(), 600); }, 500); $('snail-zoom').hidden = false; show3d();
      document.querySelectorAll('#snail-zoom button').forEach((b) => b.addEventListener('click', () => tank.zoom(Number(b.dataset.zoom))));
    } catch { tank = null; canvas.remove(); still3d.remove(); $('snail-flat').style.display = ''; flat = true; $('snail-title').textContent = 'Follow the snail'; $('snail-title').nextElementSibling.textContent = 'Picasso has a slow neighbour. This is where it crawled in the last 24 hours.'; if (list.length) draw(); }
  }
  let asked = false;
  new IntersectionObserver((all) => { const e = all[all.length - 1]; if (e.isIntersecting && !asked) { asked = true; open3d(); } if (tank) tank.awake(e.isIntersecting); }, { rootMargin: '200px' }).observe($('snail-map'));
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
      if (!flat) show3d(); else if (list.length) draw();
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

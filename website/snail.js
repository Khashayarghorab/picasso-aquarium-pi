// "Follow the snail" on the first page: the path of the last 24 hours. Hidden when nobody saw the snail.
(() => {
  const $ = (id) => document.getElementById(id), box = $('snail-box'), line = $('snail-line'), now = $('snail-now'), where = $('snail-where'), btn = $('snail-go');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let list = [], playing = false;
  const put = (x, y) => now.setAttribute('transform', `translate(${x} ${y}) scale(1)`);
  const clock = (t) => new Date(t * 1000).toLocaleTimeString('en', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' });
  function rest() {
    const [t, x, y] = list[list.length - 1], min = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)), h = Math.round(min / 60);
    const ago = min < 2 ? 'just now' : min < 60 ? min + ' minutes ago' : h === 1 ? '1 hour ago' : h + ' hours ago';
    where.textContent = `It is ${y < 160 ? 'near the top' : y < 300 ? 'in the middle' : 'near the bottom'}${x < 213 ? ', on the left' : x < 427 ? '' : ', on the right'}. Seen ${ago}.`;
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
      box.hidden = !list.length;
      if (list.length) draw();
    } catch {}
  }
  btn.addEventListener('click', () => {
    if (playing) return;
    playing = true;
    // Move by distance, not by point: then a far point is reached in a straight, calm line and not in a jump.
    const sum = [0]; list.slice(1).forEach((p, j) => sum.push(sum[j] + Math.max(3, Math.hypot(p[1] - list[j][1], p[2] - list[j][2]))));
    const lines = [...line.children], ms = calm ? 0 : Math.min(12000, 2500 + list.length * 100), begin = performance.now();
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

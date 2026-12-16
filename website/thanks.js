// "Thank you, friends of Picasso": the latest gifts from Ko-fi.
// Shows first names only for people who chose to be public; everyone else is "Someone kind".
(() => {
  const box = document.getElementById('thanks');
  if (!box) return;
  const EMOJI = { hammock: '🍃', food: '🍤', floaters: '🪷', cave: '🪨', treats: '🦐', mount: '📷',
    cooling: '🌀', domain: '🌐', plants: '🌿', filter: '💧', heater: '🔥', camera: '🎥' };
  const names = {};
  try { (typeof WISHLIST !== 'undefined' ? WISHLIST : []).forEach((w) => { names[w.id] = w.name; }); } catch (e) {}

  function ago(t) {
    const d = Math.floor((Date.now() - t) / 86400000);
    if (d < 1) return 'today';
    if (d === 1) return 'yesterday';
    if (d < 7) return d + ' days ago';
    if (d < 14) return 'last week';
    if (d < 31) return Math.floor(d / 7) + ' weeks ago';
    return 'a while ago';
  }

  function render(list) {
    const ul = box.querySelector('ul');
    ul.textContent = '';
    list.forEach((e, i) => {
      const li = document.createElement('li');
      const av = document.createElement('i'); av.className = 'av'; av.textContent = EMOJI[e.w] || '💙';
      const b = document.createElement('b'); b.textContent = e.n || 'Someone kind';
      const sp = document.createElement('span'); sp.textContent = (names[e.w] || 'A gift') + ' · ' + ago(e.t);
      li.append(av, b, sp);
      if (i === 0 && Date.now() - e.t < 3 * 86400000) {
        const n = document.createElement('i'); n.className = 'new'; n.textContent = 'NEW'; li.append(n);
      }
      ul.append(li);
    });
    box.hidden = list.length === 0;
  }

  fetch('/api/thanks').then((r) => r.json()).then((d) => render(Array.isArray(d.thanks) ? d.thanks : [])).catch(() => {});
})();

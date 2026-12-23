// Opens a photo full screen. Arrow keys or a swipe move, Esc closes.
(() => {
  const shots = [...document.querySelectorAll('.shot')], box = document.getElementById('viewer'), $ = (id) => document.getElementById(id);
  let at = 0, startX = null;
  const thumbs = shots.map((s, i) => {
    const b = document.createElement('button'), im = document.createElement('img');
    b.type = 'button'; b.setAttribute('aria-label', s.dataset.cap); im.src = s.dataset.full; im.alt = ''; b.append(im); b.onclick = () => show(i);
    return b;
  });
  $('strip').append(...thumbs);
  function show(i) {
    at = (i + shots.length) % shots.length;
    $('big').src = shots[at].dataset.full; $('big').alt = shots[at].querySelector('img').alt;
    $('cap').textContent = shots[at].dataset.cap; $('count').textContent = `${at + 1} of ${shots.length}`;
    thumbs.forEach((t, n) => n === at ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current'));
  }
  shots.forEach((b, i) => b.addEventListener('click', () => { show(i); box.showModal(); }));
  $('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1); $('shut').onclick = () => box.close();
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
  box.addEventListener('pointerdown', (e) => { startX = e.target.closest('button') ? null : e.clientX; });
  box.addEventListener('pointerup', (e) => { if (startX !== null && Math.abs(e.clientX - startX) > 50) show(at + (e.clientX < startX ? 1 : -1)); startX = null; });
})();

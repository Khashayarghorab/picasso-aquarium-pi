// Opens a gallery photo bigger. Arrow keys move, Esc closes.
(() => {
  const shots = [...document.querySelectorAll('.shot')], box = document.getElementById('viewer');
  let at = 0;
  const show = (i) => {
    at = (i + shots.length) % shots.length;
    const img = shots[at].querySelector('img'), big = document.getElementById('big');
    big.src = shots[at].dataset.full; big.alt = img.alt;
    document.getElementById('cap').textContent = shots[at].querySelector('span').textContent;
  };
  shots.forEach((b, i) => b.addEventListener('click', () => { show(i); box.showModal(); }));
  document.getElementById('prev').onclick = () => show(at - 1);
  document.getElementById('next').onclick = () => show(at + 1);
  document.getElementById('shut').onclick = () => box.close();
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
})();

// The page menu on small screens.
(() => {
  document.documentElement.classList.add('js');
  const b = document.querySelector('.open-pages'), nav = document.getElementById('pages');
  const set = (on) => { nav.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Close' : 'Menu'; };
  b.addEventListener('click', () => set(!nav.classList.contains('open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); b.focus(); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('.bar-top')) set(false); });
})();

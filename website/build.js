// Copy buttons, and ticks that stay on this device.
(() => {
  const ticks = [...document.querySelectorAll('.tick input')], KEY = 'fishcam-steps';
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  const show = () => {
    const n = ticks.filter((t) => t.checked).length;
    ticks.forEach((t) => t.closest('li').classList.toggle('done', t.checked));
    document.getElementById('prog').style.setProperty('--p', n / ticks.length * 100 + '%');
    document.getElementById('done').textContent = n === ticks.length ? 'All done. Say hi to your fish!' : `${n} of ${ticks.length} done`;
  };
  ticks.forEach((t, i) => { t.checked = saved.includes(i); t.addEventListener('change', () => { try { localStorage.setItem(KEY, JSON.stringify(ticks.flatMap((x, n) => x.checked ? [n] : []))); } catch {} show(); }); });
  show();
  document.querySelectorAll('.code button').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.parentElement.querySelector('pre').textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 1800);
  }));
})();

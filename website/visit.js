// Counts this visit once a day for the /statistics page. The server keeps only counts: country, phone or computer, and which kind of site it came from.
(() => {
  const day = new Date().toDateString();
  try { if (localStorage.getItem('picasso-visit') === day) return; } catch { /* no storage: the server still counts once a day */ }
  let from = '';
  try { from = new URL(document.referrer).hostname; } catch { /* opened directly */ }
  fetch('/api/visits', { method: 'POST', body: JSON.stringify({ from: from.slice(0, 100) }) })
    .then((r) => { if (r.ok) { try { localStorage.setItem('picasso-visit', day); } catch { /* fine */ } } })
    .catch(() => {});
})();

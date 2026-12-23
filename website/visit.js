// Counts this visit once a day for the /statistics page. Only the country is counted, on the server.
(() => {
  const day = new Date().toDateString();
  try { if (localStorage.getItem('picasso-visit') === day) return; } catch { /* no storage: the server still counts once a day */ }
  fetch('/api/visits', { method: 'POST' })
    .then((r) => { if (r.ok) { try { localStorage.setItem('picasso-visit', day); } catch { /* fine */ } } })
    .catch(() => {});
})();

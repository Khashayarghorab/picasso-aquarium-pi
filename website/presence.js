// "You and 3 others are here with Picasso" (next to the focus timer) — shown only when 2 or more people are on the page.
// Each open tab (also one in the background while you work) sends a random id every 30 seconds.
// No names or personal data.
(() => {
  const box = document.getElementById('here-now');
  const text = document.getElementById('here-text');
  if (!box || !text || location.protocol === 'file:') return;

  let id;
  try { id = sessionStorage.getItem('picasso-here-id'); } catch {}
  if (!id || !/^[a-z0-9]{12,32}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
    try { sessionStorage.setItem('picasso-here-id', id); } catch {}
  }

  function show(here) {
    const others = here - 1;
    if (others < 1) { box.hidden = true; return; }
    text.textContent = others === 1
      ? 'You and 1 other person are here with Picasso'
      : `You and ${others} others are here with Picasso`;
    box.hidden = false;
  }

  async function ping() {
    try {
      const r = await fetch('/api/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (r.ok) show((await r.json()).here || 0);
    } catch {}
  }

  // check the count often while you look at the page, so new people show up fast
  async function check() {
    if (document.hidden) return;
    try {
      const r = await fetch('/api/presence', { cache: 'no-store' });
      if (r.ok) show((await r.json()).here || 0);
    } catch {}
  }

  ping();
  setInterval(ping, 30000);   // "I'm still here" (also from background tabs)
  setInterval(check, 10000);  // refresh the number
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
  addEventListener('pagehide', () => {
    try { navigator.sendBeacon('/api/presence', JSON.stringify({ id, leave: true })); } catch {}
  });
})();

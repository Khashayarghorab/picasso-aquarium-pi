// ===== Wishlist: edit your items here =====
// id     = short name (keep it the same as in middleware.js so Ko-fi gifts are counted)
// goal   = full price in Canadian dollars
// raised = money Picasso's owner already put in, outside Ko-fi (Ko-fi gifts are added on top automatically)
// kofi   = this wish's item in your Ko-fi shop (minimum CA$5, pay what you want)
const CATEGORIES = [
  { id: 'comfort', name: 'Comfort & food' },
  { id: 'plants', name: 'Plants & decor' },
  { id: 'home', name: 'Warm, clean water' },
  { id: 'cam', name: 'Picasso online' }
];
const K = 'https://ko-fi.com/s/';   // Ko-fi shop item links
const WISHLIST = [
  { id: 'hammock', cat: 'comfort', icon: 'hammock', name: 'Betta leaf hammock', why: 'A leaf near the surface. Bettas love to lounge on it.', goal: 10, kofi: K + '106e594243' },
  { id: 'food', cat: 'comfort', icon: 'food', name: 'Quality betta food', why: 'Good pellets for everyday meals, for a month or two.', goal: 12, kofi: K + '41cf37109c' },
  { id: 'floaters', cat: 'plants', icon: 'lily', name: 'Floating plants', why: 'Soft shade on the surface. Bettas love resting under them.', goal: 15, kofi: K + '0e79040ab1' },
  { id: 'cave', cat: 'plants', icon: 'home', name: 'A cozy cave', why: 'A safe place where Picasso can rest and feel at home.', goal: 15, raised: 15, kofi: K + 'e200274662' },
  { id: 'treats', cat: 'comfort', icon: 'shrimp', name: 'Frozen treats', why: 'Bloodworms and brine shrimp for special days.', goal: 15, kofi: K + 'beae871325' },
  { id: 'mount', cat: 'cam', icon: 'mount', name: 'Camera stand', why: 'A steady stand and longer cable, for a better view into the tank.', goal: 15, raised: 15, kofi: K + 'b1a7e9f2c6' },
  { id: 'cooling', cat: 'cam', icon: 'fan', name: 'Pi cooling case', why: 'Keeps the Raspberry Pi cool so the live stream can run all day.', goal: 20, kofi: K + '10df9f8ed3' },
  { id: 'domain', cat: 'cam', icon: 'globe', name: 'Picasso’s own web address', why: 'A short, easy address for this page, for one year.', goal: 20, kofi: K + 'bd84d62c22' },
  { id: 'plants', cat: 'plants', icon: 'leaf', name: 'Live plants', why: 'Fresh fish-safe plants for a greener, calmer home.', goal: 25, raised: 10, kofi: K + '48f0feb43d' },
  { id: 'filter', cat: 'home', icon: 'filter', name: 'Gentle sponge filter', why: 'Clean water with a soft flow, so Picasso’s long fins don’t get pushed around.', goal: 30, kofi: K + '69ec44e702' },
  { id: 'heater', cat: 'home', icon: 'thermo', name: 'Adjustable heater', why: 'Keeps the water warm and steady, just how bettas like it.', goal: 35, kofi: K + '9add3159fd' },
  { id: 'camera', cat: 'cam', icon: 'camera', name: 'A better Pi camera', why: 'A sharper Raspberry Pi camera with autofocus, so you can see Picasso’s fins up close.', goal: 50, raised: 10, kofi: K + '0ed7a61b98' }
].sort((a, b) => a.goal - b.goal);   // cheapest first


// Payment links. Leave PAYPAL_ME empty to hide the PayPal button.
// Example: 'https://www.paypal.me/yourname'
const KOFI_URL = 'https://ko-fi.com/picassosaquarium';
const PAYPAL_ME = '';
// ==========================================

(() => {
  const icons = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>',
    leaf2: '<path d="M12 3c5 4 6 10 0 18-6-8-5-14 0-18z"/><path d="M12 7v14"/>',
    lily: '<path d="M3 15c3-1 6-1 9 0s6 1 9 0"/><path d="M8 13a4 4 0 0 1 8 0"/><path d="M12 9V6"/>',
    home: '<path d="M4 20v-8a8 8 0 0 1 16 0v8z"/><path d="M9.5 20v-4a2.5 2.5 0 0 1 5 0v4"/>',
    hammock: '<path d="M4 9c4 6 12 6 16 0"/><path d="M12 13v8M4 9V5M20 9V5"/>',
    log: '<rect x="3" y="9" width="18" height="7" rx="3.5"/><ellipse cx="18" cy="12.5" rx="1.5" ry="2.5"/>',
    drop: '<path d="M12 3c3.5 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.5 6-11z"/>',
    bottle: '<path d="M10 3h4v3l2 3v11H8V9l2-3z"/><path d="M8 13h8"/>',
    thermo: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
    filter: '<rect x="7" y="4" width="10" height="16" rx="3"/><path d="M7 9h10M7 14h10"/>',
    lamp: '<path d="M3 8h18l-2 4H5z"/><path d="M8 15l-1 3M12 15v3M16 15l1 3"/>',
    tank: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10c3-1.5 6 1.5 9 0s6-1.5 9 0"/>',
    wood: '<path d="M3 17c4-1 6-6 10-7s6 1 8-2"/><path d="M9 13l-2-4M15 10l1-4"/>',
    sand: '<path d="M3 17c3-2 6-2 9 0s6 2 9 0"/><circle cx="8" cy="12" r="1.6"/><circle cx="14" cy="11" r="2.2"/><circle cx="18" cy="13" r="1.2"/>',
    food: '<circle cx="8" cy="9" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="11" cy="15" r="2"/><circle cx="17" cy="15" r="2"/>',
    shrimp: '<path d="M19 7c-6-2-13 1-13 7 0 3 2 5 5 5"/><path d="M9 10c1 2 1 4 0 6M13 9c1 2 1 4 0 6"/><path d="M19 7l2-3M19 7l3 1"/>',
    fan: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5"/><path d="M12 10.5C11 7 12 5 14 5c1.5 2-.5 4.5-2 5.5M13.3 12.8c3.5.8 4.8 2.7 3.7 4.5-2.4.2-3.4-2.8-3.7-4.5M10.7 12.8c-2.5 2.6-4.8 2.8-5.8.9 1-2.2 4.1-1.8 5.8-.9"/>',
    mount: '<rect x="7" y="3" width="10" height="7" rx="2"/><circle cx="12" cy="6.5" r="1.8"/><path d="M12 10v6M7 21l5-5 5 5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  const svg = (name) => '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const money = (n) => 'CA$' + (Math.round(n * 100) / 100);

  const grid = document.getElementById('wish-grid');
  const chips = document.getElementById('wish-filters');
  const totals = document.getElementById('wish-total');

  let filter = 'all';
  const extra = {};   // gifts counted automatically from Ko-fi
  const raisedOf = (i) => (i.raised || 0) + (extra[i.id] || 0);

  // Filter chips
  [{ id: 'all', name: 'All' }].concat(CATEGORIES).forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = c.name; b.dataset.cat = c.id;
    b.setAttribute('aria-pressed', String(c.id === 'all'));
    b.addEventListener('click', () => {
      filter = c.id;
      chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      render();
    });
    chips.appendChild(b);
  });

  function renderTotals() {
    const goal = WISHLIST.reduce((a, i) => a + i.goal, 0);
    const got = WISHLIST.reduce((a, i) => a + Math.min(raisedOf(i), i.goal), 0);
    const funded = WISHLIST.filter((i) => raisedOf(i) >= i.goal).length;
    totals.innerHTML = (got > 0
        ? '<span><strong>' + money(got) + '</strong> raised of ' + money(goal) + '</span><span>' + funded + ' of ' + WISHLIST.length + ' wishes funded</span>'
        : '<span><strong>' + WISHLIST.length + ' wishes</strong> · ' + money(goal) + ' in total</span><span>Be the first to help!</span>') +
      '<span class="bar" aria-hidden="true"><i style="width:' + (goal ? (got / goal) * 100 : 0) + '%"></i></span>';
  }

  function render() {
    grid.innerHTML = '';
    WISHLIST.filter((i) => filter === 'all' || i.cat === filter).forEach((item) => {
      const raised = raisedOf(item);
      const left = Math.max(0, item.goal - raised);
      const done = left === 0;
      const b = document.createElement(done ? 'div' : 'a');
      b.className = 'wish-card' + (done ? ' funded' : '');
      if (!done) {
        b.href = item.kofi || KOFI_URL;
        b.target = '_blank';
        b.rel = 'noopener noreferrer';
        b.setAttribute('aria-label', item.name + ', give on Ko-fi (opens a new tab)');
      }
      const pct = Math.min(100, (raised / item.goal) * 100);
      b.innerHTML = '<span class="wish-icon">' + svg(done ? 'check' : item.icon) + '</span>' +
        '<span class="wish-text"><strong></strong><span class="wish-why"></span></span>' +
        '<span class="wish-foot">' +
          (done ? '<span class="wish-price">Funded. Thank you!</span>'
                : raised > 0 ? '<span class="wish-price">' + money(left) + ' to go</span><span class="wish-of">' + money(raised) + ' of ' + money(item.goal) + '</span>'
                : '<span class="wish-price">' + money(item.goal) + '</span><span class="wish-of">Goal</span>') +
          '<span class="bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
          (done ? '' : '<span class="wish-give">Give from CA$5 ↗</span>') +
        '</span>';
      b.querySelector('strong').textContent = item.name;
      b.querySelector('.wish-why').textContent = item.why;
      grid.appendChild(b);
    });
    renderTotals();
  }

  render();

  // Live totals from Ko-fi (if the server part is set up)
  fetch('/api/totals', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data || typeof data.totals !== 'object') return;
      WISHLIST.forEach((i) => {
        const v = Number(data.totals[i.id]);
        if (Number.isFinite(v) && v > 0) extra[i.id] = v;
      });
      render();
    })
    .catch(() => {});
})();

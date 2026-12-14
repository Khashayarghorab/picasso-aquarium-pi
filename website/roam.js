// One cartoon Picasso who swims slowly around the page.
// In focus mode he stays on the screen, behind the video.
(() => {
  // From December 1 to January 6 Picasso wears his Christmas hat and scarf.
  const now0 = new Date(), m = now0.getMonth(), dd = now0.getDate();
  const xmas = m === 11 || (m === 0 && dd <= 6);
  const fish = document.createElement('div');
  fish.className = 'roam-fish';
  fish.setAttribute('aria-hidden', 'true');
  const pic = document.createElement('img');
  pic.src = xmas ? 'picasso-xmas.svg' : 'picasso-swim.svg';
  pic.alt = '';
  pic.className = 'roam-fish-img';
  fish.appendChild(pic);
  const main = document.querySelector('main');
  main.parentNode.insertBefore(fish, main); // behind the page content

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inFocus = () => document.body.classList.contains('focus-mode');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // the area he may swim in: the whole page, or just the aquarium window
  function area() {
    const s = innerWidth < 680 ? 70 : 110;
    if (inFocus()) {
      // focus mode: swim around the screen, behind the video and the panels
      return { s, x0: 10, y0: 10, x1: innerWidth - s - 10, y1: innerHeight - s - 10 };
    }
    return {
      s, x0: 10, y0: 70,
      x1: document.documentElement.clientWidth - s - 10,
      y1: document.documentElement.scrollHeight - s - 40,
    };
  }

  let a = area();
  // start at a random spot
  let x = a.x0 + Math.random() * Math.max(1, a.x1 - a.x0);
  let y = a.y0 + 20 + Math.random() * Math.max(1, a.y1 - a.y0 - 20);
  let tx = x, ty = y, face = 1, tilt = 0, rest = 0, last = 0, t = 0;
  let flee = 0; // seconds left of running away

  function pickTarget() {
    a = area();
    const rx = Math.min(1100, a.x1 - a.x0), ry = Math.min(800, a.y1 - a.y0);
    tx = clamp(x + (Math.random() - 0.5) * rx, a.x0, a.x1);
    ty = clamp(y + (Math.random() - 0.5) * ry, a.y0, a.y1);
  }

  function draw() {
    const bob = still ? 0 : Math.sin(t * 1.6) * 4;
    fish.style.width = a.s + 'px';
    fish.style.transform =
      `translate(${x}px, ${y + bob}px) rotate(${tilt}deg) scaleX(${face})`;
  }

  // in focus mode he stays on the screen; outside it he swims around the page
  let wasFocus = false;
  function placeForMode() {
    wasFocus = inFocus();
    fish.classList.toggle('in-focus', wasFocus);
    a = area();
    x = a.x0 + Math.random() * Math.max(1, a.x1 - a.x0);
    y = a.y0 + Math.random() * Math.max(1, a.y1 - a.y0);
    rest = 0; flee = 0; pickTarget(); draw();
  }
  new MutationObserver(() => {
    if (inFocus() !== wasFocus) placeForMode();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now; t += dt;
    if (flee > 0) flee -= dt;
    if (rest > 0) {
      rest -= dt;
      tilt *= 0.95;
    } else {
      const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
      if (d < 4) {
        // when he stops, he often does a little dance
        rest = flee > 0 ? 0.6 : (Math.random() < 0.7 ? 2 + Math.random() * 2.5 : 0);
        flee = 0;
        pickTarget();
      } else {
        const max = inFocus() ? 45 : 60;
        let speed = Math.min(max, 18 + d * 0.25); // px per second, slows near target
        if (flee > 0) speed = Math.max(speed, 140 + 380 * Math.min(1, flee)); // dart away
        x += (dx / d) * speed * dt;
        y += (dy / d) * speed * dt;
        if (Math.abs(dx) > 20) face = dx > 0 ? 1 : -1;
        const want = Math.max(-14, Math.min(14, (dy / d) * 18)) * face;
        tilt += (want - tilt) * 0.04;
      }
    }
    fish.classList.toggle('dancing', rest > 0.3 && flee <= 0);
    // never leave the area, even if the window changes size
    x = clamp(x, a.x0, a.x1); y = clamp(y, a.y0, a.y1);
    draw();
    if (!document.hidden) requestAnimationFrame(step);
  }

  // move the mouse over Picasso (or tap him on a phone) and he darts away
  function scare(e) {
    if (still || flee > 0.4) return; // already running
    if (e.target.closest && e.target.closest('a,button,input,select,textarea,label,[role="slider"]')) return;
    if (e.target.closest('a,button,input,select,textarea,label,[role="slider"]')) return;
    const r = fish.getBoundingClientRect();
    const pad = r.width * 0.12; // a slightly forgiving hit box
    if (e.clientX < r.left - pad || e.clientX > r.right + pad ||
        e.clientY < r.top - pad || e.clientY > r.bottom + pad) return;
    a = area();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let ux = cx - e.clientX, uy = cy - e.clientY;
    if (Math.hypot(ux, uy) < 5) { ux = Math.random() - 0.5; uy = Math.random() - 0.5; }
    const n = Math.hypot(ux, uy); ux /= n; uy /= n;
    const far = 420 + Math.random() * 160;
    tx = clamp(x + ux * far, a.x0, a.x1);
    ty = clamp(y + uy * far * 0.7, a.y0, a.y1);
    // stuck against an edge? run along the other way
    if (Math.hypot(tx - x, ty - y) < far * 0.4) {
      tx = clamp(x - ux * far, a.x0, a.x1);
      ty = clamp(y + (Math.random() - 0.5) * far, a.y0, a.y1);
    }
    face = tx > x ? 1 : -1; // turn around at once
    rest = 0; flee = 1.2;
  }
  document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') scare(e); }, { passive: true });
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') scare(e); }, { passive: true });

  addEventListener('resize', () => { a = area(); pickTarget(); draw(); });

  if (still) { x = a.x1 - 20; y = a.y0 + 90; draw(); return; }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); requestAnimationFrame(step); }
  });
  pickTarget();
  requestAnimationFrame(step);
})();

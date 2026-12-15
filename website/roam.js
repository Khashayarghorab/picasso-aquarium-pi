// One cartoon Picasso who swims slowly around the page.
// In focus mode he stays on the screen, behind the video.
(() => {
  const fish = document.createElement('img');
  fish.src = 'picasso-swim.svg';
  fish.alt = '';
  fish.className = 'roam-fish';
  fish.setAttribute('aria-hidden', 'true');
  const main = document.querySelector('main');
  main.parentNode.insertBefore(fish, main); // behind the page content

  // "Reduce motion" on: he still swims, but slowly, and he does not dart away.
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
  let food = null; // a pretend snack he is swimming to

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
      if (d < 4 && food) {
        const f = food; food = null;
        rest = 1.8; f.done();
        setTimeout(() => fish.classList.remove('feeding'), 1700); // stay in front while he chews
      } else if (d < 4) {
        rest = flee > 0 ? 0.6 : (Math.random() < 0.5 ? 1 + Math.random() * 3 : 0);
        flee = 0;
        pickTarget();
      } else {
        const max = inFocus() ? 45 : 60;
        let speed = Math.min(max, 18 + d * 0.25); // px per second, slows near target
        if (flee > 0) speed = Math.max(speed, 140 + 380 * Math.min(1, flee)); // dart away
        if (food) speed = Math.max(140, Math.min(320, d * 0.9)); // hurry to the snack
        if (document.body.classList.contains('night') && !food && flee <= 0) speed *= 0.6; // sleepy at night
        if (still && !food) speed *= 0.5; // gentle when the device asks for less motion
        x += (dx / d) * speed * dt;
        y += (dy / d) * speed * dt;
        if (Math.abs(dx) > 20) face = dx > 0 ? 1 : -1;
        const want = Math.max(-14, Math.min(14, (dy / d) * 18)) * face;
        tilt += (want - tilt) * 0.04;
      }
    }
    // never leave the area, even if the window changes size
    x = clamp(x, a.x0, a.x1); y = clamp(y, a.y0, a.y1);
    draw();
    if (!document.hidden) requestAnimationFrame(step);
  }

  // move the mouse over Picasso (or tap him on a phone) and he darts away
  function scare(e) {
    if (still || flee > 0.4 || food) return; // already running, or busy eating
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

  // A pretend snack: Picasso comes to (px, py) on the page, in front of everything, and eats it.
  window.PicassoFish = {
    feed(px, py, done) {
      // in focus mode he lives on the screen, not on the page
      if (inFocus()) { px -= scrollX; py -= scrollY; }
      fish.classList.add('feeding');
      a = area();
      // his mouth is near the front of his head, so aim the body a little behind the snack
      const mouth = a.s * 0.42;
      face = px > x + a.s / 2 ? 1 : -1;
      tx = clamp(px - a.s / 2 - face * mouth, a.x0, a.x1);
      ty = clamp(py - a.s * 0.55, 0, a.y1);
      rest = 0; flee = 0;
      food = { done };
    },
  };

  addEventListener('resize', () => { a = area(); pickTarget(); draw(); });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); requestAnimationFrame(step); }
  });
  pickTarget();
  requestAnimationFrame(step);
})();

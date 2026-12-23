// A photo with numbered points. Pointing at a number lights its text, and the other way round.
(() => {
  document.querySelectorAll('.scene').forEach((scene) => {
    const pins = [...scene.querySelectorAll('.pin')], keys = [...scene.querySelectorAll('.key button')], img = scene.querySelector('.stage img');
    const pick = (i) => {
      const src = keys[i].dataset.img;
      if (src && !img.src.endsWith(src)) { img.src = src; img.alt = keys[i].dataset.alt; img.width = keys[i].dataset.w; img.height = keys[i].dataset.h; }
      keys.forEach((k, n) => k.classList.toggle('on', n === i));
      pins.forEach((p, n) => { p.classList.toggle('on', n === i); p.hidden = !!src && keys[n].dataset.img !== src; });
    };
    [pins, keys].forEach((list) => list.forEach((b, i) => {
      b.addEventListener('click', () => pick(i)); b.addEventListener('focus', () => pick(i));
      if (!keys[i].dataset.img) b.addEventListener('pointerenter', () => pick(i));
    }));
    pick(0);
  });
})();

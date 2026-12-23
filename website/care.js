// "Check your tank": four sliders, a drawing that changes with them, and plain advice.
(() => {
  const $ = (id) => document.getElementById(id), form = $('check'), mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rules = {
    size: (v) => v < 5 ? ['bad', 'Too small. Give him 5 gallons or more.'] : v < 10 ? ['ok', 'Big enough for one betta.'] : ['ok', 'Lots of room to swim.'],
    temp: (v) => v < 74 ? ['bad', 'Too cold. He needs a heater.'] : v < 76 ? ['mid', 'A little cool. Aim for 76 to 79 °F.'] : v <= 79 ? ['ok', 'Just right.'] : v <= 81 ? ['mid', 'At the warm end. Watch it on hot days.'] : ['bad', 'Too hot for him.'],
    light: (v) => v <= 10 ? ['ok', 'Good. The rest of the day is dark, so he can sleep.'] : v <= 12 ? ['mid', 'A bit long. Aim for 10 hours at most.'] : ['bad', 'Too long. He needs more dark time.'],
    water: (v) => v < 10 ? ['bad', 'Too little. Dirt builds up in the water.'] : v <= 25 ? ['ok', 'Good. Small changes, every week.'] : ['mid', 'More than he needs. 10 to 25% is enough.'] };
  const unit = { size: (v) => `${v} gallon${v === 1 ? '' : 's'}, ${Math.round(v * 3.785)} L`, temp: (v) => `${v} °F, ${Math.round((v - 32) / 1.8)} °C`, light: (v) => `${v} hours`, water: (v) => `${v}%` };
  function update() {
    const val = {}, res = {};
    for (const k in rules) {
      val[k] = Number(form.elements[k].value); res[k] = rules[k](val[k]);
      $('o-' + k).textContent = unit[k](val[k]); $('t-' + k).textContent = res[k][1]; form.elements[k].closest('.dial').className = 'dial ' + res[k][0];
      form.elements[k].setAttribute('aria-valuetext', unit[k](val[k]));
    }
    const all = Object.values(res).map((r) => r[0]), bad = all.filter((x) => x === 'bad').length, mid = all.filter((x) => x === 'mid').length;
    $('verdict').textContent = bad > 1 ? `This tank needs ${bad} big changes.` : bad ? 'One thing here is not safe for him.' : mid ? 'Nearly there. A small change will help.' : 'A betta would be happy here.';
    // The drawing: the fish keeps his size, the tank grows around him.
    const s = Math.cbrt(val.size / 20), w = Math.min(572, 555 * s), h = Math.min(384, 345 * s), x = 300 - w / 2, y = 420 - h, set = (id, o) => { for (const k in o) $(id).setAttribute(k, o[k]); };
    const t = Math.max(0, Math.min(1, (val.temp - 66) / 20)), warm = t < .55 ? mix([64, 110, 190], [38, 140, 150], t / .55) : mix([38, 140, 150], [196, 104, 78], (t - .55) / .45);
    const murky = Math.max(0, (10 - val.water) / 10), water = mix(warm, [92, 98, 52], murky * .6);
    set('glass', { x, y, width: w, height: h }); set('fill', { x: x + 4, y: y + 22, width: w - 8, height: h - 26, fill: `rgb(${water})` }); set('ground', { x: x + 4, y: 402, width: w - 8 });
    set('lamp', { x: 300 - w * .3, y: y - 16, width: w * .6 }); set('beam', { points: `${300 - w * .28},${y - 6} ${300 + w * .28},${y - 6} ${300 + w * .46},402 ${300 - w * .46},402`, opacity: .06 + val.light / 18 * .3 });
    set('plants', { transform: `translate(${x + w * .2} 404) scale(${.35 + s * .65})` }); set('cave', { transform: `translate(${x + w * .8} 404) scale(${.3 + s * .7})`, opacity: val.size < 3 ? 0 : 1 });
    const fw = 104; set('fish', { x: 300 - fw / 2, y: y + 22 + (h - 40) * (bad ? .56 : .4) - fw * .45, width: fw, height: fw * .98, opacity: 1 - murky * .35 });
  }
  form.addEventListener('input', update); update();
})();

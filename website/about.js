// Shows the time in Calgary on Picasso's day, and what he is probably doing.
(() => {
  const now = document.getElementById('now'), line = document.getElementById('here');
  function tick() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const h = Number(p.hour), m = Number(p.minute), left = (h * 60 + m) / 14.4;
    const clock = `${h % 12 || 12}:${p.minute} ${h < 12 ? 'am' : 'pm'}`;
    line.hidden = false; line.style.left = left + '%';
    const b = line.querySelector('b'); b.textContent = clock; b.style.left = left < 8 ? '28px' : left > 92 ? '-28px' : '50%';
    now.textContent = `It is ${clock} in Calgary. ` + (h >= 22 || h < 7 ? 'His light is off, and he is resting in the dark.' : h < 11 ? 'His light is on, and breakfast is in the morning.' : 'His light is on. You can watch him now.');
  }
  tick(); setInterval(tick, 20000);
})();

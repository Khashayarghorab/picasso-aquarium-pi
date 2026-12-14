// ===== Motivation messages from Picasso =====
// Edit or add your own lines here. {task} is replaced by what the visitor is working on.
const MESSAGES = {
  morning: ['Good morning! Picasso is already up and swimming. Ready when you are.', 'Good morning. A calm start makes a good day.'],
  afternoon: ['Good afternoon. One calm hour can do a lot.', 'Hi there. Let’s make this afternoon count, one small step at a time.'],
  evening: ['Good evening. Small steps still count, even late in the day.', 'Welcome. A quiet evening is a good time to focus.'],
  late: ['It’s getting late. Do one small thing, then get some rest. Picasso is going to sleep soon too.'],
  back: ['Welcome back! You did {n} focus sessions today. Nice.', 'Good to see you again. {n} sessions today so far.'],
  start: ['One small step at a time. You’ve got this.', 'Just start. The rest gets easier.', 'Picasso swims slowly and still gets everywhere.', 'Phone away. One thing at a time.', 'You don’t have to be perfect. You just have to begin.'],
  startTask: ['Let’s do this: {task}', 'Focus time for “{task}”. You’ve got this.', 'One step closer to finishing “{task}”.'],
  resume: ['Welcome back. Let’s pick it up again.', 'Back to it. You were doing well.'],
  halfway: ['Halfway there. Keep going!', 'Half done. You’re doing great.', 'Look how far you’ve come. Halfway!'],
  halfwayTask: ['Halfway through. “{task}” is getting closer.'],
  nudge: ['Breathe in, breathe out. Then back to it.', 'Stay with it. Progress is often quiet.', 'Take a sip of water. Picasso approves.', 'Relax your shoulders. You’re doing fine.', 'Slow and steady, like a betta in calm water.'],
  lastFive: ['Five minutes left. Finish strong!', 'Almost there. One last push.', 'The end is close. Stay with it.'],
  done: ['Session done! Be proud of that.', 'Nice work! Picasso did a little happy swim for you.', 'Done! Stand up, stretch, and look at something far away.'],
  round: ['Four sessions! That’s real progress. Take a long, well-earned break.', 'Amazing focus today. Time for a long break.'],
  breakDone: ['Break’s over. Ready for the next one?', 'Welcome back. Fresh mind, fresh start.'],
  sound: ['Nice choice. Let the sounds help you focus.', 'Good pick. Breathe slowly and settle in.']
};
// =============================================

(() => {
  const box = document.getElementById('picasso-says');
  const text = document.getElementById('picasso-says-text');
  const close = document.getElementById('picasso-says-close');
  if (!box) return;
  let hideTimer = null, lastShown = 0, soundShown = false;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('picasso.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('picasso.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  const recent = [];
  function pick(list) {
    const fresh = list.filter((m) => !recent.includes(m));
    const m = (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length || list.length))];
    recent.push(m); if (recent.length > 8) recent.shift();
    return m;
  }
  const fill = (m, d) => m.replace('{task}', (d && d.task) || '').replace('{n}', (d && d.n) || 0);

  function show(key, detail, opts) {
    opts = opts || {};
    const now = Date.now();
    if (!opts.important && now - lastShown < 20000) return;   // never more than one every 20 s
    lastShown = now;
    text.textContent = opts.text || fill(pick(MESSAGES[key]), detail);
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add('show'));
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, opts.long ? 12000 : 8000);
  }
  function hide() {
    box.classList.remove('show');
    setTimeout(() => { if (!box.classList.contains('show')) box.hidden = true; }, 600);
  }
  close.addEventListener('click', hide);

  // Greeting when someone arrives (once per visit, after a short pause)
  setTimeout(() => {
    const h = new Date().getHours();
    const sessions = (store.get('sessions', {}))[new Date().toISOString().slice(0, 10)] || 0;
    if (sessions > 0) show('back', { n: sessions });
    else show(h >= 23 || h < 5 ? 'late' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening');
  }, 2500);

  const on = (name, fn) => window.addEventListener('picasso:' + name, (e) => fn(e.detail || {}));
  on('focus-start', (d) => show(d.task ? 'startTask' : 'start', d, { important: true }));
  on('focus-resume', () => show('resume'));
  on('halfway', (d) => show(d.task ? 'halfwayTask' : 'halfway', d, { important: true }));
  on('nudge', () => show('nudge'));
  on('last-five', () => show('lastFive', null, { important: true }));
  on('session-message', (d) => {
    if (typeof d.message === 'string' && d.message.trim()) show('done', null, { important: true, long: true, text: d.message });
  });
  on('break-done', () => show('breakDone', null, { important: true }));
  on('sound-on', () => { if (!soundShown) { soundShown = true; show('sound'); } });
})();

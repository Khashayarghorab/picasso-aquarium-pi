// "Ask Picasso": a small box next to the live video.
// The visitor asks one question. The server writes a short line, the Raspberry Pi
// shows it in Picasso's bubble on the video, and then this box opens again.
(() => {
  // When a focus session ends, show a kind message (no AI needed).
  const DONE = [
    'Session done! I did a little happy swim for you. Take a short break.',
    'You did it! Your focus time counts. Stretch and drink some water.',
    'Great work! Rest your eyes for a minute. I’ll keep swimming.'
  ];
  const sessionDone = () => window.dispatchEvent(new CustomEvent('picasso:session-message', {
    detail: { message: DONE[Math.floor(Math.random() * DONE.length)] }
  }));
  window.addEventListener('picasso:focus-done', sessionDone);
  window.addEventListener('picasso:round-done', sessionDone);

  const form = document.getElementById('ask-form');
  const input = document.getElementById('ask-input');
  const send = document.getElementById('ask-send');
  const status = document.getElementById('ask-status');
  const wait = document.getElementById('ask-wait');
  if (!form || !input || !status) return;

  const IDLE = 'If he’s in view, he answers on the live video.';
  const THINKING = ['Picasso is thinking…', 'Blowing a thinking bubble…', 'Flapping his fins to think…'];
  const SWIMMING = [
    'Swimming to the camera… keep watching the video! 👀',
    'Looking for a good spot to talk…',
    'Fixing his fins for the camera…',
    'Waiting for his turn to talk… 🫧',
    'Peeking out to find you…'
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let busy = false;
  let ticker = null;

  function say(text) { status.textContent = text; }
  function cycle(list) {
    clearInterval(ticker);
    let i = 0;
    say(list[0]);
    ticker = setInterval(() => { i = (i + 1) % list.length; say(list[i]); }, 3500);
  }
  function setBusy(on) {
    busy = on;
    form.classList.toggle('busy', on);
    input.disabled = on;
    send.disabled = on;
    wait.hidden = !on;
    if (!on) clearInterval(ticker);
  }
  function finish(text, html) {
    setBusy(false);
    if (html) status.replaceChildren(...html); else say(text);
    input.focus();
  }

  async function check(id) {
    try {
      const r = await fetch('/api/video-lines?id=' + id, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      return (await r.json()).status;
    } catch { return 'waiting'; }
  }

  async function ask(question) {
    question = question.trim().slice(0, 120);
    if (busy || !question) return;
    setBusy(true);
    cycle(THINKING);
    let data = {};
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'ask', message: question }),
        signal: AbortSignal.timeout(15000)
      });
      data = await r.json().catch(() => ({}));
    } catch { /* handled below */ }
    if (!data.ok || !data.id) return finish(data.message || 'Picasso needs a quick break. Please try again soon.');

    input.value = '';
    cycle(SWIMMING);
    const until = Date.now() + 4.5 * 60 * 1000;
    while (Date.now() < until) {
      await sleep(4000);
      const st = await check(data.id);
      if (st === 'shown') {
        clearInterval(ticker);
        say('Here it comes! Look at the video 👀');
        await sleep(15000);                 // YouTube shows things a little late
        const q = document.createElement('q');
        q.textContent = data.line;
        return finish('', ['Picasso said: ', q, ' Ask another!']);
      }
      if (st === 'skipped') {
        return finish('Picasso is hiding right now, so he couldn’t answer on the video. Try again in a little while!');
      }
    }
    finish('Picasso didn’t get to it this time. Please try again later.');
  }

  say(IDLE);
  form.addEventListener('submit', (event) => { event.preventDefault(); ask(input.value); });
})();

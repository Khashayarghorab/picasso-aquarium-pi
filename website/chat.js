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

  const IDLE = 'Ask me anything! I’ll answer on the video. 🐟';
  const THINKING = ['Hmm, let me think… 🫧'];
  const SWIMMING = ['Swimming to the camera…', 'Getting my fins ready…', 'Keep your eyes on the video 👀'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let busy = false;
  let ticker = null;

  function say(text) { status.textContent = text; }
  function cycle(list) {
    clearInterval(ticker);
    let i = 0;
    say(list[0]);
    ticker = setInterval(() => { i = (i + 1) % list.length; say(list[i]); }, 9000);
  }
  function setBusy(on) {
    busy = on;
    form.classList.toggle('busy', on);
    input.disabled = on;
    send.disabled = on;
    if (wait) wait.hidden = !on;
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
    if (!data.ok || !data.id) return finish(data.message || 'I need a little break. Try again soon!');

    input.value = '';
    cycle(SWIMMING);
    const until = Date.now() + 4.5 * 60 * 1000;
    while (Date.now() < until) {
      await sleep(4000);
      const st = await check(data.id);
      if (st === 'shown') {
        clearInterval(ticker);
        say('Here I am! Look at the video 👀');
        await sleep(15000);                 // YouTube shows things a little late
        return finish('Did you see me? Ask me more!');
      }
      if (st === 'skipped') {
        return finish('I’m hiding right now. Try again soon!');
      }
    }
    finish('Oops, I missed it. Try again later!');
  }

  // In focus mode the caption beside the video is hidden, so move the box into the
  // timer panel (under the timer). Put it back when focus mode ends.
  const home = form.parentElement;
  const homeNext = form.nextSibling;
  const panel = document.getElementById('focus');
  function place() {
    const focus = document.body.classList.contains('focus-mode');
    if (focus && panel && form.parentElement !== panel) panel.appendChild(form);
    if (!focus && form.parentElement !== home) home.insertBefore(form, homeNext);
    input.placeholder = focus ? 'Ask Picasso a question…' : 'e.g. What do you eat?';
  }
  new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  place();

  say(IDLE);
  form.addEventListener('submit', (event) => { event.preventDefault(); ask(input.value); });
})();

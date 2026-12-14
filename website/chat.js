// Picasso's conversation is kept in this tab only. The API key stays on Vercel.
(() => {
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const send = document.getElementById('chat-send');
  const messages = document.getElementById('chat-messages');
  const clear = document.getElementById('chat-clear');
  const panel = document.getElementById('picasso-chat');
  const launcher = document.getElementById('chat-launcher');
  const close = document.getElementById('chat-close');
  const unread = document.getElementById('chat-unread');
  const task = document.getElementById('focus-task');
  if (!form || !messages || !panel || !launcher) return;

  const welcome = 'Hi, I’m Picasso! I’ve got my fins ready to cheer you on. What’s one thing you want to tackle today?';
  const fallback = 'I’m doing a little victory swim for you! You gave this session your time, and that counts. Stretch your arms and enjoy a short break.';
  let history = [];
  let busy = false;

  function setOpen(open) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    unread.hidden = true;
    if (open) { input.focus(); messages.scrollTop = messages.scrollHeight; }
    else launcher.focus();
  }
  launcher.addEventListener('click', () => setOpen(panel.hidden));
  close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); setOpen(false); }
  });

  function bubble(role, message, pending = false) {
    const p = document.createElement('p');
    p.className = 'chat-message ' + role + (pending ? ' pending' : '');
    p.textContent = message;
    messages.appendChild(p);
    messages.scrollTop = messages.scrollHeight;
    return p;
  }

  function setBusy(value) {
    busy = value;
    send.disabled = value;
    input.disabled = value;
  }

  async function ask(kind, message, session = {}) {
    if (busy) {
      if (kind === 'session') {
        bubble('assistant', fallback);
        clear.hidden = false;
        window.dispatchEvent(new CustomEvent('picasso:session-message', { detail: { message: fallback } }));
      }
      return;
    }
    const text = message.trim().slice(0, 600);
    if (kind === 'chat' && !text) return;
    if (kind === 'chat') {
      bubble('user', text);
      clear.hidden = false;
      input.value = '';
    }
    const prior = history.slice(-6);
    const pending = bubble('assistant', kind === 'session' ? 'Give me a moment…' : 'Let me think…', true);
    clear.hidden = false;
    setBusy(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, message: text, task: task.value.trim(), minutes: session.minutes, history: prior }),
        signal: AbortSignal.timeout(25000)
      });
      const data = await response.json();
      if (!response.ok || !data.reply) {
        if (data.error === 'limit') throw new Error(data.message || 'I’m done chatting for today. Come back tomorrow!');
        throw new Error('I need a quick break. Please try again soon.');
      }
      pending.textContent = data.reply;
      pending.classList.remove('pending');
      if (kind === 'chat') history.push({ role: 'user', content: text });
      history.push({ role: 'assistant', content: data.reply });
      history = history.slice(-6);
      if (panel.hidden) unread.hidden = false;
      if (kind === 'session') window.dispatchEvent(new CustomEvent('picasso:session-message', { detail: { message: data.reply } }));
    } catch (error) {
      const line = kind === 'session' ? fallback : error.message || 'I need a quick break. Please try again soon.';
      pending.textContent = line;
      pending.classList.remove('pending');
      if (kind === 'session') window.dispatchEvent(new CustomEvent('picasso:session-message', { detail: { message: line } }));
    } finally {
      setBusy(false);
      messages.scrollTop = messages.scrollHeight;
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); ask('chat', input.value); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  clear.addEventListener('click', () => {
    if (busy) return;
    history = [];
    messages.replaceChildren();
    bubble('assistant', welcome);
    clear.hidden = true;
    input.focus();
  });
  window.addEventListener('picasso:focus-done', (event) => ask('session', '', event.detail || {}));
  window.addEventListener('picasso:round-done', (event) => ask('session', '', event.detail || {}));
})();

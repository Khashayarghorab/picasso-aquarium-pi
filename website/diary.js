// Shows the entries from diary.json, newest first. To add news, add one entry to that file.
(() => {
  const box = document.getElementById('diary');
  const make = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
  fetch('/diary.json', { cache: 'no-cache' }).then((r) => r.json()).then((list) => {
    list.sort((a, b) => b.date.localeCompare(a.date));
    box.replaceChildren(...list.map((e) => {
      const li = make('li'), when = make('time', new Date(e.date + 'T12:00:00Z').toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }));
      when.dateTime = e.date;
      const p = make('p', e.text);
      if (e.link) { const a = make('a', e.linkText || 'See more'); a.href = e.link; p.append(' ', a); }
      li.append(when, make('h3', e.title), p);
      if (e.photo) { const i = make('img'); i.src = e.photo; i.alt = e.alt || ''; i.loading = 'lazy'; li.append(i); }
      return li;
    }));
  }).catch(() => { box.replaceChildren(make('li', 'The diary can’t load right now. Please try again later.')); });
})();

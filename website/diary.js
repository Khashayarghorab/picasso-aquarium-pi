// Shows the entries from diary.json, newest first. To add news, add one entry to that file.
(() => {
  const box = document.getElementById('diary');
  const make = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
  fetch('/diary.json', { cache: 'no-cache' }).then((r) => r.json()).then((list) => {
    list.sort((a, b) => b.date.localeCompare(a.date));
    box.replaceChildren(...list.map((e, n) => {
      const li = make('li'), day = new Date(e.date + 'T12:00:00Z'), when = make('time'), words = make('div'), p = make('p', e.text);
      const part = (o) => day.toLocaleDateString('en', { ...o, timeZone: 'UTC' });
      when.dateTime = e.date; when.append(make('b', part({ day: 'numeric' })), part({ month: 'long', year: 'numeric' }));
      if (n && list[n - 1].date === e.date) li.className = 'same';
      if (e.link) { const a = make('a', e.linkText || 'See more'); a.href = e.link; p.append(' ', a); }
      words.append(make('h2', e.title), p); li.append(when, words);
      if (e.photo) { const i = make('img'); i.src = e.photo; i.alt = e.alt || ''; i.loading = 'lazy'; li.append(i); }
      return li;
    }));
  }).catch(() => { box.replaceChildren(make('li', 'The diary did not load. Refresh the page to try again.')); });
})();

// Rearrange the existing local dashboard without changing its care or camera APIs.
(() => {
  const style = document.createElement('style');
  style.textContent = `
    main{max-width:1100px}.hero{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(290px,1fr);gap:18px;align-items:stretch}
    .hero .camera-card,.hero .focus-card{margin:0}.hero .camera-card{display:flex;flex-direction:column}
    .hero .camera{flex:1;min-height:290px}.hero .camera img{width:100%;height:100%;min-height:290px;max-height:540px;aspect-ratio:auto;object-fit:contain}
    .hero .controls{padding:12px;gap:6px}.hero .controls button{padding:8px 10px}
    .focus-card{border:1px solid #3f756c;border-radius:16px;background:linear-gradient(145deg,#16423e,#102a32);padding:22px;display:flex;flex-direction:column}
    .focus-card .eyebrow{font-size:11px;letter-spacing:2px}.focus-card h2{font-size:25px;margin:7px 0 4px}.focus-card p{margin:3px 0 14px}
    .focus-card .stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:5px 0 16px}.focus-card .stat{padding:12px;background:#0d2930}
    .focus-card .stat:nth-child(n+3){display:none}.focus-card .stat strong{font-size:17px;margin:5px 0}.focus-card .stat small{font-size:11px}
    .focus-actions{display:grid;gap:9px;margin-top:auto}.focus-actions button{padding:13px 15px;text-align:left;font-weight:650;border-color:#4d867b}
    .focus-actions .primary{background:#7de3be;border-color:#7de3be;color:#09231a}.focus-actions button:hover{transform:translateY(-1px)}
    .focus-card .tiny{font-size:12px;color:#a6c8c4;margin-top:13px}.focus-card .card{margin:0;padding:0;border:0;background:transparent}
    .more-details{margin-top:22px;border:1px solid #31545a;background:#0d2730;border-radius:16px;padding:0}
    .more-details>summary{cursor:pointer;padding:18px 21px;list-style:none;font-size:17px;font-weight:700}.more-details>summary::-webkit-details-marker{display:none}
    .more-details>summary::after{content:'＋';float:right;color:#7de3be}.more-details[open]>summary::after{content:'−'}
    .more-details .grid{padding:0 18px 18px}.more-details .card{background:#102b33}.more-details .grid>.column{min-width:0}
    .care-editor{border:1px solid #31545a;background:#10313a;border-radius:13px;padding:17px;margin:0 18px 18px}
    .care-editor .card{margin:0;padding:0;background:transparent;border:0}.care-editor p{font-size:12px;margin:0 0 12px}
    .simple-tip{margin:16px 2px 3px;font-size:12px;color:#a8c9c6}
    @media(max-width:850px){.hero{grid-template-columns:1fr}.hero .camera{min-height:220px}.hero .camera img{min-height:220px}.focus-card .stats{grid-template-columns:1fr 1fr}}
    @media(max-width:480px){.hero .controls #pause,.hero .controls #reconnect{display:none}.focus-card{padding:17px}.more-details .grid{padding:0 12px 12px}}
  `;
  document.head.append(style);

  const main = document.querySelector('main');
  const header = main.querySelector('header');
  const stats = main.querySelector('.stats');
  const grid = main.querySelector('.grid');
  const cameraCard = main.querySelector('.camera-card');
  const careCard = document.querySelector('#eventForm').closest('.card');
  const footer = main.querySelector('footer');

  const hero = document.createElement('section');
  hero.className = 'hero';
  hero.setAttribute('aria-label','Live camera and daily care');
  const focus = document.createElement('div');
  focus.className = 'focus-card';
  focus.innerHTML = '<div class="eyebrow">TODAY AT THE AQUARIUM</div><h2>Care check-in</h2><p id="focusMessage">Checking the care log…</p>';
  focus.append(stats);
  const actions = document.createElement('div');
  actions.className = 'focus-actions';
  actions.innerHTML = '<button class="primary" id="quickFeed">✓ I fed the fish</button><button id="quickWater">💧 I changed the water</button><button id="quickTest">＋ Add a water test</button>';
  focus.append(actions);
  const hint = document.createElement('p');
  hint.className = 'tiny';
  hint.textContent = 'Tap after doing the task. These buttons record care; they never run the feeder or pump.';
  focus.append(hint);
  hero.append(cameraCard,focus);
  header.after(hero);

  const more = document.createElement('details');
  more.className = 'more-details';
  more.id = 'moreDetails';
  const summary = document.createElement('summary');
  summary.textContent = 'Water readings, sensors, notes & history';
  more.append(summary);
  const editor = document.createElement('div');
  editor.className = 'care-editor';
  editor.innerHTML = '<p>Choose an activity and write what you observed.</p>';
  // Keep the original form and its existing save handler.
  editor.append(careCard);
  more.append(editor,grid);
  footer.before(more);

  // The old enhancement script added another summary. Remove it if a cached
  // copy is still present, so this layout stays quiet and focused.
  document.querySelector('.review-panel')?.remove();

  function localDay(seconds) { return new Date(seconds * 1000).toLocaleDateString('en-CA'); }
  async function updateCheckin() {
    try {
      const response = await fetch('/api/data',{cache:'no-store'});
      if (!response.ok) return;
      const care = await response.json();
      const fed = care.last_care?.Feeding;
      const today = new Date().toLocaleDateString('en-CA');
      const loggedToday = fed && localDay(fed) === today;
      document.querySelector('#focusMessage').textContent = loggedToday
        ? 'Feeding is logged for today. Thanks for keeping a clear record.'
        : 'A quick check-in keeps your care record up to date.';
      document.querySelector('#quickFeed').textContent = loggedToday ? '＋ Log another feeding' : '✓ I fed the fish';
    } catch { document.querySelector('#focusMessage').textContent = 'Care record unavailable. Check the Pi connection.'; }
  }

  async function quickLog(kind, button) {
    button.disabled = true;
    try {
      await api('/api/events',{kind,note:''});
      await load();
      await updateCheckin();
      notify(kind + ' saved to your care log ✨');
    } catch (error) { notify(error.message); }
    finally { button.disabled = false; }
  }
  document.querySelector('#quickFeed').onclick = event => quickLog('Feeding',event.currentTarget);
  document.querySelector('#quickWater').onclick = event => quickLog('Water change',event.currentTarget);
  document.querySelector('#quickTest').onclick = () => {
    more.open = true;
    document.querySelector('#readingForm').scrollIntoView({behavior:'smooth',block:'center'});
    document.querySelector('#value').focus({preventScroll:true});
  };
  updateCheckin();
  setInterval(updateCheckin,15000);
})();

// Small local-dashboard additions. No feeder or pump controls are exposed here.
(() => {
  const css = document.createElement('style');
  css.textContent = `
    .review-panel{border:1px solid #426d6b;background:#123039;border-radius:14px;padding:15px 18px;margin:-4px 0 20px}
    .review-panel h2{font-size:16px;margin:0 0 10px}.review-list{display:flex;gap:8px;flex-wrap:wrap}
    .review-item{border:1px solid #38565c;background:#193b44;border-radius:9px;padding:8px 11px;font-size:12px;color:#d8eeeb;text-decoration:none}
    .review-item:hover{border-color:#7de3be}.review-item.good{border-color:#42645c;color:#aee0c4}
    .latest-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}
    .latest-cell{border:1px solid #28424b;background:#0b2028;border-radius:9px;padding:10px}
    .latest-cell small{display:block;color:#a0bbc2;font-size:11px}.latest-cell strong{display:block;font-size:17px;margin:3px 0}
    .latest-cell span{font-size:11px;color:#a0bbc2}
    @media(max-width:600px){.latest-grid{grid-template-columns:repeat(2,1fr)}}
  `;
  document.head.append(css);

  const review = document.createElement('section');
  review.className = 'review-panel';
  review.setAttribute('aria-label', 'Aquarium status summary');
  review.innerHTML = '<h2>At a glance</h2><div class="review-list" id="reviewList">Loading care records…</div>';
  document.querySelector('.stats').after(review);

  const latest = document.createElement('div');
  latest.className = 'latest-grid';
  latest.setAttribute('aria-label', 'Latest manually entered water test results');
  document.querySelector('#chartMetric').before(latest);

  const csvButton = document.createElement('button');
  csvButton.type = 'button';
  csvButton.textContent = 'Download readings CSV';
  document.querySelector('#export').after(csvButton);

  const dayKey = date => new Date(date).toLocaleDateString('en-CA');
  const stamp = seconds => new Date(seconds * 1000).toLocaleString();
  const add = (root, label, href, good = false) => {
    const item = document.createElement('a');
    item.className = 'review-item' + (good ? ' good' : '');
    item.href = href;
    item.textContent = label;
    root.append(item);
  };
  const units = {Temperature:'°C',pH:'',Ammonia:'mg/L',Nitrite:'mg/L',Nitrate:'mg/L'};

  function draw(care, health) {
    const list = document.querySelector('#reviewList');
    list.replaceChildren();
    if (!health.live) add(list, 'Camera needs checking', '#camera');
    else add(list, 'Camera live', '#camera', true);

    const feeding = care.last_care?.Feeding;
    if (feeding && dayKey(feeding * 1000) === dayKey(Date.now()))
      add(list, 'Feeding logged today', '#timeline', true);
    else add(list, 'No feeding logged today', '#eventForm');

    const water = care.last_care?.['Water change'];
    const interval = Number(care.settings?.interval) || 7;
    if (!water) add(list, 'No water change logged', '#eventForm');
    else {
      const days = Math.ceil((water * 1000 + interval * 86400000 - Date.now()) / 86400000);
      add(list, days <= 0 ? 'Water change reminder due' : `Water change in ${days} day${days === 1 ? '' : 's'}`, '#eventForm', days > 0);
    }

    const configured = ['vibration','flap'].filter(name => !['not configured','GPIO unavailable',undefined].includes(health.sensors?.[name])).length;
    const sensorStat = document.querySelector('.stats .stat:last-child strong');
    if (sensorStat) sensorStat.textContent = `${configured} of 2 configured`;
    if (!configured) add(list, 'Physical sensors not configured', '#sensorStation');
    else add(list, `${configured} sensor${configured === 1 ? '' : 's'} configured`, '#sensorStation', true);

    const recent = new Map();
    for (const reading of care.readings || []) if (!recent.has(reading.metric)) recent.set(reading.metric, reading);
    latest.replaceChildren();
    for (const metric of ['Temperature','pH','Ammonia','Nitrite','Nitrate']) {
      const cell = document.createElement('div');
      cell.className = 'latest-cell';
      const name = document.createElement('small'); name.textContent = metric;
      const value = document.createElement('strong');
      const time = document.createElement('span');
      const reading = recent.get(metric);
      value.textContent = reading ? `${reading.value}${units[metric] ? ' ' + units[metric] : ''}` : 'No reading';
      time.textContent = reading ? stamp(reading.at) : 'Manually enter a result below';
      cell.append(name, value, time);
      latest.append(cell);
    }
  }

  async function refresh() {
    try {
      const [careResponse, healthResponse] = await Promise.all([
        fetch('/api/data', {cache:'no-store'}),
        fetch('/api/health', {cache:'no-store'})
      ]);
      if (!careResponse.ok || !healthResponse.ok) return;
      draw(await careResponse.json(), await healthResponse.json());
    } catch { /* The main dashboard displays connection errors. */ }
  }

  csvButton.onclick = async () => {
    csvButton.disabled = true;
    try {
      const response = await fetch('/api/export', {cache:'no-store'});
      if (!response.ok) throw new Error('Export unavailable');
      const backup = await response.json();
      const lines = ['timestamp,metric,value,unit'];
      for (const row of backup.readings || []) {
        if (!Object.hasOwn(units, row.metric) || !Number.isFinite(row.value)) continue;
        lines.push(`${new Date(row.at * 1000).toISOString()},${row.metric},${row.value},${units[row.metric]}`);
      }
      const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], {type:'text/csv'}));
      const link = document.createElement('a');
      link.href = url; link.download = 'aquarium-readings.csv'; document.body.append(link);
      link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) { alert(error.message); }
    finally { csvButton.disabled = false; }
  };

  const sensorHeading = [...document.querySelectorAll('h2')].find(node => node.textContent.trim() === 'Sensor station');
  if (sensorHeading) sensorHeading.closest('.card').id = 'sensorStation';
  refresh();
  setInterval(refresh, 15000);
  document.querySelectorAll('#eventForm,#readingForm,#settingsForm').forEach(form =>
    form.addEventListener('submit', () => setTimeout(refresh, 1000)));
})();

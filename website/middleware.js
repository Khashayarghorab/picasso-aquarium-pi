// Server part of Picasso's Aquarium (runs on Vercel).
//   POST /api/kofi    <- Ko-fi sends a notice here after each payment
//   GET  /api/totals  -> the website reads the money raised per wish
//   GET/POST /api/focus  -> minutes people focused with Picasso today (all visitors together)
//   GET/POST /api/snack  -> pretend snacks visitors gave the cartoon Picasso today
//   GET/POST /api/visits -> visits per country, for the /statistics page (only the country is counted)
//   POST /api/presence <- each open page says "I'm here" every 30 s; returns how many pages are open
//                         (only a random tab id and a time are kept, for about 2 minutes)
// Needs these settings in Vercel (Project > Settings > Environment Variables):
//   KOFI_VERIFICATION_TOKEN  from Ko-fi > More > API > Webhooks > Advanced
//   KV_REST_API_URL / KV_REST_API_TOKEN  added automatically by the Upstash Redis store
// No names, emails or messages are stored. Only totals per wish.

import chatApi, { videoLines, videoStatus, videoReport } from './chat-api.js';

export const config = { matcher: ['/api/kofi', '/api/totals', '/api/chat', '/api/presence', '/api/focus', '/api/snack', '/api/thanks', '/api/video-lines', '/api/visits', '/api/tank'] };

// Keep ids the same as in wishlist.js. Words help match a Ko-fi message to a wish.
const WISHES = {
  hammock: ['hammock', 'leaf'], food: ['food', 'pellet'], floaters: ['floating plant', 'floater'],
  cave: ['cave', 'hide'], treats: ['treat', 'bloodworm', 'brine', 'frozen'],
  mount: ['camera stand', 'stand', 'mount', 'cable'], cooling: ['cooling', 'cooling case', 'pi case', 'fan'],
  domain: ['domain', 'web address', 'website'], plants: ['live plant', 'plants', 'plant'],
  filter: ['filter', 'sponge'], heater: ['heater'], camera: ['camera', 'pi camera']
};
// Ko-fi Shop item codes -> wish id (filled in once shop items exist), e.g. { 'a1b2c3d4e5': 'heater' }
const SHOP_CODES = {
  '106e594243': 'hammock', '41cf37109c': 'food', '0e79040ab1': 'floaters', 'e200274662': 'cave',
  'beae871325': 'treats', 'b1a7e9f2c6': 'mount', '10df9f8ed3': 'cooling', 'bd84d62c22': 'domain',
  '48f0feb43d': 'plants', '69ec44e702': 'filter', '9add3159fd': 'heater', '0ed7a61b98': 'camera'
};

const json = (v, status = 200, extra = {}) => new Response(JSON.stringify(v), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra }
});

function store() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return async (commands) => {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands)
    });
    if (!r.ok) throw new Error('store error');
    return r.json();
  };
}

function matchWish(text) {
  const t = (text || '').toLowerCase();
  if (!t) return null;
  let best = null, bestLen = 0;
  for (const [id, words] of Object.entries(WISHES)) {
    for (const w of words) {
      if (t.includes(w) && w.length > bestLen) { best = id; bestLen = w.length; }
    }
  }
  return best;
}

async function totals() {
  const run = store();
  if (!run) return json({ totals: {}, ready: false }, 200, { 'Cache-Control': 'no-store' });
  try {
    const ids = Object.keys(WISHES);
    const out = await run([['MGET', ...ids.map((id) => 'wish:' + id), 'wish:_general']]);
    const vals = out[0].result || [];
    const result = {};
    ids.forEach((id, i) => { const n = parseFloat(vals[i]); if (n > 0) result[id] = Math.round(n * 100) / 100; });
    const general = parseFloat(vals[ids.length]) || 0;
    return json({ totals: result, general, ready: true }, 200, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' });
  } catch (e) {
    return json({ totals: {}, ready: false }, 200, { 'Cache-Control': 'no-store' });
  }
}

async function kofi(request) {
  const expected = process.env.KOFI_VERIFICATION_TOKEN;
  const run = store();
  if (!expected || !run) return new Response('Not set up yet', { status: 503 });
  if (Number(request.headers.get('content-length') || 0) > 20000) return new Response('Too large', { status: 413 });

  let data;
  try {
    const form = await request.formData();
    data = JSON.parse(String(form.get('data') || ''));
  } catch (e) {
    return new Response('Bad request', { status: 400 });
  }
  if (!data || data.verification_token !== expected) return new Response('Unauthorized', { status: 401 });

  const amount = parseFloat(data.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000) return new Response('OK');
  if (data.currency && String(data.currency).toUpperCase() !== 'CAD') {
    // Only Canadian dollars are added to the wishes. Others are kept as a simple count.
    await run([['INCR', 'kofi:other_currency']]);
    return new Response('OK');
  }

  // Count each payment once, even if Ko-fi sends it again.
  const txid = String(data.kofi_transaction_id || data.message_id || '').slice(0, 80);
  if (txid) {
    const seen = await run([['SET', 'kofi:seen:' + txid, '1', 'NX', 'EX', String(60 * 60 * 24 * 90)]]);
    if (seen[0].result !== 'OK') return new Response('OK');
  }

  let wish = null;
  if (Array.isArray(data.shop_items)) {
    for (const item of data.shop_items) {
      if (item && SHOP_CODES[item.direct_link_code]) { wish = SHOP_CODES[item.direct_link_code]; break; }
    }
  }
  if (!wish) wish = matchWish(data.message);

  // Thank-you list: only the first name, and only if the person chose to be public on Ko-fi.
  // No email, no amount and no message are kept.
  const first = data.is_public === true ? cleanName(data.from_name) : '';
  const entry = JSON.stringify({ n: first, w: wish || '', t: Date.now() });
  await run([
    ['INCRBYFLOAT', 'wish:' + (wish || '_general'), amount.toFixed(2)],
    ['LPUSH', 'kofi:thanks', entry],
    ['LTRIM', 'kofi:thanks', '0', '29']
  ]);
  return new Response('OK');
}

function cleanName(raw) {
  const word = String(raw || '').trim().split(/\s+/)[0] || '';
  const name = word.replace(/[^\p{L}\p{N}'’.-]/gu, '').slice(0, 20);
  if (!name || /^someone$/i.test(name) || /^anonymous$/i.test(name)) return '';
  return name;
}

async function thanksList() {
  const run = store();
  if (!run) return json({ thanks: [] }, 200, { 'Cache-Control': 'no-store' });
  try {
    const [res] = await run([['LRANGE', 'kofi:thanks', '0', '11']]);
    const thanks = (res?.result || []).map((x) => { try { return JSON.parse(x); } catch { return null; } })
      .filter(Boolean).map((e) => ({ n: String(e.n || ''), w: String(e.w || ''), t: Number(e.t) || 0 }));
    return json({ thanks }, 200, { 'Cache-Control': 'public, max-age=30' });
  } catch { return json({ thanks: [] }, 200); }
}

// How many pages are open right now. A page counts if it checked in during the last 2.5 minutes (background tabs check in less often).
const PRESENCE_KEY = 'presence:here';
async function presence(request) {
  const run = store();
  if (!run) return json({ here: 0 }, 503);
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 200) return json({ error: 'too_large' }, 413);
    data = JSON.parse(raw);
  } catch { return json({ error: 'bad_request' }, 400); }
  const id = typeof data?.id === 'string' && /^[a-z0-9]{12,32}$/.test(data.id) ? data.id : null;
  if (!id) return json({ error: 'bad_request' }, 400);
  const now = Date.now();
  try {
    if (data.leave) { await run([['ZREM', PRESENCE_KEY, id]]); return json({ ok: true }); }
    const out = await run([
      ['ZADD', PRESENCE_KEY, now, id],
      ['ZREMRANGEBYSCORE', PRESENCE_KEY, '-inf', now - 150000],
      ['ZCARD', PRESENCE_KEY],
      ['EXPIRE', PRESENCE_KEY, 600]
    ]);
    const here = Number(out?.[2]?.result) || 1;
    return json({ here }, 200, { 'Cache-Control': 'no-store' });
  } catch { return json({ here: 0 }, 503); }
}

// Quick read of the count (1 small database command), used every 10 s while the page is visible.
async function presenceCount() {
  const run = store();
  if (!run) return json({ here: 0 }, 503);
  try {
    const out = await run([['ZCOUNT', PRESENCE_KEY, Date.now() - 150000, '+inf']]);
    return json({ here: Number(out?.[0]?.result) || 0 }, 200, { 'Cache-Control': 'no-store' });
  } catch { return json({ here: 0 }, 503); }
}

const KEEP_DAYS = 34560000; // daily totals are kept for 400 days, for /statistics
// "Today" in Picasso's home town (Calgary), so the day resets at his midnight.
function picassoDay() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton' }).format(new Date());
}
// A short one-way code for the visitor's network, only used for the daily limits. It can't be turned back into an address.
async function visitorCode(request, day) {
  const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || 'unknown';
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('picasso:' + day + ':' + ip));
  return [...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function readBody(request) {
  const raw = await request.text();
  if (raw.length > 200) return null;
  try { return raw ? JSON.parse(raw) : {}; } catch { return null; }
}

// Community focus counter. A finished session adds 25 or 50 minutes. Each network can add at most 30 sessions a day.
async function focusApi(request) {
  const run = store();
  if (!run) return json({ minutes: 0 }, 503);
  const day = picassoDay(), key = 'focus:' + day;
  try {
    if (request.method === 'POST') {
      const data = await readBody(request);
      const minutes = Number(data?.minutes);
      if (![25, 50].includes(minutes)) return json({ error: 'bad_request' }, 400);
      const limitKey = 'focus-limit:' + day + ':' + await visitorCode(request, day);
      const [count] = await run([['INCR', limitKey], ['EXPIRE', limitKey, 172800]]);
      if (Number(count?.result) > 30) {
        const [now] = await run([['GET', key]]);
        return json({ minutes: Number(now?.result) || 0 }, 429);
      }
      const out = await run([['INCRBY', key, minutes], ['EXPIRE', key, KEEP_DAYS]]);
      return json({ minutes: Number(out?.[0]?.result) || 0 }, 200, { 'Cache-Control': 'no-store' });
    }
    if (request.method !== 'GET') return json({ error: 'method' }, 405);
    const [now] = await run([['GET', key]]);
    return json({ minutes: Number(now?.result) || 0 }, 200, { 'Cache-Control': 'no-store' });
  } catch { return json({ minutes: 0 }, 503); }
}

// Pretend snacks for the cartoon fish, earned by finishing a focus session. Each network can add at most 30 a day.
async function snackApi(request) {
  const run = store();
  if (!run) return json({ snacks: 0 }, 503);
  const day = picassoDay(), key = 'snacks:' + day;
  try {
    if (request.method === 'POST') {
      const limitKey = 'snack-limit:' + day + ':' + await visitorCode(request, day);
      const [count] = await run([['INCR', limitKey], ['EXPIRE', limitKey, 172800]]);
      if (Number(count?.result) > 30) {
        const [now] = await run([['GET', key]]);
        return json({ snacks: Number(now?.result) || 0, limit: true }, 429);
      }
      const out = await run([['INCR', key], ['EXPIRE', key, KEEP_DAYS]]);
      return json({ snacks: Number(out?.[0]?.result) || 0 }, 200, { 'Cache-Control': 'no-store' });
    }
    if (request.method !== 'GET') return json({ error: 'method' }, 405);
    const [now] = await run([['GET', key]]);
    return json({ snacks: Number(now?.result) || 0 }, 200, { 'Cache-Control': 'no-store' });
  } catch { return json({ snacks: 0 }, 503); }
}

// Visits per country, for /statistics. Vercel tells us the visitor's country.
// Each network counts once a day. To know that, a one-way code (not the address) is kept for 2 days.
const BOTS = /bot|crawl|spider|headless|preview|lighthouse|vercel/i;
function deviceOf(ua) { return /mobi|android|iphone|ipad|tablet/i.test(ua) ? 'phone' : 'computer'; }
// Only a group name is kept, never the full address the visitor came from.
function sourceOf(host, own) {
  const h = String(host || '').toLowerCase().replace(/^www\./, '').slice(0, 100);
  const is = (...names) => names.some((n) => h === n || h.endsWith('.' + n));
  if (!h || h === own) return 'direct';
  if (is('youtube.com', 'youtu.be')) return 'youtube';
  if (/(^|\.)(google|bing|yahoo|duckduckgo|ecosia|brave)\./.test(h)) return 'search';
  if (is('github.com')) return 'github';
  if (is('ko-fi.com')) return 'kofi';
  if (is('reddit.com', 'instagram.com', 'facebook.com', 't.co', 'x.com', 'tiktok.com', 'linkedin.com', 'lnkd.in', 'discord.com', 'telegram.org', 't.me')) return 'social';
  return 'other';
}
// The last 30 dates in Picasso's home town, oldest first.
function lastDays(today) {
  const end = Date.parse(today + 'T12:00:00Z');
  return Array.from({ length: 30 }, (_, i) => new Date(end - (29 - i) * 86400000).toISOString().slice(0, 10));
}
async function visitsApi(request) {
  const run = store();
  if (!run) return json({ ready: false }, 503);
  const day = picassoDay(), monthKey = 'visits:' + day.slice(0, 7);
  try {
    if (request.method === 'POST') {
      const own = new URL(request.url), origin = request.headers.get('origin');
      if (origin && origin !== own.origin) return json({ error: 'origin' }, 403);
      const ua = request.headers.get('user-agent') || '';
      if (BOTS.test(ua)) return json({ ok: true });
      const body = await readBody(request);
      const seenKey = 'visit-seen:' + day + ':' + await visitorCode(request, day);
      const [seen] = await run([['SET', seenKey, '1', 'NX', 'EX', '172800']]);
      if (seen?.result === 'OK') {
        const raw = (request.headers.get('x-vercel-ip-country') || '').toUpperCase();
        const country = /^[A-Z]{2}$/.test(raw) ? raw : 'XX';
        await run([
          ['HINCRBY', monthKey, country, 1], ['EXPIRE', monthKey, KEEP_DAYS], ['HINCRBY', 'visits:all', country, 1],
          ['HINCRBY', 'visits-places:' + day, country, 1], ['EXPIRE', 'visits-places:' + day, 172800],
          ['INCR', 'visits-day:' + day], ['EXPIRE', 'visits-day:' + day, KEEP_DAYS],
          ['HINCRBY', 'visits:device', deviceOf(ua), 1],
          ['HINCRBY', 'visits:source', sourceOf(body?.from, own.hostname), 1]
        ]);
      }
      return json({ ok: true }, 200, { 'Cache-Control': 'no-store' });
    }
    if (request.method !== 'GET') return json({ error: 'method' }, 405);
    const days = lastDays(day), kinds = ['visits-day:', 'focus:', 'snacks:', 'answers:'];
    const out = await run([
      ['HGETALL', monthKey], ['HGETALL', 'visits:all'], ['HGETALL', 'visits:device'], ['HGETALL', 'visits:source'],
      ['MGET', ...kinds.flatMap((k) => days.map((d) => k + d))],
      ['ZCOUNT', PRESENCE_KEY, Date.now() - 150000, '+inf'],
      ['HGETALL', 'visits-places:' + day]
    ]);
    const read = (res) => {
      const r = res?.result || [], o = {};
      for (let i = 0; i + 1 < r.length; i += 2) o[r[i]] = Number(r[i + 1]) || 0;
      return o;
    };
    const nums = (out[4]?.result || []).map((n) => Number(n) || 0);
    const row = (i) => days.map((_, d) => nums[i * 30 + d] || 0);
    return json({
      ready: true, here: Number(out[5]?.result) || 0,
      today: read(out[6]), month: read(out[0]), all: read(out[1]), device: read(out[2]), source: read(out[3]),
      days, visits: row(0), focus: row(1), snacks: row(2), answers: row(3)
    }, 200, { 'Cache-Control': 'public, s-maxage=60' });
  } catch { return json({ ready: false }, 503); }
}

// Where Picasso spends his time, for /tank. The Pi sends counts for a 16 x 12 grid every 10 minutes.
// The first Pi to send makes the secret: only a one-way code of it is kept, and later messages must match.
// If that Pi is silent for 30 days, a new one can take its place.
const CELLS = 192;
async function tankApi(request) {
  const run = store();
  if (!run) return json({ ready: false }, 503);
  const day = picassoDay();
  const parse = (x) => { try { return JSON.parse(x) || {}; } catch { return {}; } };
  const clean = (o) => ({ cells: Array.from({ length: CELLS }, (_, i) => Number(o?.cells?.[i]) || 0), checks: Number(o?.checks) || 0 });
  // Not Picasso: the black wall in the top right corner (part 31), and any part with far more than all the parts around it. A real fish also passes the places beside it.
  // The saved numbers stay as they are, only the shown ones are corrected.
  const WALL = 31;
  const tidy = (o) => {
    const c = clean(o), all = c.cells.reduce((a, b) => a + b, 0);
    const around = (i) => { let m = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const a = i % 16 + x, b = Math.floor(i / 16) + y; if ((x || y) && a >= 0 && a < 16 && b >= 0 && b < 12) m = Math.max(m, c.cells[b * 16 + a]); } return m; };
    return { cells: c.cells.map((n, i) => { const m = around(i); return n > m && (i === WALL || (n > 40 && n > all * .02 && n > m * 5)) ? m : n; }), checks: c.checks };
  };
  // The snail: [seconds, x, y] on a 640 x 480 picture, and a 1 at the end when it was on the front glass. Shown: the last day, or at least the last place.
  const point = (p) => Array.isArray(p) && (p.length === 3 || (p.length === 4 && p[3] === 1)) && p.every(Number.isInteger) && p[1] >= 0 && p[1] <= 640 && p[2] >= 0 && p[2] <= 480;
  const trail = (list) => { const l = Array.isArray(list) ? list.filter(point) : [], t = Date.now() / 1000 - 86400, d = l.filter((p) => p[0] > t); return d.length ? d : l.slice(-1); };
  // Every day is kept by itself, for about one year. Snail: '2026-12-23' -> [[seconds, x, y], ...]. Picasso: '2026-12-23' -> { cells, checks }.
  const DAYS = 'tank:snaildays', FISH = 'tank:fishdays', TRIPS = 'tank:trips', KEEP = 366, calgary = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' });
  const dayOf = (p) => calgary.format(new Date(p[0] * 1000));
  // Only the parts where it was really seen: a jump after a long time is not counted.
  const crawled = (l) => Math.round(l.slice(1).reduce((sum, p, i) => { const q = l[i], far = Math.hypot(p[1] - q[1], p[2] - q[2]); return sum + (p[0] - q[0] > 600 && far > 35 ? 0 : far); }, 0));
  const points = (x) => { const l = parse(x); return Array.isArray(l) ? l.filter(point) : []; };
  try {
    if (request.method === 'GET') {
      const one = new URL(request.url).searchParams.get('day');
      if (one !== null) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(one)) return json({ error: 'bad_request' }, 400);
        const [res, fish] = await run([['HGET', DAYS, one], ['HGET', FISH, one]]);
        return json({ ready: true, day: one, snail: points(res?.result), fish: tidy(parse(fish?.result)) }, 200, { 'Cache-Control': 'public, s-maxage=60' });
      }
      const [res, names, fish, far] = await run([['GET', 'tank:map2'], ['HKEYS', DAYS], ['HKEYS', FISH], ['HGETALL', TRIPS]]), saved = parse(res?.result);
      const flat = Array.isArray(far?.result) ? far.result : [], trips = {};     // how far the snail crawled each day, in pixels
      for (let i = 0; i + 1 < flat.length; i += 2) if (Number(flat[i + 1]) > 0) trips[flat[i]] = Number(flat[i + 1]);
      const sorted = (r) => (Array.isArray(r?.result) ? r.result : []).sort();
      return json({ ready: true, day, days: sorted(names), fishDays: sorted(fish), today: tidy(saved.day === day ? saved.today : null), all: tidy(saved.all), snail: trail(saved.snail), trips }, 200, { 'Cache-Control': 'public, s-maxage=60' });
    }
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    const raw = await request.text();
    if (raw.length > 4000) return json({ error: 'too_large' }, 413);
    const d = parse(raw), whole = (n) => Number.isInteger(n) && n >= 0 && n <= 50000;
    if (typeof d.key !== 'string' || d.key.length < 32 || d.key.length > 100 || !whole(d.checks) || d.checks < 1
      || !Array.isArray(d.cells) || d.cells.length !== CELLS || !d.cells.every(whole)
      || d.cells.reduce((a, b) => a + b, 0) > d.checks) return json({ error: 'bad_request' }, 400);
    const now = Date.now() / 1000, snail = d.snail === undefined ? [] : d.snail;
    if (!Array.isArray(snail) || snail.length > 60 || !snail.every((p) => point(p) && p[0] > now - 172800 && p[0] < now + 600)) return json({ error: 'bad_request' }, 400);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('picasso-pi:' + d.key));
    const code = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const [, owner, res] = await run([['SET', 'tank:owner', code, 'NX', 'EX', 2592000], ['GET', 'tank:owner'], ['GET', 'tank:map2']]);
    if (owner?.result !== code) return json({ error: 'unauthorized' }, 401);
    if (d.v !== 2) return json({ ok: true, ignored: true }); // older Pi code sometimes counted the light bar as Picasso
    const saved = parse(res?.result);
    const add = (o) => { const c = clean(o); return { cells: c.cells.map((n, i) => n + d.cells[i]), checks: c.checks + d.checks }; };
    const recent = Array.isArray(saved.snail) ? saved.snail.filter(point) : [], touched = [...new Set(snail.map(dayOf))], more = [];
    if (touched.length) {
      const had = await run([...touched.map((x) => ['HGET', DAYS, x]), ['HKEYS', DAYS]]);
      touched.forEach((x, i) => {
        const byTime = new Map([...points(had[i]?.result), ...recent, ...snail].filter((p) => dayOf(p) === x).map((p) => [p[0], p]));
        const all = [...byTime.values()].sort((a, b) => a[0] - b[0]).slice(-1500);
        more.push(['HSET', DAYS, x, JSON.stringify(all)], ['HSET', TRIPS, x, String(crawled(all))]);
      });
      const names = had[touched.length]?.result, old = Array.isArray(names) ? names.sort().slice(0, -KEEP) : [];
      if (old.length) more.push(['HDEL', DAYS, ...old], ['HDEL', TRIPS, ...old]);
    }
    const today = add(saved.day === day ? saved.today : null);
    if (saved.day !== day) {            // the first counts of a new day: keep yesterday, and forget what is older than a year
      if (saved.day && saved.today) more.push(['HSET', FISH, saved.day, JSON.stringify(clean(saved.today))]);
      const before = recent.filter((p) => dayOf(p) === saved.day);
      if (before.length > 1) more.push(['HSETNX', TRIPS, saved.day, String(crawled(before))]);
      const [had] = await run([['HKEYS', FISH]]), old = Array.isArray(had?.result) ? had.result.sort().slice(0, 1 - KEEP) : [];
      if (old.length) more.push(['HDEL', FISH, ...old]);
    }
    await run([
      ...more,
      ['HSET', FISH, day, JSON.stringify(today)],
      ['SET', 'tank:map2', JSON.stringify({ day, today, all: add(saved.all), snail: [...recent, ...snail].slice(-400) })],
      ['EXPIRE', 'tank:owner', 2592000]
    ]);
    return json({ ok: true });
  } catch { return json({ ready: false }, 503); }
}

export default async function middleware(request) {
  const path = new URL(request.url).pathname;
  if (path === '/api/totals' && request.method === 'GET') return totals();
  if (path === '/api/kofi' && request.method === 'POST') return kofi(request);
  if (path === '/api/chat') return chatApi.fetch(request);
  if (path === '/api/presence' && request.method === 'POST') return presence(request);
  if (path === '/api/presence' && request.method === 'GET') return presenceCount();
  if (path === '/api/tank') return tankApi(request);
  if (path === '/api/visits') return visitsApi(request);
  if (path === '/api/focus') return focusApi(request);
  if (path === '/api/snack') return snackApi(request);
  if (path === '/api/thanks' && request.method === 'GET') return thanksList();
  if (path === '/api/video-lines' && request.method === 'GET') {
    return new URL(request.url).searchParams.has('id') ? videoStatus(request) : videoLines();
  }
  if (path === '/api/video-lines' && request.method === 'POST') return videoReport(request);
  return new Response('Not found', { status: 404 });
}

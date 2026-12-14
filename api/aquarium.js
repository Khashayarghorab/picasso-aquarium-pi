// Public read-only bridge. The private Pi dashboard is never proxied here.
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers });

export async function GET() {
  const raw = process.env.CAMERA_GATEWAY_URL;
  if (!raw) return json({ connected: false, message: 'Camera gateway not configured' });
  try {
    const base = new URL(raw);
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.pathname !== '/') {
      return json({ connected: false, message: 'Camera gateway misconfigured' }, 503);
    }
    const response = await fetch(new URL('/api/aquarium', base), {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Camera gateway unavailable');
    const data = await response.json();
    if (data.camera_live !== true || !Number.isFinite(Date.parse(data.updated_at))) {
      return json({ connected: false, message: 'Camera offline' });
    }
    const photo = new URL('/snapshot.jpg', base);
    photo.searchParams.set('v', data.updated_at);
    return json({ connected: true, camera_live: true, updated_at: data.updated_at, photo: photo.href });
  } catch {
    return json({ connected: false, message: 'Camera gateway unavailable' }, 503);
  }
}

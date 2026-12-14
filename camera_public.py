"""Read-only aquarium photo gateway for an HTTPS tunnel.

Expose this port, never the private dashboard on port 8000. The only public
paths are /health, /api/aquarium, and /snapshot.jpg.
"""
import argparse
import json
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore, Lock
from urllib.parse import urlsplit
from urllib.request import urlopen

LOCAL = 'http://127.0.0.1:8000'
viewers = BoundedSemaphore(8)
cache_lock = Lock()
cache = {'image': None, 'updated_at': None, 'captured': 0.0}


def latest_photo():
    with cache_lock:
        if cache['image'] is not None and time.monotonic() - cache['captured'] < 30:
            return cache['image'], cache['updated_at']
        with urlopen(LOCAL + '/api/health', timeout=4) as response:
            health = json.load(response)
        if not health.get('live'):
            raise RuntimeError('Camera offline')
        with urlopen(LOCAL + '/snapshot.jpg', timeout=5) as response:
            image = response.read(400001)
        if len(image) > 400000 or not image.startswith(b'\xff\xd8') or not image.endswith(b'\xff\xd9'):
            raise RuntimeError('Invalid camera photo')
        cache.update(image=image, updated_at=datetime.now(timezone.utc).isoformat(), captured=time.monotonic())
        return cache['image'], cache['updated_at']


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, content_type, status=200):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/health':
            self.reply(b'camera gateway ready', 'text/plain; charset=utf-8')
            return
        if path not in ('/api/aquarium', '/snapshot.jpg'):
            self.reply(b'Not found', 'text/plain; charset=utf-8', 404)
            return
        if not viewers.acquire(blocking=False):
            self.reply(b'Busy', 'text/plain; charset=utf-8', 503)
            return
        try:
            image, updated_at = latest_photo()
            if path == '/snapshot.jpg':
                self.reply(image, 'image/jpeg')
            else:
                self.reply(json.dumps({'camera_live': True, 'updated_at': updated_at}).encode(), 'application/json')
        except (OSError, RuntimeError, ValueError, TimeoutError):
            self.reply(json.dumps({'camera_live': False}).encode(), 'application/json', 503)
        finally:
            viewers.release()

    def do_POST(self):
        self.reply(b'Not found', 'text/plain; charset=utf-8', 404)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8001)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print(f'Public photo gateway ready on 127.0.0.1:{args.port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()

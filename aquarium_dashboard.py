#!/usr/bin/env python3
"""Aquarium camera dashboard. Run with system Python on the Raspberry Pi."""
import io
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

PAGE = r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aquarium · Live dashboard</title>
<style>
:root{color-scheme:dark;--bg:#08151b;--card:#10252d;--line:#27414a;--ink:#e8f5f5;--muted:#9bb8bf;--accent:#65e0bb}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top right,#123e46,transparent 55%),var(--bg);color:var(--ink);font:16px system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:36px 24px}header{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:32px}.eyebrow{color:var(--accent);font-size:12px;font-weight:700;letter-spacing:3px}h1{font-size:36px;margin:8px 0}p{color:var(--muted);line-height:1.6}.status{border:1px solid var(--line);border-radius:30px;padding:10px 16px;font-size:14px}.layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(270px,1fr);gap:22px}.card{background:var(--card);border:1px solid var(--line);border-radius:20px;overflow:hidden}.pad{padding:22px}.camera{background:#030a0e;position:relative;display:flex;align-items:center;justify-content:center;min-height:240px}.camera img{display:block;width:100%;aspect-ratio:4/3;object-fit:contain}.camera:fullscreen img{height:100vh;width:100vw}.badge{position:absolute;left:16px;top:16px;background:#08151bce;padding:7px 12px;border-radius:20px;font-size:12px;letter-spacing:1px}.controls{display:flex;gap:10px;flex-wrap:wrap;padding:18px}button,.button{font:inherit;font-size:14px;font-weight:600;border:1px solid var(--line);background:#193640;color:var(--ink);border-radius:10px;padding:11px 16px;cursor:pointer;text-decoration:none;display:inline-block}button:hover,.button:hover{border-color:var(--accent)}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.primary{background:var(--accent);color:#09241e}h2{font-size:19px;margin:0 0 16px}h3{font-size:15px;margin:0 0 7px}.stack{display:grid;gap:20px}.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.task{padding:17px 0;border-top:1px solid var(--line)}.task p{font-size:13px;margin:0 0 12px}.small{font-size:12px;color:var(--muted)}input,textarea{background:#091b22;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:inherit;padding:10px;width:100%}input[type=number]{width:76px}textarea{resize:vertical;min-height:110px}label{display:block;color:var(--muted);font-size:13px;margin:12px 0 7px}.below{margin-top:22px}.notice{color:var(--accent);font-size:14px;min-height:22px;margin:0 18px 16px}footer{font-size:12px;color:var(--muted);padding-top:26px}.empty{border:1px dashed var(--line);border-radius:10px;padding:14px;color:var(--muted);font-size:14px}@media(max-width:800px){.layout{grid-template-columns:1fr}main{padding:22px 16px}h1{font-size:29px}header{align-items:flex-start}.status{font-size:12px;padding:9px}}
.camera img{transform:rotate(180deg)}
.badge{z-index:1}
</style></head><body><main>
<header><div><div class="eyebrow">YOUR UNDERWATER WORLD</div><h1>Aquarium dashboard</h1><p style="margin:0">A little closer to life below the surface.</p></div><div class="status" id="status" role="status">Connecting…</div></header>
<div class="layout"><section><div class="card"><div class="camera" id="camera"><span class="badge">CAMERA 01 · AQUARIUM</span><img id="feed" src="/stream.mjpg" alt="Live aquarium camera"></div><div class="controls"><a class="button primary" href="/snapshot.jpg" download="aquarium.jpg">Download snapshot</a><button id="fullscreen">Fullscreen</button><button id="reconnect">Reconnect</button></div><p class="notice" id="message" role="status"></p></div>
<div class="card pad below"><h2>Tank notes</h2><label for="notes">Observations, maintenance, and things to remember</label><textarea id="notes" placeholder="Plants trimmed, filter checked, new growth…" maxlength="10000"></textarea><div class="row" style="margin-top:12px"><span class="small">Saved only in this browser.</span><button id="save">Save notes</button></div></div></section>
<aside class="stack"><section class="card pad"><h2>Care log</h2><div class="task"><h3>Feeding</h3><p id="fed">No feeding logged yet.</p><button id="feedlog">Log feeding now</button></div><div class="task"><h3>Water change</h3><p id="changed">No water change logged yet.</p><button id="changelog">Log water change</button></div><label for="interval">Water-change reminder interval (days)</label><input id="interval" type="number" min="1" max="365" value="7"><p class="small" id="due"></p><p class="small">Choose a schedule suited to your tank. Logs and reminders stay in this browser; notifications appear here while this page is open.</p></section>
<section class="card pad"><h2>Water conditions</h2><div class="empty">No water sensors connected.</div><p class="small">Temperature and water-quality readings will appear here only after suitable sensors are installed.</p></section>
<section class="card pad"><h2>Camera connection</h2><div class="row"><span class="small">Last frame received</span><span id="age">—</span></div><p class="small">Keep this dashboard on your trusted home network. The camera stream has no login.</p></section></aside></div>
<footer>AQUARIUM · Powered by your Raspberry Pi</footer></main>
<script>
const $=id=>document.getElementById(id);let state={};
try{state=JSON.parse(localStorage.getItem('aquarium-care-v1')||'{}')||{}}catch(e){}
function message(text){$('message').textContent=text}
function persist(){try{localStorage.setItem('aquarium-care-v1',JSON.stringify(state));return true}catch(e){message('Browser storage unavailable. Changes cannot be saved.');return false}}
function render(){for(const [key,id,label] of [['fed','fed','Last feeding'],['changed','changed','Last water change']]){if(state[key])$(id).textContent=label+': '+new Date(state[key]).toLocaleString()}
if(state.changed){const days=Math.floor((Date.now()-state.changed)/86400000),left=(state.interval||7)-days;$('due').textContent=left<=0?'Water-change reminder is due.':'Next reminder in '+left+' day(s).'}else{$('due').textContent='Log a water change to start the reminder.'}}
$('notes').value=state.notes||'';$('interval').value=state.interval||7;render();setInterval(render,60000);
$('save').onclick=()=>{state.notes=$('notes').value;if(persist())message('Notes saved in this browser.')};
for(const [id,key] of [['feedlog','fed'],['changelog','changed']])$(id).onclick=()=>{state[key]=Date.now();persist();render()};
$('interval').onchange=()=>{const value=Number($('interval').value);if(!Number.isInteger(value)||value<1||value>365){$('interval').value=state.interval||7;return}state.interval=value;persist();render()};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('camera').requestFullscreen()}catch(e){message('Fullscreen is unavailable in this browser.')}};
$('reconnect').onclick=()=>{$('feed').src='/stream.mjpg?t='+Date.now();message('Reconnecting to the camera…')};
$('feed').onerror=()=>message('Video interrupted. Try Reconnect.');
async function status(){try{const r=await fetch('/api/status',{cache:'no-store',signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error();const s=await r.json();$('status').textContent=s.live?'● Camera online':'● Waiting for camera';$('age').textContent=s.age===null?'—':s.age+'s ago'}catch(e){$('status').textContent='● Disconnected';$('age').textContent='—'}}status();setInterval(status,5000);
</script></body></html>'''


class Frames(io.BufferedIOBase):
    def __init__(self):
        self.condition = threading.Condition()
        self.frame = None
        self.updated = None
        self.sequence = 0

    def write(self, buf):
        with self.condition:
            self.frame = bytes(buf)
            self.updated = time.monotonic()
            self.sequence += 1
            self.condition.notify_all()
        return len(buf)


frames = Frames()


class Handler(BaseHTTPRequestHandler):
    def reply(self, content, kind, code=200, download=False):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if download:
            self.send_header('Content-Disposition', 'attachment; filename="aquarium.jpg"')
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        try:
            if path in ('/', '/index.html'):
                self.reply(PAGE.encode(), 'text/html; charset=utf-8')
            elif path == '/api/status':
                with frames.condition:
                    age = None if frames.updated is None else round(time.monotonic() - frames.updated, 1)
                self.reply(json.dumps({'live': age is not None and age < 5, 'age': age}).encode(), 'application/json')
            elif path == '/snapshot.jpg':
                with frames.condition:
                    frame = frames.frame
                if frame:
                    self.reply(frame, 'image/jpeg', download=True)
                else:
                    self.reply(b'Camera is not ready. Try again shortly.', 'text/plain', 503)
            elif path == '/stream.mjpg':
                self.send_response(200)
                self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=FRAME')
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                sequence = -1
                while True:
                    with frames.condition:
                        ready = frames.condition.wait_for(lambda: frames.frame is not None and frames.sequence != sequence, timeout=15)
                        if not ready:
                            return
                        frame, sequence = frames.frame, frames.sequence
                    self.wfile.write(b'--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: ' + str(len(frame)).encode() + b'\r\n\r\n' + frame + b'\r\n')
            else:
                self.reply(b'Not found', 'text/plain', 404)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass


def main():
    from picamera2 import Picamera2
    from picamera2.encoders import MJPEGEncoder
    from picamera2.outputs import FileOutput
    camera = Picamera2()
    camera.configure(camera.create_video_configuration(main={'size': (640, 480)}))
    server = ThreadingHTTPServer(('0.0.0.0', 8000), Handler)
    try:
        camera.start_recording(MJPEGEncoder(), FileOutput(frames))
        print('Aquarium dashboard ready on port 8000. Press Ctrl+C to stop.', flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        camera.close()


if __name__ == '__main__':
    main()

"""Aquarium dashboard v2; system Python, same Picamera2 installation as v1."""
import argparse
import json
import math
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit
from http.server import ThreadingHTTPServer
import aquarium_dashboard as core
from aquarium_sensors import SensorStation

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'aquarium.sqlite3'
START = time.monotonic()
SENSORS = SensorStation()

@contextmanager
def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()

def initialize():
    with connect() as db:
        db.executescript('''CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, at REAL NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS readings(id INTEGER PRIMARY KEY, at REAL NOT NULL, metric TEXT NOT NULL, value REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
        INSERT OR IGNORE INTO settings VALUES('name','My aquarium');
        INSERT OR IGNORE INTO settings VALUES('interval','7');
        INSERT OR IGNORE INTO settings VALUES('notes','');''')

def state():
    with connect() as db:
        return {'settings':dict((r['key'],r['value']) for r in db.execute('SELECT * FROM settings')),
                'last_care':{kind:db.execute('SELECT MAX(at) FROM events WHERE kind=?',(kind,)).fetchone()[0] for kind in ('Feeding','Water change')},
                'events':[dict(r) for r in db.execute('SELECT * FROM events ORDER BY at DESC,id DESC LIMIT 100')],
                'readings':[dict(r) for r in db.execute('SELECT * FROM readings ORDER BY at DESC,id DESC LIMIT 500')]}

class Handler(core.Handler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ('/', '/index.html'):
            self.reply((ROOT/'aquarium_pro.html').read_bytes(),'text/html; charset=utf-8')
        elif path == '/aquarium_simple.js':
            self.reply((ROOT/'aquarium_simple.js').read_bytes(),'text/javascript; charset=utf-8')
        elif path == '/api/data':
            self.reply(json.dumps(state()).encode(),'application/json')
        elif path == '/api/export':
            with connect() as db:
                data=state()
                data['events']=[dict(r) for r in db.execute('SELECT * FROM events ORDER BY at')]
                data['readings']=[dict(r) for r in db.execute('SELECT * FROM readings ORDER BY at')]
            self.reply(json.dumps(data,indent=2).encode(),'application/json')
        elif path == '/api/health':
            with core.frames.condition:
                age=None if core.frames.updated is None else round(time.monotonic()-core.frames.updated,1)
            self.reply(json.dumps({'live':age is not None and age<5,'age':age,'uptime':int(time.monotonic()-START),
                                  'sensors':SENSORS.status()}).encode(),'application/json')
        elif path == '/snapshot.jpg' and (core.frames.updated is None or time.monotonic()-core.frames.updated>=5):
            self.reply(b'No fresh camera frame. Restart the camera before taking a snapshot.','text/plain',503)
        else:
            super().do_GET()

    def do_POST(self):
        # Only same-origin JSON writes. No GPIO or equipment control is exposed.
        origin=self.headers.get('Origin')
        if origin and origin != 'http://'+self.headers.get('Host',''):
            self.reply(b'Origin rejected','text/plain',403);return
        if self.headers.get('Content-Type','').split(';')[0] != 'application/json':
            self.reply(b'JSON required','text/plain',415);return
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=20000: raise ValueError('Invalid request size')
            data=json.loads(self.rfile.read(length))
            if not isinstance(data,dict): raise ValueError('Expected an object')
            path=urlsplit(self.path).path
            with connect() as db:
                if path=='/api/events':
                    kind=data.get('kind');note=data.get('note','')
                    if kind not in ('Feeding','Water change','Filter maintenance','Observation'): raise ValueError('Invalid event type')
                    if not isinstance(note,str) or len(note)>1000: raise ValueError('Note too long')
                    db.execute('INSERT INTO events(at,kind,note) VALUES(?,?,?)',(time.time(),kind,note))
                elif path=='/api/readings':
                    metric=data.get('metric');value=data.get('value')
                    limits={'Temperature':(-5,50),'pH':(0,14),'Ammonia':(0,100),'Nitrite':(0,100),'Nitrate':(0,1000)}
                    if metric not in limits or isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value): raise ValueError('Invalid reading')
                    lo,hi=limits[metric]
                    if not lo<=value<=hi: raise ValueError('Reading outside accepted input range')
                    db.execute('INSERT INTO readings(at,metric,value) VALUES(?,?,?)',(time.time(),metric,value))
                elif path=='/api/settings':
                    for key,value in data.items():
                        if key not in ('name','interval','notes') or not isinstance(value,str): raise ValueError('Invalid setting')
                        if key=='interval' and (not value.isdigit() or not 1<=int(value)<=365): raise ValueError('Interval must be 1–365 days')
                        if len(value)>(10000 if key=='notes' else 80): raise ValueError('Setting too long')
                        db.execute('UPDATE settings SET value=? WHERE key=?',(value,key))
                elif path=='/api/delete':
                    table=data.get('table');ident=data.get('id')
                    if table not in ('events','readings') or type(ident) is not int: raise ValueError('Invalid record')
                    db.execute('DELETE FROM '+table+' WHERE id=?',(ident,))
                else:
                    self.reply(b'Not found','text/plain',404);return
            self.reply(b'{"ok":true}','application/json')
        except (ValueError,TypeError,json.JSONDecodeError) as e:
            self.reply(json.dumps({'error':str(e)}).encode(),'application/json',400)
        except sqlite3.Error:
            self.reply(b'{"error":"Could not save data. Check Pi storage."}','application/json',500)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');parser.add_argument('--port',type=int,default=8000);parser.add_argument('--no-camera',action='store_true',help='Leave the camera free for the YouTube stream');args=parser.parse_args()
    initialize()
    server=ThreadingHTTPServer(('127.0.0.1' if args.preview else '0.0.0.0',args.port),Handler)
    camera=None
    try:
        if not args.preview and not args.no_camera:
            from picamera2 import Picamera2
            from picamera2.encoders import MJPEGEncoder
            from picamera2.outputs import FileOutput
            camera=Picamera2()
            camera.configure(camera.create_video_configuration(main={'size':(640,480)}))
            camera.start_recording(MJPEGEncoder(),FileOutput(core.frames))
        print(f'Aquarium Pro ready on port {args.port}. Ctrl+C to stop.',flush=True)
        server.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        server.server_close()
        if camera: camera.close()
        SENSORS.close()

if __name__=='__main__': main()

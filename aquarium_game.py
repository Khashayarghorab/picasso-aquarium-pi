"""Public-facing aquarium game. No camera, GPIO, or private dashboard routes."""
import json
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'aquarium_game.sqlite3'
CATALOG = {'plant': ('Sea plant', 10), 'rock': ('Rainbow rock', 15), 'castle': ('Tiny castle', 30)}

@contextmanager
def connection():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()

def init():
    with connection() as db:
        db.executescript('''CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, name TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 20, food INTEGER NOT NULL DEFAULT 0, cleans INTEGER NOT NULL DEFAULT 0, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS actions(player_id TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(player_id,kind,day));
        CREATE TABLE IF NOT EXISTS inventory(player_id TEXT NOT NULL, item TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id,item));''')

def player_id(value):
    if not isinstance(value,str) or not re.fullmatch(r'[0-9a-f]{32}',value):
        raise ValueError('Invalid visitor ID')
    return value

def get_state(pid):
    day=time.strftime('%Y-%m-%d',time.gmtime())
    with connection() as db:
        p=db.execute('SELECT * FROM players WHERE id=?',(pid,)).fetchone()
        if p is None: raise ValueError('Visitor not found')
        inventory={r['item']:r['quantity'] for r in db.execute('SELECT item,quantity FROM inventory WHERE player_id=?',(pid,))}
        done=[r['kind'] for r in db.execute('SELECT kind FROM actions WHERE player_id=? AND day=?',(pid,day))]
        return {'name':p['name'],'coins':p['coins'],'food':p['food'],'cleans':p['cleans'],'inventory':inventory,'done':done,'catalog':CATALOG,
                'visitors':db.execute('SELECT COUNT(*) FROM players').fetchone()[0]}

def act(pid, kind, item=None):
    day=time.strftime('%Y-%m-%d',time.gmtime())
    with connection() as db:
        db.execute('BEGIN IMMEDIATE')
        if not db.execute('SELECT 1 FROM players WHERE id=?',(pid,)).fetchone(): raise ValueError('Visitor not found')
        if kind in ('feed','clean'):
            if db.execute('SELECT 1 FROM actions WHERE player_id=? AND kind=? AND day=?',(pid,kind,day)).fetchone(): raise ValueError('Already done today. Come back tomorrow!')
            db.execute('INSERT INTO actions VALUES(?,?,?)',(pid,kind,day))
            column='food' if kind=='feed' else 'cleans'
            db.execute(f'UPDATE players SET coins=coins+5,{column}={column}+1 WHERE id=?',(pid,))
        elif kind=='buy':
            if item not in CATALOG: raise ValueError('Unknown decoration')
            cost=CATALOG[item][1]
            if db.execute('UPDATE players SET coins=coins-? WHERE id=? AND coins>=?',(cost,pid,cost)).rowcount!=1: raise ValueError('Not enough coins')
            db.execute('INSERT INTO inventory VALUES(?,?,1) ON CONFLICT(player_id,item) DO UPDATE SET quantity=quantity+1',(pid,item))
        else: raise ValueError('Unknown action')
    return get_state(pid)

class Handler(BaseHTTPRequestHandler):
    def send(self,content,kind='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(content)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'")
        self.send_header('Referrer-Policy','no-referrer')
        self.end_headers()
        self.wfile.write(content)
    def do_GET(self):
        path=urlsplit(self.path).path
        try:
            if path=='/': self.send((ROOT/'aquarium_game.html').read_bytes(),'text/html; charset=utf-8')
            elif path=='/api/state': self.send(json.dumps(get_state(player_id(parse_qs(urlsplit(self.path).query).get('id',[''])[0]))).encode())
            else: self.send(b'{"error":"Not found"}',status=404)
        except ValueError as e: self.send(json.dumps({'error':str(e)}).encode(),status=400)
    def do_POST(self):
        try:
            origin=self.headers.get('Origin')
            if origin and origin!='http://'+self.headers.get('Host','') and origin!='https://'+self.headers.get('Host',''): raise ValueError('Origin rejected')
            if self.headers.get('Content-Type','').split(';')[0]!='application/json': raise ValueError('JSON required')
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=1000: raise ValueError('Invalid request size')
            data=json.loads(self.rfile.read(length))
            if not isinstance(data,dict): raise ValueError('Invalid request')
            path=urlsplit(self.path).path
            if path=='/api/join':
                name=data.get('name','Guest').strip()
                if not isinstance(name,str) or not 1<=len(name)<=24: raise ValueError('Name must be 1–24 characters')
                pid=secrets.token_hex(16)
                with connection() as db: db.execute('INSERT INTO players(id,name,created) VALUES(?,?,?)',(pid,name,time.time()))
                self.send(json.dumps({'id':pid,'state':get_state(pid)}).encode())
            elif path=='/api/action': self.send(json.dumps(act(player_id(data.get('id')),data.get('kind'),data.get('item'))).encode())
            else: self.send(b'{"error":"Not found"}',status=404)
        except (ValueError,TypeError,KeyError,json.JSONDecodeError) as e: self.send(json.dumps({'error':str(e)}).encode(),status=400)

def main():
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8001);args=parser.parse_args()
    init()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    print(f'Aquarium game listening on 127.0.0.1:{args.port}',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()

if __name__=='__main__': main()

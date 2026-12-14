"""Publish only an aquarium photo from the Pi to the public page.

Run alongside aquarium_pro.py. Requires only Python's standard library.
"""
import argparse
import base64
import json
import time
import os
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError


def fetch_json(path):
    with urlopen('http://127.0.0.1:8000' + path, timeout=8) as response:
        return json.load(response)


def collect():
    health = fetch_json('/api/health')
    payload = {'camera_live': bool(health.get('live'))}
    if payload['camera_live']:
        with urlopen('http://127.0.0.1:8000/snapshot.jpg', timeout=8) as response:
            jpeg = response.read(400001)
        if len(jpeg) > 400000:
            raise ValueError('Snapshot is larger than 400 KB')
        payload['snapshot'] = base64.b64encode(jpeg).decode('ascii')
    return payload


def publish(url, token):
    body = json.dumps(collect()).encode('utf-8')
    request = Request(url.rstrip('/') + '/api/aquarium', body, {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
    }, method='POST')
    with urlopen(request, timeout=30) as response:
        result = json.load(response)
        if not result.get('ok'):
            raise RuntimeError('Upload was not accepted')
    print('Aquarium update sent', flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--once', action='store_true', help='Send one update and exit')
    parser.add_argument('--interval', type=int, default=90, help='Seconds between updates (minimum 60)')
    args = parser.parse_args()
    token = os.environ.get('AQUARIUM_UPLOAD_TOKEN', '')
    if not token:
        parser.error('Set AQUARIUM_UPLOAD_TOKEN first')
    url = os.environ.get('AQUARIUM_GAME_URL', 'https://little-aquarium-game.vercel.app')
    while True:
        try:
            publish(url, token)
        except (ValueError, URLError, HTTPError, OSError, RuntimeError, json.JSONDecodeError) as error:
            print(f'Update failed: {error}', flush=True)
            if args.once:
                raise SystemExit(1)
        if args.once:
            break
        time.sleep(max(args.interval, 60))


if __name__ == '__main__':
    main()

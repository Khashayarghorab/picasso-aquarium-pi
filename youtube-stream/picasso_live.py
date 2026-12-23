#!/usr/bin/env python3
"""Picasso's live stream, with a talking bubble on the video.

What it does:
  * Streams the Pi camera to YouTube Live (1280x960, 30 fps, hardware H.264).
  * Looks for Picasso in a tiny copy of the picture (by his blue and red colours).
  * Every 5 minutes Picasso says something (the bubble always follows him while
    he is in the picture):
      - he is in the picture  -> something motivating, in a bubble next to him
      - he is not in the picture -> something fun or motivating, in the corner
      - light off / too dark  -> "Zzz..."
  * When a visitor uses "Ask Picasso" on the website, the site writes one short, safe line.
    It is shown next to Picasso, but ONLY when he is in the picture.

Settings (in /etc/picasso-stream.env, all optional except the key):
  YOUTUBE_KEY=...        your stream key (never share it)
  FISH_SNAPS=0           stop saving a test picture every minute (~/picasso-snaps, newest 60)
  FISH_MEMORY=4          seconds to remember where Picasso was
  CAM_EV=0.5             camera brightness (0 = normal, 1 = brighter)
  BITRATE=4500000        video bits per second
  SAY_EVERY_MIN=5        minutes between Picasso's own sayings
  PI_TOKEN=...           secret shared with the website; saves visitors' questions in ~/picasso-questions
  PICASSO_SITE=https://picassos-aquarium.vercel.app

Test without the camera:
  python3 picasso_live.py --preview photo.jpg out.jpg "Some text"
"""
import csv
import json
import os
import random
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 960            # video size
LW, LH = 320, 240           # tiny copy used to find Picasso
SCALE = W / (LW // 2)       # chroma grid (160x120) -> video
TZ = ZoneInfo('America/Edmonton')
LIGHT_OFF_HOUR, LIGHT_ON_HOUR = 22, 7
SITE = os.environ.get('PICASSO_SITE', 'https://picassos-aquarium.vercel.app').rstrip('/')
SAY_EVERY = max(1, int(os.environ.get('SAY_EVERY_MIN', '5'))) * 60
POLL_EVERY = 10             # seconds between checks for new website lines
LINE_MAX_AGE = 180          # a website line waits at most 3 minutes for Picasso

MOTIVATION = [
    "You can do hard things. One small step at a time!",
    "I swim a little every day. You can study a little every day!",
    "Keep going! I'm cheering for you with both fins.",
    "Small steps still move you forward. Just like my tiny fins.",
    "Take a deep breath. Then do the next small thing.",
    "Focus for 25 minutes, then come watch me swim!",
    "Mistakes are just practice. Keep swimming!",
    "You've got this. I believe in you!",
    "Progress, not perfect. Let's keep going together.",
    "Drink some water! I live in it, so I know it's good.",
    "Put your phone away for a bit. I'll keep watch.",
    "One page, one problem, one step. You've got this!",
    "Every expert started as a beginner. Even me, at swimming!",
    "Stuck? Try the easiest part first.",
    "Your future self will thank you for this work.",
    "Done is better than perfect. Keep going!",
    "Rest is part of the work too. Stretch your fins!",
    "Hey you! Yes, you. You're doing great.",
    "Let's focus together. I'll swim, you work!",
    "Hard tasks get smaller once you start them.",
    "Five more minutes. You can do five more minutes!",
    "I'm so proud of you for showing up today.",
    "Slow is fine. Just don't stop.",
    "Big goals are just lots of small swims.",
    "You are stronger than you think. Fins up!",
    "Close one tab. Just one. You'll feel better.",
    "Breathe in... breathe out... now back to work!",
    "Every minute you focus counts. Keep it up!",
    "Today's work is tomorrow's success.",
    "You don't need to be perfect. You just need to start.",
    "I believe in you more than I believe in snacks. And I LOVE snacks.",
    "Tired? Stand up, stretch, then one more push!",
    "Nobody swims fast at first. Keep practicing!",
    "You are doing better than you think.",
    "One thing at a time. That's how I swim too.",
    "Your hard work is like a bubble nest. It grows slowly!",
    "Keep your eyes on your work. I'll keep my eyes on you!",
    "If it feels hard, you're learning. Keep going!",
    "Finish this part, then reward yourself!",
    "Let's make this hour count. Together!",
    "Don't wait to feel ready. Start now, feel ready later.",
    "A little progress every day adds up to big results.",
    "You've done hard things before. You can do this too!",
    "Stay with it. The best part is coming.",
    "Great job staying focused. I see you!",
]
FUN = [
    "I'm hiding right now. Can you find me?",
    "Playing hide and seek! I'll be back soon.",
    "I'm in my secret spot. Shh!",
    "Taking a little break behind the plants.",
    "Checking out my cave. It's very cozy in here!",
    "I'm on a top-secret fish mission. Back soon!",
    "Out of the picture, but still cheering for you!",
    "Is it snack time yet? Asking for a friend. The friend is me.",
    "I'm exploring the far side of my tank.",
    "Fish fact: I can breathe air from the top. Pretty cool, right?",
    "Fish fact: bettas build bubble nests. I'm a great builder!",
    "Be right back! Just swimming some laps.",
]
SLEEP = [
    "Zzz... zzz...",
    "Zzz... dreaming of snacks...",
    "Zzz... good night. See you in the morning...",
    "Shh... I'm sleeping. Zzz...",
    "Zzz... you should rest too...",
]


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


class Bag:
    """Picks lines in random order without repeating until all were used."""
    def __init__(self, items):
        self.items, self.left = list(items), []

    def pick(self):
        if not self.left:
            self.left = random.sample(self.items, len(self.items))
        return self.left.pop()


# ---------------------------------------------------------------- finding Picasso
class FishFinder:
    """Finds Picasso in the tiny YUV picture (Y is 240x320, U and V are 120x160).

    Two ways, so it still works when he looks almost black in a dark corner:
      1. Colour: his strong blue / violet body and red / pink fins.
      2. Movement: the finder slowly learns what the empty tank looks like.
         Something dark or bright that MOVES away from that picture is
         probably Picasso. Stones and gravel are dark too, but they don't move.
    A few checks in a row are needed before we say "found". After that he
    stays "found" for a while (FISH_MEMORY seconds) even if he stops moving.
    """
    BLUE_U = int(os.environ.get('FISH_BLUE', '18'))     # how blue a pixel must be (U - 128)
    TOP_ZONE = 0.15     # top of the picture: the light bar and water surface look blue there,
    TOP_BLUE = 40       # so only very blue or red pixels count in that strip
    RED_V = int(os.environ.get('FISH_RED', '12'))       # how red a pixel must be (V - 128)
    MOTION = int(os.environ.get('FISH_MOTION', '14'))   # how much brighter/darker than the empty tank
    MEMORY = float(os.environ.get('FISH_MEMORY', '4'))  # seconds to remember his last place
    NEAR = 260          # movement only counts this close (video px) to where he was last seen
    IGNORE_TOP = float(os.environ.get('FISH_IGNORE_TOP', '0.18'))  # water surface and light bar: ignore for movement
    MIN_Y = 16          # colour: ignore very dark pixels (dark pebbles, shadows)
    MIN_PIXELS = 9      # colour: coloured pixels needed in a 7x7 box
    MIN_MOVING = 14     # movement: moving pixels needed in a 7x7 box
    DARK_LEVEL = 28     # average brightness below this = lights off

    def __init__(self):
        self.hits = []
        self.pos = None
        self.how = ''
        self.seen_at = -1e9
        self.dark = False
        self.bg = None
        self.last_mask = None
        self.last_seen = None
        self.last_colour = -1e9

    @staticmethod
    def _densest(mask, k=7):
        """Where is the most 'on' pixels in a k x k box? -> (count, row, col)."""
        m = mask.astype(np.int32)
        ii = np.pad(m.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        box = ii[k:, k:] - ii[:-k, k:] - ii[k:, :-k] + ii[:-k, :-k]
        by, bx = divmod(int(box.argmax()), box.shape[1])
        return int(box[by, bx]), by + k // 2, bx + k // 2

    @staticmethod
    def _centre(mask, cy, cx):
        y0, y1 = max(cy - 12, 0), cy + 13
        x0, x1 = max(cx - 16, 0), cx + 17
        ys, xs = np.nonzero(mask[y0:y1, x0:x1])
        return ((xs.mean() + x0 + 0.5) * SCALE, (ys.mean() + y0 + 0.5) * SCALE)

    def update(self, Y, U, V, now=None):
        now = time.time() if now is None else now
        h, w = U.shape
        self.dark = float(Y.mean()) < self.DARK_LEVEL
        # brightness at the same size as U and V (average of each 2x2 block)
        yf = Y[: h * 2, : w * 2].reshape(h, 2, w, 2).mean(axis=(1, 3)).astype(np.float32)

        # 1. colour
        u = U.astype(np.int16) - 128
        v = V.astype(np.int16) - 128
        blue = u > self.BLUE_U                 # his blue / violet body
        red = (v > self.RED_V) & (u > -4)      # his red / pink fins (not brown or orange)
        colour = (blue | red) & (yf > self.MIN_Y)
        top = int(h * self.TOP_ZONE)
        colour[:top] = ((u[:top] > self.TOP_BLUE) | red[:top]) & (yf[:top] > self.MIN_Y)

        # 2. movement against the learned empty tank
        if self.bg is None or self.bg.shape != yf.shape:
            self.bg = yf.copy()
        diff = np.abs(yf - self.bg)
        moving = diff > self.MOTION
        moving[: int(h * self.IGNORE_TOP)] = False
        if moving.mean() > 0.15:               # the light changed: learn the tank again
            self.bg = yf.copy()
            moving[:] = False
        still = ~moving
        self.bg[still] += 0.03 * (yf[still] - self.bg[still])      # learn quickly where nothing moves
        self.bg[moving] += 0.01 * (yf[moving] - self.bg[moving])   # and slowly where something does

        self.last_mask = colour | moving
        found, spot, how = False, None, ''
        if not self.dark:
            if colour.mean() < 0.2:
                n, cy, cx = self._densest(colour)
                if n >= self.MIN_PIXELS:
                    found, spot, how = True, self._centre(colour, cy, cx), 'colour'
            # Movement is only a helper: it keeps following him into dark spots,
            # close to where colour last saw him. It never "finds" him far away,
            # so swaying plants or old shadows can't pull the bubble around.
            if not found and self.last_seen is not None and now - self.last_colour < 30:
                lx, ly = self.last_seen
                r = int(self.NEAR / SCALE)
                cx0, cy0 = int(lx / SCALE), int(ly / SCALE)
                near = np.zeros_like(moving)
                near[max(cy0 - r, 0):cy0 + r, max(cx0 - r, 0):cx0 + r] = True
                n, cy, cx = self._densest(moving & near)
                if n >= self.MIN_MOVING:
                    found, spot, how = True, self._centre(moving & near, cy, cx), 'moving'
        self.hits = (self.hits + [found])[-5:]
        if found and sum(self.hits) >= 3:
            self.pos, self.how, self.seen_at = spot, how, now
            self.last_seen = spot
            if how == 'colour':
                self.last_colour = now
        if now - self.seen_at > self.MEMORY:
            self.pos, self.how = None, ''
        return self.pos


# ---------------------------------------------------------------- drawing
def load_font(size, bold=True):
    names = ['DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf']
    folders = ['/usr/share/fonts/truetype/dejavu/', os.path.dirname(os.path.abspath(__file__)) + '/']
    for f in folders:
        for n in names:
            if os.path.exists(f + n):
                return ImageFont.truetype(f + n, size)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


STYLES = {
    #        bubble fill            text           name colour
    'talk': ((255, 255, 255, 236), (20, 32, 52), (37, 99, 235)),
    'fun':  ((255, 248, 225, 236), (60, 40, 10), (200, 110, 20)),
    'zzz':  ((18, 30, 64, 225), (215, 225, 255), (150, 175, 255)),
}


class Sprite:
    """A picture with transparency, ready to mix onto the video fast."""
    def __init__(self, rgba):
        a = rgba[:, :, 3:4].astype(np.uint16)
        self.pre = rgba[:, :, :3].astype(np.uint16) * a      # colour x alpha
        self.inv = (255 - a)                                  # how much video stays
        self.h, self.w = rgba.shape[:2]

    def draw(self, frame, x, y):
        x, y = int(x), int(y)
        fh, fw = frame.shape[:2]
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + self.w, fw), min(y + self.h, fh)
        if x1 <= x0 or y1 <= y0:
            return
        dst = frame[y0:y1, x0:x1, :3]
        pre = self.pre[y0 - y:y1 - y, x0 - x:x1 - x]
        inv = self.inv[y0 - y:y1 - y, x0 - x:x1 - x]
        dst[:] = ((pre + dst * inv + 128) >> 8).astype(np.uint8)


def make_bubble(text, style):
    fill, ink, name_ink = STYLES[style]
    font, head = load_font(30), load_font(22)
    pad, max_w, radius = 22, 470, 26
    probe = ImageDraw.Draw(Image.new('RGB', (1, 1)))
    words, lines, cur = text.split(), [], ''
    for wd in words:
        test = (cur + ' ' + wd).strip()
        if probe.textlength(test, font=font) <= max_w or not cur:
            cur = test
        else:
            lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    lines = lines[:4]
    line_h = 38
    text_w = max([probe.textlength(l, font=font) for l in lines] + [probe.textlength('Picasso', font=head)])
    w = int(text_w + pad * 2)
    h = int(pad + 28 + line_h * len(lines) + pad - 6)
    img = Image.new('RGBA', (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((6, 7, w + 6, h + 7), radius, fill=(0, 0, 0, 70))   # soft shadow
    d.rounded_rectangle((2, 2, w + 2, h + 2), radius, fill=fill)
    d.text((pad + 2, pad - 4), 'Picasso' if style != 'zzz' else 'Picasso (sleeping)', font=head, fill=name_ink)
    for i, l in enumerate(lines):
        d.text((pad + 2, pad + 26 + i * line_h), l, font=font, fill=ink)
    return Sprite(np.asarray(img)), fill


def make_tail(fill, down=True):
    img = Image.new('RGBA', (40, 30), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pts = [(0, 0), (40, 0), (14, 30)] if down else [(0, 30), (40, 30), (14, 0)]
    d.polygon(pts, fill=fill)
    return Sprite(np.asarray(img))


MOVE_AFTER = int(os.environ.get('BUBBLE_MOVE_AFTER', '90'))  # px Picasso must move before the bubble follows
GLIDE = float(os.environ.get('BUBBLE_GLIDE', '0.05'))          # how fast it glides (0.08 was fast)


class Speech:
    """What is on screen now, and where."""
    def __init__(self):
        self.lock = threading.Lock()
        self.body = None
        self.tails = None
        self.until = 0.0
        self.anchored = False
        self.target = None          # fish position (video pixels)
        self.cur = None             # smoothed bubble anchor

    def show(self, text, style, seconds, anchored):
        body, fill = make_bubble(text, style)
        tails = (make_tail(fill, True), make_tail(fill, False))
        with self.lock:
            self.body, self.tails = body, tails
            self.until = time.time() + seconds
            self.anchored = anchored
            self.cur = None
            self.target = None
        log('Picasso says:', text)

    def busy(self):
        return time.time() < self.until + 4      # 4 s quiet gap between bubbles

    def draw(self, frame, fish):
        with self.lock:
            if self.body is None or time.time() > self.until:
                self.body = None
                return
            b = self.body
            # Every bubble follows Picasso while he is in the picture. If he swims
            # out, it stays where he was last seen. If he was never seen, it sits
            # in the bottom-left corner.
            # Calm movement: only follow when Picasso has really moved away
            # (more than MOVE_AFTER pixels), then glide there slowly.
            if fish is not None and (self.target is None or
                                     abs(fish[0] - self.target[0]) > MOVE_AFTER or
                                     abs(fish[1] - self.target[1]) > MOVE_AFTER):
                self.target = fish
            if self.target is None:
                b.draw(frame, 34, H - b.h - 34)
                return
            tx, ty = self.target
            if self.cur is None:
                self.cur = [tx, ty]
            else:                                        # glide smoothly after the fish
                self.cur[0] += (tx - self.cur[0]) * GLIDE
                self.cur[1] += (ty - self.cur[1]) * GLIDE
            fx, fy = self.cur
            gap = 70                                     # space between fish and tail tip
            above = fy - gap - 28 - b.h >= 10
            by = fy - gap - 28 - b.h if above else fy + gap + 28
            by = min(max(by, 10), H - b.h - 10)
            bx = min(max(fx - b.w / 2, 10), W - b.w - 10)
            tail = self.tails[0] if above else self.tails[1]
            tx_ = min(max(fx - 14, bx + 30), bx + b.w - 70)
            b.draw(frame, bx, by)
            tail.draw(frame, tx_, by + b.h - 8 if above else by - 26)


# ---------------------------------------------------------------- Picasso's brain
def is_night():
    h = datetime.now(TZ).hour
    return h >= LIGHT_OFF_HOUR or h < LIGHT_ON_HOUR


class Talker(threading.Thread):
    def __init__(self, finder, speech):
        super().__init__(daemon=True)
        self.finder, self.speech = finder, speech
        self.bags = {'talk': Bag(MOTIVATION), 'fun': Bag(FUN), 'zzz': Bag(SLEEP)}
        self.queue = []
        self.last_t = int(time.time() * 1000)   # ignore lines from before we started
        self.next_say = time.time() + 60        # first saying after 1 minute
        self.next_poll = 0

    def poll(self):
        try:
            req = urllib.request.Request(SITE + '/api/video-lines', headers={'User-Agent': 'picasso-pi'})
            with urllib.request.urlopen(req, timeout=8) as r:
                data = json.load(r)
            for item in sorted(data.get('lines', []), key=lambda e: e.get('t', 0)):
                t, text = int(item.get('t', 0)), str(item.get('text', ''))[:120]
                if t > self.last_t and text:
                    self.last_t = t
                    self.queue.append((t / 1000, text, t))
        except Exception as e:
            log('could not check website lines:', e)

    def report(self, t, status):
        """Tell the website, so the visitor's 'Ask' box knows it can open again."""
        def send():
            try:
                body = json.dumps({'t': t, 'status': status}).encode()
                req = urllib.request.Request(SITE + '/api/video-lines', data=body, method='POST',
                                             headers={'Content-Type': 'application/json', 'User-Agent': 'picasso-pi'})
                urllib.request.urlopen(req, timeout=8).close()
            except Exception as e:
                log('could not report to website:', e)
        threading.Thread(target=send, daemon=True).start()

    def step(self):
        now = time.time()
        sleeping = is_night() or self.finder.dark
        if not sleeping and now >= self.next_poll:
            self.next_poll = now + POLL_EVERY
            self.poll()
        for q in [q for q in self.queue if now - q[0] >= LINE_MAX_AGE]:
            self.report(q[2], 'skipped')         # Picasso stayed out of view too long
        self.queue = [q for q in self.queue if now - q[0] < LINE_MAX_AGE]
        if self.speech.busy():
            return
        fish = self.finder.pos
        if self.queue and fish is not None and not sleeping:
            _, text, t = self.queue.pop(0)
            self.speech.show(text, 'talk', min(10 + len(text) / 8, 22), anchored=True)
            self.report(t, 'shown')
            return
        if now >= self.next_say:
            self.next_say = now + SAY_EVERY
            if sleeping:
                self.speech.show(self.bags['zzz'].pick(), 'zzz', 20, anchored=fish is not None)
            elif fish is not None:
                self.speech.show(self.bags['talk'].pick(), 'talk', 20, anchored=True)
            elif random.random() < 0.5:     # hiding: half fun, half motivation
                self.speech.show(self.bags['fun'].pick(), 'fun', 20, anchored=False)
            else:
                self.speech.show(self.bags['talk'].pick(), 'talk', 20, anchored=False)

    def run(self):
        while True:
            try:
                self.step()
            except Exception as e:
                log('talker error:', e)
            time.sleep(1)


# ---------------------------------------------------------------- saving questions
class QuestionSaver(threading.Thread):
    """Every 5 minutes, take new questions from the website and add them to a file,
    one file per month: ~/picasso-questions/2026-12.csv (opens in Excel).
    The website deletes its copy only after the Pi has saved it."""
    EVERY = 300

    def __init__(self, token, folder=None):
        super().__init__(daemon=True)
        self.token = token
        self.folder = folder or os.path.expanduser('~/picasso-questions')
        os.makedirs(self.folder, mode=0o700, exist_ok=True)
        self.mark = os.path.join(self.folder, '.last')     # time of the last saved question
        try:
            with open(self.mark) as f:
                self.last = int(f.read())
        except (OSError, ValueError):
            self.last = 0

    def call(self, body=None):
        req = urllib.request.Request(
            SITE + '/api/questions', data=None if body is None else json.dumps(body).encode(),
            headers={'Authorization': 'Bearer ' + self.token, 'Content-Type': 'application/json',
                     'User-Agent': 'picasso-pi'})
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.load(r)

    @staticmethod
    def safe(text):
        """Excel runs cells that start with = + - @ as formulas, so make them plain text."""
        text = ' '.join(str(text).split())[:300]
        return "'" + text if text[:1] in ('=', '+', '-', '@') else text

    def save(self, items):
        for it in items:
            t = int(it['t'])
            if t <= self.last:
                continue                                   # already saved before
            when = datetime.fromtimestamp(t / 1000, TZ)
            path = os.path.join(self.folder, when.strftime('%Y-%m') + '.csv')
            new = not os.path.exists(path)
            with open(path, 'a', newline='', encoding='utf-8-sig' if new else 'utf-8') as f:
                w = csv.writer(f)
                if new:
                    w.writerow(['date', 'time', 'question', "picasso's answer"])
                w.writerow([when.strftime('%Y-%m-%d'), when.strftime('%H:%M'), self.safe(it.get('q', '')),
                            self.safe(it.get('a', '')) or '(not answered)'])
            self.last = t
            with open(self.mark, 'w') as f:
                f.write(str(t))

    def step(self):
        items = sorted(self.call().get('items', []), key=lambda e: e['t'])
        if items:
            self.save(items)
            self.call({'upTo': int(items[-1]['t'])})
            log('saved %d question(s)' % len(items))

    def run(self):
        while True:
            try:
                self.step()
            except Exception as e:
                log('could not save questions:', e)
            time.sleep(self.EVERY)


# ---------------------------------------------------------------- test pictures
SNAPS = os.environ.get('FISH_SNAPS', '1') != '0'
SNAP_DIR = os.path.expanduser(os.environ.get('FISH_SNAP_DIR', '~/picasso-snaps'))
SNAP_KEEP = 60


def save_snap(frame, finder):
    """Save one small picture with a red circle where the finder thinks Picasso is.
    Only the newest 60 are kept, so the memory card never fills up."""
    img = Image.fromarray(np.ascontiguousarray(frame[:, :, :3])).resize((640, 480))
    d = ImageDraw.Draw(img)
    if finder.pos is not None:
        x, y = finder.pos[0] / 2, finder.pos[1] / 2
        d.ellipse((x - 30, y - 30, x + 30, y + 30), outline=(255, 50, 50), width=4)
    label = time.strftime('%H:%M:%S') + ('   found by ' + finder.how if finder.pos is not None else '   not found')
    if finder.dark:
        label += '   (dark)'
    d.rectangle((0, 0, 640, 30), fill=(0, 0, 0))
    d.text((10, 5), label, font=load_font(18), fill=(255, 255, 255))
    os.makedirs(SNAP_DIR, exist_ok=True)
    img.save(os.path.join(SNAP_DIR, time.strftime('%Y%m%d-%H%M%S') + '.jpg'), quality=80)
    old_files = sorted(f for f in os.listdir(SNAP_DIR) if f.endswith('.jpg'))[:-SNAP_KEEP]
    for f in old_files:
        os.remove(os.path.join(SNAP_DIR, f))


# ---------------------------------------------------------------- streaming
def split_yuv420(buf, stride):
    """Cut the tiny YUV420 picture into its Y, U and V parts."""
    ys = stride * LH
    cs = stride // 2
    Y = buf[:ys].reshape(LH, stride)[:, :LW]
    U = buf[ys:ys + cs * LH // 2].reshape(LH // 2, cs)[:, :LW // 2]
    V = buf[ys + cs * LH // 2:ys + cs * LH].reshape(LH // 2, cs)[:, :LW // 2]
    return Y, U, V


def main():
    key = os.environ.get('YOUTUBE_KEY', '').strip()
    if not key:
        sys.exit('YOUTUBE_KEY is not set. Put it in /etc/picasso-stream.env')
    bitrate = int(os.environ.get('BITRATE', '4500000'))

    from picamera2 import Picamera2, MappedArray
    from picamera2.encoders import H264Encoder
    from picamera2.outputs import FileOutput

    picam2 = Picamera2()
    cfg = picam2.create_video_configuration(
        main={'size': (W, H), 'format': 'XBGR8888'},
        lores={'size': (LW, LH), 'format': 'YUV420'},
        sensor={'output_size': (1296, 972), 'bit_depth': 10},
        controls={'FrameRate': 30, 'ExposureValue': float(os.environ.get('CAM_EV', '0.5'))},
    )
    picam2.configure(cfg)
    stride = picam2.stream_configuration('lores')['stride']

    finder, speech = FishFinder(), Speech()

    def overlay(request):
        try:
            with MappedArray(request, 'main') as m:
                speech.draw(m.array, finder.pos)
        except Exception as e:      # never let the bubble stop the stream
            log('draw error:', e)

    picam2.pre_callback = overlay

    # The camera gives plain H.264; ffmpeg adds frame times from the clock,
    # adds a silent sound track (YouTube wants audio) and sends it to YouTube.
    ff = subprocess.Popen([
        'ffmpeg', '-hide_banner', '-loglevel', 'warning',
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-thread_queue_size', '1024', '-use_wallclock_as_timestamps', '1', '-f', 'h264', '-i', '-',
        '-map', '1:v', '-map', '0:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest',
        '-f', 'flv', 'rtmp://a.rtmp.youtube.com/live2/' + key,
    ], stdin=subprocess.PIPE)

    encoder = H264Encoder(bitrate=bitrate, repeat=True, iperiod=60)
    picam2.start_recording(encoder, FileOutput(ff.stdin))
    log('streaming to YouTube with the talking bubble')
    Talker(finder, speech).start()
    token = os.environ.get('PI_TOKEN', '').strip()
    if token:
        try:
            QuestionSaver(token).start()
        except Exception as e:      # never let this stop the stream
            log('question saver could not start:', e)

    next_report = 0
    try:
        while ff.poll() is None:
            t = time.time()
            try:
                buf = picam2.capture_buffer('lores')
                finder.update(*split_yuv420(buf, stride))
            except Exception as e:
                log('finder error:', e)
            if t >= next_report:
                next_report = t + 60
                p = finder.pos
                log('Picasso is ' + ('in the picture at x=%d y=%d (found by %s)' % (p[0], p[1], finder.how) if p else 'not found') +
                    (' (dark)' if finder.dark else ''))
                if SNAPS:
                    try:
                        save_snap(picam2.capture_array('main'), finder)
                    except Exception as e:
                        log('could not save test picture:', e)
            time.sleep(max(0.0, 0.25 - (time.time() - t)))   # about 4 checks a second
        log('ffmpeg stopped (code %s)' % ff.returncode)
    finally:
        try:
            picam2.stop_recording()
        except Exception:
            pass
    sys.exit(1)     # systemd starts us again


def preview(src, dst, text):
    """Test the finder and the bubble on a photo, without a camera."""
    img = Image.open(src).convert('RGB').resize((W, H))
    small = np.asarray(img.resize((LW, LH)).convert('YCbCr'))
    finder = FishFinder()
    for i in range(5):
        finder.update(small[:, :, 0], small[::2, ::2, 1], small[::2, ::2, 2], now=i * 0.25)
    frame = np.asarray(img.convert('RGBA')).copy()
    speech = Speech()
    style = 'zzz' if finder.dark else ('talk' if finder.pos else 'fun')
    speech.show(text, style, 30, anchored=finder.pos is not None)
    for _ in range(60):
        out = frame.copy()
        speech.draw(out, finder.pos)
    Image.fromarray(out).convert('RGB').save(dst, quality=90)
    print('fish at', finder.pos, '| dark' if finder.dark else '')


if __name__ == '__main__':
    if len(sys.argv) == 5 and sys.argv[1] == '--preview':
        preview(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        main()

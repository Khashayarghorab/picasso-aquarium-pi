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
  * Counts where Picasso is, for the website's "Favourite spots" page.
  * Looks for the snail (a small dark spot that crawls slowly) and follows its path.
  * Every 15 minutes the snail says something too, but ONLY when it is in the picture.
    While it talks, its path of the last hour is drawn on the video, then it fades away.

Settings (in /etc/picasso-stream.env, all optional except the key):
  YOUTUBE_KEY=...        your stream key (never share it)
  FISH_SNAPS=0           stop saving a test picture every minute (~/picasso-snaps, newest 60)
  FISH_MEMORY=4          seconds to remember where Picasso was
  CAM_EV=0.5             camera brightness (0 = normal, 1 = brighter)
  BITRATE=4500000        video bits per second
  SAY_EVERY_MIN=5        minutes between Picasso's own sayings
  SNAIL_EVERY_MIN=15     minutes between the snail's sayings (0 = the snail stays quiet)
  SNAIL_PATH_MIN=60      how many minutes of its path to draw while it talks (0 = no path)
  PICASSO_SITE=https://picassos-aquarium.vercel.app

Test without the camera:
  python3 picasso_live.py --preview photo.jpg out.jpg "Some text"
"""
import json
import math
import os
import random
import secrets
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
SNAIL_EVERY = max(0, int(os.environ.get('SNAIL_EVERY_MIN', '15'))) * 60
SNAIL_PATH = max(0, int(os.environ.get('SNAIL_PATH_MIN', '60'))) * 60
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
SNAIL = [
    "I started this trip yesterday. Almost there.",
    "Slow is still moving.",
    "Picasso swam past me again. I am not jealous.",
    "I carry my home with me. No rent!",
    "One small step. That was my whole morning.",
    "I clean the glass, so you can see him better. You're welcome.",
    "No hurry. The work will wait for you. So will I.",
    "I am not late. I am a snail.",
    "Fast is nice. Finished is better.",
    "This is me running.",
    "Look back. You came further than you think.",
    "Nobody sees me move. But I am always somewhere new.",
    "Do one thing. Then rest. Then one more thing.",
    "Picasso gets the fans. I get the snacks on the glass.",
    "I had a big plan today: the other side of the glass.",
    "Breathe. We have time.",
    "My top speed is a secret. It is not a big secret.",
    "Small steps leave a long path.",
    "You are working. I am crawling. Good team!",
    "I never skip a step. I can't.",
    "Be like a snail: slow, calm, and a little shiny.",
    "I saw your hard work. I was here the whole time.",
    "If you are tired, go inside your shell for five minutes.",
    "I will get there. You will too.",
    "Racing? No, thank you. I am enjoying the view.",
    "Today I crossed a whole leaf. Celebrate small wins!",
    "Don't look at the fast ones. Look at your own path.",
    "Hello from the slow side of the tank.",
    "I was going to say something faster. Too late.",
    "Still here. Still going. How about you?",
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

    Three ways, so it still works when he looks almost black in a dark corner:
      1. Colour: his strong blue / violet body and red / pink fins.
      2. Shape: a BIG dark shape that the learned tank does not have. In front of
         the light, or in a dark corner, he has no colour at all. The snail is too
         small for this, and leaves are too thin.
      3. Movement: the finder slowly learns what the empty tank looks like.
         Something dark or bright that MOVES away from that picture is
         probably Picasso. Stones and gravel are dark too, but they don't move.
    A few checks in a row are needed before we say "found". After that he
    stays "found" for a while (FISH_MEMORY seconds) even if he stops moving.
    """
    BLUE_U = int(os.environ.get('FISH_BLUE', '18'))     # how blue a pixel must be (U - 128)
    TOP_ZONE = 0.15     # top of the picture: the light bar and water surface look blue there,
    TOP_BLUE = 40       # so only very blue or red pixels count in that strip
    GLARE_Y = 90        # brighter than this, a pixel must be bluer to count: the light bar
    GLARE = .35         # and its shine on the glass are pale blue, Picasso is deep blue
    NEW_BLUE, NEW_RED = 9, 7    # how much bluer / redder than the learned tank he must be
    RED_V = int(os.environ.get('FISH_RED', '12'))       # how red a pixel must be (V - 128)
    MOTION = int(os.environ.get('FISH_MOTION', '14'))   # how much brighter/darker than the empty tank
    MEMORY = float(os.environ.get('FISH_MEMORY', '4'))  # seconds to remember his last place
    NEAR = 260          # movement only counts this close (video px) to where he was last seen
    IGNORE_TOP = float(os.environ.get('FISH_IGNORE_TOP', '0.18'))  # water surface and light bar: ignore for movement
    MIN_Y = 16          # colour: ignore very dark pixels (dark pebbles, shadows)
    SHAPE = .35         # shape: how much darker than the learned tank
    SHAPE_DROP = 12     # shape: and at least this many steps darker. A black wall is never a fish, only noise
    STUCK = 240         # seconds: found at exactly one point for so long? Then it is a thing, not Picasso
    MIN_SHAPE = 50      # shape: dark pixels needed in an 11x11 box (121)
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
        self.tank_u = self.tank_v = None    # the learned colours of the tank without Picasso
        self.tank_y = None                  # its learned brightness
        self.last_mask = None
        self.last_seen = None
        self.last_colour = -1e9
        self.anchor, self.anchor_since, self.anchor_seen = None, 0, 0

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
        extra = np.maximum(yf - self.GLARE_Y, 0) * self.GLARE
        blue = u > self.BLUE_U + extra         # his blue / violet body, not pale blue light
        red = (v > self.RED_V) & (u > -4)      # his red / pink fins (not brown or orange)
        colour = (blue | red) & (yf > self.MIN_Y)
        top = int(h * self.TOP_ZONE)
        colour[:top] = ((u[:top] > self.TOP_BLUE + extra[:top]) | red[:top]) & (yf[:top] > self.MIN_Y)
        # Daylight makes the whole picture bluer, and then the light bar looks like
        # Picasso. So compare with the learned colours of the tank, and take away a
        # change that is the same everywhere.
        if self.tank_u is None or self.tank_u.shape != u.shape:
            self.tank_u, self.tank_v = u.astype(np.float32), v.astype(np.float32)
        new_u, new_v = u - self.tank_u, v - self.tank_v
        new_u -= np.median(new_u)
        new_v -= np.median(new_v)
        colour &= (new_u > self.NEW_BLUE) | (new_v > self.NEW_RED)
        if not self.dark:       # learn in about 10 minutes, but very slowly where he may be
            rate = np.where((new_u > self.NEW_BLUE) | (new_v > self.NEW_RED), 1 / 28800, 1 / 2400).astype(np.float32)
            self.tank_u += rate * (u - self.tank_u)
            self.tank_v += rate * (v - self.tank_v)

        # 2. a big new dark shape
        if self.tank_y is None or self.tank_y.shape != yf.shape:
            self.tank_y = yf.copy()
        want = self.tank_y * ((np.median(yf) + 3) / (np.median(self.tank_y) + 3))
        darker = (want - yf) / (want + 6)
        shape = (darker > self.SHAPE) & (want > 10) & (want - yf > self.SHAPE_DROP)
        shape[: int(h * .05)] = False
        if (np.abs(darker) > self.SHAPE).mean() > .3:       # the light changed: learn the tank again
            self.tank_y = yf.copy()
            shape[:] = False
        elif not self.dark:
            self.tank_y += np.where(shape, 1 / 28800, 1 / 2400).astype(np.float32) * (yf - self.tank_y)

        # 3. movement against the learned empty tank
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
            if not found and shape.mean() < .1:
                n, cy, cx = self._densest(shape, 11)
                if n >= self.MIN_SHAPE:
                    found, spot, how = True, self._centre(shape, cy, cx), 'shape'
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
        if found:
            # Even a resting fish moves a little. A place that never moves at all is a shadow, a
            # reflection or a new thing in the tank: learn it as part of the tank, and forget it.
            if self.anchor is None or now - self.anchor_seen > 60 or math.hypot(spot[0] - self.anchor[0], spot[1] - self.anchor[1]) > 14:
                self.anchor, self.anchor_since = spot, now
            self.anchor_seen = now
            if now - self.anchor_since > self.STUCK:
                cx, cy = int(spot[0] / SCALE), int(spot[1] / SCALE)
                box = np.s_[max(cy - 14, 0):cy + 15, max(cx - 18, 0):cx + 19]
                self.tank_u[box], self.tank_v[box], self.tank_y[box], self.bg[box] = u[box], v[box], yf[box], yf[box]
                log(f'not Picasso: something that never moves at {spot[0]:.0f}, {spot[1]:.0f} (found by {how})')
                self.anchor, self.hits, self.pos, self.last_seen, found = None, [], None, None, False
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
    'snail': ((92, 58, 32, 236), (255, 243, 224), (255, 200, 130)),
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
    small = style == 'snail'                 # a small animal has a small bubble
    name = {'zzz': 'Picasso (sleeping)', 'snail': 'The snail'}.get(style, 'Picasso')
    font, head = (load_font(24), load_font(18)) if small else (load_font(30), load_font(22))
    pad, max_w, radius = (18, 380, 20) if small else (22, 470, 26)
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
    line_h, head_h = (31, 23) if small else (38, 28)
    text_w = max([probe.textlength(l, font=font) for l in lines] + [probe.textlength(name, font=head)])
    w = int(text_w + pad * 2)
    h = int(pad + head_h + line_h * len(lines) + pad - 6)
    img = Image.new('RGBA', (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((6, 7, w + 6, h + 7), radius, fill=(0, 0, 0, 70))   # soft shadow
    d.rounded_rectangle((2, 2, w + 2, h + 2), radius, fill=fill)
    d.text((pad + 2, pad - 4), name, font=head, fill=name_ink)
    for i, l in enumerate(lines):
        d.text((pad + 2, pad + head_h - 2 + i * line_h), l, font=font, fill=ink)
    return Sprite(np.asarray(img)), fill


def make_tail(fill, down=True):
    img = Image.new('RGBA', (40, 30), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pts = [(0, 0), (40, 0), (14, 30)] if down else [(0, 30), (40, 30), (14, 0)]
    d.polygon(pts, fill=fill)
    return Sprite(np.asarray(img))


MOVE_AFTER = int(os.environ.get('BUBBLE_MOVE_AFTER', '90'))  # px Picasso must move before the bubble follows
GLIDE = float(os.environ.get('BUBBLE_GLIDE', '0.05'))          # how fast it glides (0.08 was fast)


class PathDrawing:
    """The snail's path as a thin line. It draws itself from the oldest place to
    the newest one, and fades away at the end. Only the pixels of the line are
    touched, so it is light work for the Pi."""
    GROW, FADE = 5.0, 1.5       # seconds
    COLOUR = (255, 217, 120)

    def __init__(self, points, pin):
        k = 2                                   # drawn twice as big, then made smaller: smooth edges
        pts = [(x * W / 640 * k, y * H / 480 * k) for _, x, y, *_front in points]
        line, edge = Image.new('L', (W * k, H * k)), Image.new('L', (W * k, H * k))
        when = Image.new('L', (W, H))           # which part of the path each pixel belongs to
        d, e, o = ImageDraw.Draw(line), ImageDraw.Draw(edge), ImageDraw.Draw(when)
        n = len(pts) - 1
        for i in range(n):
            a, b = pts[i], pts[i + 1]
            strong, step = int(150 + 105 * (i + 1) / n), int(1 + 254 * i / n)
            far = float(np.hypot(b[0] - a[0], b[1] - a[1]))
            if points[i + 1][0] - points[i][0] > 600 and far > 70 * k:      # nobody saw it here: only dots
                spots = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in np.arange(0, 1, 18 * k / far)]
            else:
                spots = [b]
                d.line([a, b], fill=strong, width=7 * k)
                e.line([a, b], fill=strong // 2, width=13 * k)
            for x, y in spots:
                d.ellipse((x - 3.5 * k, y - 3.5 * k, x + 3.5 * k, y + 3.5 * k), fill=strong)
                e.ellipse((x - 6.5 * k, y - 6.5 * k, x + 6.5 * k, y + 6.5 * k), fill=strong // 2)
            o.line([(a[0] / k, a[1] / k), (b[0] / k, b[1] / k)], fill=step, width=24)
        line, edge, when = np.asarray(line.reduce(k)), np.asarray(edge.reduce(k)), np.asarray(when)
        strength = np.maximum(line, edge)
        ys, xs = np.nonzero(strength > 6)
        keep = np.hypot(xs - pin[0], ys - pin[1]) > 30          # never cover the snail
        ys, xs = ys[keep], xs[keep]
        step = when[ys, xs].copy()
        step[step == 0] = 255                   # leftover edge pixels: last
        order = np.argsort(step, kind='stable')
        self.ys, self.xs = ys[order], xs[order]
        self.step = step[order]
        self.alpha = strength[self.ys, self.xs].astype(np.uint32)[:, None]
        light = line[self.ys, self.xs].astype(np.uint32)[:, None]        # the dark edge keeps it readable on bright glass
        self.rgb = np.array(self.COLOUR, np.uint32)[None, :] * light // np.maximum(self.alpha, 1)
        self.start = time.time()

    def hidden_by(self, x, y, w, h):
        """How many pixels of the path a bubble at this place would cover."""
        return int(np.count_nonzero((self.xs > x) & (self.xs < x + w) & (self.ys > y) & (self.ys < y + h)))

    def draw(self, frame, now, until):
        fade = min(1.0, (until - now) / self.FADE)
        n = int(np.searchsorted(self.step, 1 + 255 * (now - self.start) / self.GROW, side='right'))
        if fade <= 0 or n == 0:
            return
        ys, xs = self.ys[:n], self.xs[:n]
        a = self.alpha[:n] * int(256 * fade) >> 8
        frame[ys, xs, :3] = (frame[ys, xs, :3] * (255 - a) + self.rgb[:n] * a) // 255


class Speech:
    """What is on screen now, and where."""
    def __init__(self):
        self.lock = threading.Lock()
        self.body = None
        self.tails = None
        self.until = 0.0
        self.anchored = False
        self.target = None          # fish position (video pixels)
        self.pin = None             # the snail's place, when the snail is talking
        self.cur = None             # smoothed bubble anchor
        self.path = None            # the snail's path, while it talks
        self.place = None           # (above, x): where the bubble hides the path least

    def show(self, text, style, seconds, anchored, pin=None, path=None):
        body, fill = make_bubble(text, style)
        tails = (make_tail(fill, True), make_tail(fill, False))
        with self.lock:
            self.body, self.tails = body, tails
            self.until = time.time() + seconds
            self.anchored = anchored
            self.cur = None
            self.target = None
            self.pin = pin
            self.path = path
            self.place = self._best_place(body) if path is not None else None
        log('The snail says:' if pin else 'Picasso says:', text)

    def _best_place(self, b):
        fx, fy = self.pin
        best = None
        for above in (True, False):
            y = fy - 62 - b.h if above else fy + 62
            if y < 10 or y > H - b.h - 10:
                continue
            for part in (.5, .15, .85):                  # tail in the middle, near the left or near the right
                x = min(max(fx - b.w * part, 10), W - b.w - 10)
                cost = self.path.hidden_by(x, y, b.w, b.h) + (0 if part == .5 else 200)
                if best is None or cost < best[0]:
                    best = (cost, above, x)
        return best and best[1:]

    def busy(self):
        return time.time() < self.until + 4      # 4 s quiet gap between bubbles

    def draw(self, frame, fish):
        with self.lock:
            if self.body is None or time.time() > self.until:
                self.body = self.path = None
                return
            b = self.body
            if self.path is not None:
                self.path.draw(frame, time.time(), self.until)
            if self.pin is not None:
                fish = self.pin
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
            gap = 70 if self.pin is None else 34         # space between fish and tail tip
            above = self.place[0] if self.place else fy - gap - 28 - b.h >= 10
            by = fy - gap - 28 - b.h if above else fy + gap + 28
            by = min(max(by, 10), H - b.h - 10)
            bx = self.place[1] if self.place else min(max(fx - b.w / 2, 10), W - b.w - 10)
            tail = self.tails[0] if above else self.tails[1]
            tx_ = min(max(fx - 14, bx + 30), bx + b.w - 70)
            b.draw(frame, bx, by)
            tail.draw(frame, tx_, by + b.h - 8 if above else by - 26)


# ---------------------------------------------------------------- Picasso's brain
def is_night():
    h = datetime.now(TZ).hour
    return h >= LIGHT_OFF_HOUR or h < LIGHT_ON_HOUR


class Talker(threading.Thread):
    def __init__(self, finder, speech, snail=None):
        super().__init__(daemon=True)
        self.finder, self.speech, self.snail = finder, speech, snail
        self.bags = {'talk': Bag(MOTIVATION), 'fun': Bag(FUN), 'zzz': Bag(SLEEP), 'snail': Bag(SNAIL)}
        self.queue = []
        self.last_t = int(time.time() * 1000)   # ignore lines from before we started
        self.next_say = time.time() + 60        # first saying after 1 minute
        self.next_snail = time.time() + 180     # the snail waits a little longer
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
            return
        # The snail: only when it was really seen a moment ago. If not, it stays quiet and tries again.
        at = self.snail.seen if self.snail else None
        if SNAIL_EVERY and now >= self.next_snail and not sleeping and at and now - at[2] < 60:
            self.next_snail = now + SNAIL_EVERY
            pin, path = (at[0] * W / 640, at[1] * H / 480), None
            try:
                trail = [q for q in list(self.snail.trail) if now - q[0] < SNAIL_PATH]
                if len(trail) >= 4:
                    path = PathDrawing(trail, pin)
            except Exception as e:      # the bubble is more important than the path
                log('could not draw the path:', e)
            self.speech.show(self.bags['snail'].pick(), 'snail', 20, anchored=True, pin=pin, path=path)

    def run(self):
        while True:
            try:
                self.step()
            except Exception as e:
                log('talker error:', e)
            time.sleep(1)


# ---------------------------------------------------------------- finding the snail
class SnailFinder:
    """Finds the snail and follows its path.

    It slowly learns what the tank looks like. The snail is then ONE small new
    spot: dark when we see its shell, or light when it sits on the FRONT glass and
    we see its foot from below, with the dark ground behind it. It has nothing else new around it (Picasso is much bigger). A leaf
    can look like that too, but a leaf does not travel. So a spot only counts as
    the snail when it has crawled a little, or when it sits on plain, smooth glass.
    When the snail rests, it slowly becomes part of the learned tank. That is fine:
    the website keeps showing its last place, and it is found again when it moves.
    Works on a 640x480 picture, every 20 seconds."""
    EVERY = 20
    DARKER = float(os.environ.get('SNAIL_DARKER', '0.24'))   # how much darker than the learned tank
    AREA = (55, 330)    # size of the snail in pixels
    AREA_FRONT = (110, 441)     # on the front glass it is closer to the camera: bigger
    LIGHTER = .45       # how much lighter than the learned tank its foot is
    AROUND = 90         # more new pixels than this around it: not the snail
    REACH = 40          # how far (pixels) it can crawl between two looks
    TRAVEL = 16         # how far a spot must crawl before we believe it is the snail
    LOSE = 200          # seconds without seeing it before a new search starts
    LEARN = 1 / 45      # learn the tank in about 15 minutes
    MIN_SCORE = float(os.environ.get('SNAIL_SCORE', '2.8'))   # plain glass: higher = more strict
    SMOOTH = 13         # plain glass: how plain the area around it must be
    STUCK = 24 * 3600   # something that never moves for a day is not a snail (a suction cup?)

    def __init__(self):
        self.next_look = 0
        self.seen = None            # (x, y, time) where it was last seen, in 640x480 pixels
        self.tank = None            # the learned picture (brightness)
        self.track = []             # [time, x, y] of the spot we follow
        self.real = False           # True when we believe the track is the snail
        self.glass = 0              # looks in a row on plain glass
        self.anchor = None
        self.front = False          # True while it is on the front glass (we see its light foot)
        self.pale = set()           # the light spots of this look
        self.points = []            # [time, x, y], and a 1 at the end on the front glass, waiting to be sent to the website
        self.trail = []             # [time, x, y] of the last hour, to draw on the video

    @staticmethod
    def _sums(m):
        return np.pad(m.cumsum(0).cumsum(1), ((1, 0), (1, 0)))

    @staticmethod
    def _box(ii, k):
        h, w = ii.shape[0] - 1, ii.shape[1] - 1
        p, ys, xs = k // 2, np.arange(h), np.arange(w)
        y0, y1 = np.clip(ys - p, 0, h), np.clip(ys + p + 1, 0, h)
        x0, x1 = np.clip(xs - p, 0, w), np.clip(xs + p + 1, 0, w)
        total = ii[y1][:, x1] - ii[y0][:, x1] - ii[y1][:, x0] + ii[y0][:, x0]
        return total, (y1 - y0)[:, None] * (x1 - x0)[None, :]

    def on_glass(self, g, fish):
        """A small dark spot with a plain, smooth area around it -> (x, y) or None."""
        a, b = self._sums(g), self._sums(g * g)
        (mid, mid_n), (out, out_n), (inn, inn_n) = self._box(a, 9), self._box(a, 37), self._box(a, 25)
        n = out_n - inn_n
        ring = (out - inn) / n
        rough = np.sqrt(np.maximum((self._box(b, 37)[0] - self._box(b, 25)[0]) / n - ring ** 2, 0))
        contrast = (ring - mid / mid_n) / (ring + 8)
        score = contrast * ring / (rough + 6)
        score[(ring < 22) | (contrast < .25) | (rough > self.SMOOTH)] = 0
        self._block(score, fish)
        y, x = divmod(int(score.argmax()), score.shape[1])
        return (x, y) if score[y, x] >= self.MIN_SCORE else None

    @staticmethod
    def _block(m, fish):
        """Never look at the edges, the water surface, or close to Picasso."""
        m[: int(m.shape[0] * .06)] = 0
        m[:, :16] = m[:, -16:] = 0
        if fish is not None:
            x, y = int(fish[0] / 2), int(fish[1] / 2)
            m[max(0, y - 75):y + 75, max(0, x - 75):x + 75] = 0

    def new_spots(self, g, fish):
        """Small new dark spots that stand alone -> [(x, y), ...], best first."""
        soft = lambda a: (lambda t: t[0] / t[1])(self._box(self._sums(a), 5))      # a little blur: hides the rough gravel
        g, tank = soft(g), soft(self.tank)
        want = tank * ((np.median(g) + 5) / (np.median(tank) + 5))
        change = (want - g) / (want + 12)
        any_new = self._sums((np.abs(change) > self.DARKER).astype(np.int32))
        wide = self._box(any_new, 71)[0]
        ii = self._sums(g)
        (mid, mid_n), (out, out_n), (inn, inn_n) = self._box(ii, 11), self._box(ii, 51), self._box(ii, 31)
        beside = (out - inn) / (out_n - inn_n)              # how bright it is around the spot now
        now = (mid / mid_n + 4) / (beside + 4)
        # It must also stand out NOW. When a resting snail leaves, its old place looks new too, but plain.
        dark = (change > self.DARKER) & (want > 18)
        light = change < -self.LIGHTER
        score = np.zeros(g.shape)
        for spot, (least, most), out_now in ((dark, self.AREA, now < .95), (light, self.AREA_FRONT, now > 1.35)):
            core = self._box(self._sums(spot.astype(np.int32)), 21)[0]
            ok = (core >= least) & (core <= most) & (wide - core <= self.AROUND) & out_now
            if spot is light:
                ok[: int(g.shape[0] * .25)] = False         # sparkles near the water surface
            score = np.maximum(score, np.where(ok, core, 0))
        spot = dark | light
        self.pale = set()
        self._block(score, fish)
        spots = []
        while len(spots) < 4:
            y, x = divmod(int(score.argmax()), score.shape[1])
            if score[y, x] <= 0:
                break
            y0, x0 = max(0, y - 12), max(0, x - 12)
            ys, xs = np.nonzero(spot[y0:y + 13, x0:x + 13])
            spots.append((int(round(xs.mean())) + x0, int(round(ys.mean())) + y0))
            if light[y0:y + 13, x0:x + 13].sum() > dark[y0:y + 13, x0:x + 13].sum():
                self.pale.add(spots[-1])
            score[max(0, y - 25):y + 26, max(0, x - 25):x + 26] = 0
        return spots

    def look(self, rgb, fish, now):
        g = rgb[:, :, :3].astype(np.float64) @ [.299, .587, .114]
        if self.tank is None:
            self.tank = g.copy()
        glass, spots = self.on_glass(g, fish), self.new_spots(g, fish)
        light = (np.median(g) + 5) / (np.median(self.tank) + 5)
        self.tank += self.LEARN * (g - self.tank) if abs(light - 1) < .5 else g - self.tank
        if self.track and now - self.track[-1][0] > self.LOSE:
            self.track, self.real, self.glass, self.front = [], False, 0, False
        if glass:
            spots = [glass] + spots
        p = None
        if self.track:
            _, lx, ly = self.track[-1][:3]
            near = [q for q in spots if np.hypot(q[0] - lx, q[1] - ly) <= self.REACH]
            if near:
                p = min(near, key=lambda q: np.hypot(q[0] - lx, q[1] - ly))
            elif not self.real and spots:           # it was nothing: try another spot
                self.track, self.glass, self.front = [], 0, False
        if p is None and not self.track and spots:
            p = spots[0]
        if p is None:
            return None
        self.glass = self.glass + 1 if glass and np.hypot(p[0] - glass[0], p[1] - glass[1]) < 14 else 0
        # A pale foot = the front glass. It stays there until it reaches the ground: a snail cannot jump.
        self.front = p in self.pale or (self.front and p[1] < 440)
        self.track.append([int(now), p[0], p[1]] + [1] * self.front)
        if not self.real:
            _, sx, sy = self.track[0][:3]
            crawled = len(self.track) >= 6 and np.hypot(np.mean([q[1] for q in self.track[-3:]]) - sx,
                                                        np.mean([q[2] for q in self.track[-3:]]) - sy) >= self.TRAVEL
            if crawled:
                self.real = True
                for q in self.track[:-1]:           # it was the snail all the time: keep the start too
                    self._keep(q)
            elif self.glass >= 2:
                if self.anchor is None or np.hypot(p[0] - self.anchor[0], p[1] - self.anchor[1]) > 12:
                    self.anchor = (p[0], p[1], now)
                if now - self.anchor[2] > self.STUCK:
                    return None
                self.real = True
            else:
                self.track = self.track[:1] + self.track[1:][-60:]
                return None
        self._keep(self.track[-1])
        self.track = self.track[-30:]
        self.seen = (p[0], p[1], now)
        return p

    def _keep(self, q):
        last = self.points[-1] if self.points else None
        if last is None or q[0] - last[0] >= 600 or np.hypot(q[1] - last[1], q[2] - last[2]) > 8:
            self.points = (self.points + [q])[-50:]
        last = self.trail[-1] if self.trail else None
        if last is None or np.hypot(q[1] - last[1], q[2] - last[2]) > 5:
            self.trail = [t for t in self.trail if q[0] - t[0] < max(SNAIL_PATH, 60)] + [q]


# ---------------------------------------------------------------- favourite spots
class SpotMap:
    """Counts where Picasso is, on a 16 x 12 grid, for the website's /tank page.
    Looks every 2 seconds in the daytime and sends the counts every 2 minutes."""
    COLS, ROWS, EVERY = 16, 12, 120

    def __init__(self, key_file=None):
        path = key_file or os.path.expanduser('~/.picasso-pi-key')
        try:
            with open(path) as f:
                self.key = f.read().strip()
        except OSError:
            self.key = ''
        if len(self.key) < 32:                     # first time: make this Pi's own secret
            self.key = secrets.token_hex(24)
            with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f:
                f.write(self.key)
        self.lock = threading.Lock()
        self.cells, self.checks = [0] * (self.COLS * self.ROWS), 0
        self.next_look, self.next_send = 0, time.time() + self.EVERY
        self.snail = SnailFinder()

    def look(self, finder, now, night):
        if now < self.next_look:
            return
        self.next_look = now + 2
        if not night and not finder.dark:
            with self.lock:
                if self.checks < 40000:            # stop counting if the website is away for very long
                    self.checks += 1
                    if finder.pos is not None and now - finder.seen_at < 1.5:   # really seen now, not remembered
                        c = min(self.COLS - 1, max(0, int(finder.pos[0] * self.COLS / W)))
                        r = min(self.ROWS - 1, max(0, int(finder.pos[1] * self.ROWS / H)))
                        self.cells[r * self.COLS + c] += 1
        if now >= self.next_send:
            self.next_send = now + self.EVERY
            if self.checks:
                threading.Thread(target=self.send, daemon=True).start()

    def send(self):
        with self.lock:
            cells, checks, snail = list(self.cells), self.checks, list(self.snail.points)
        try:
            body = json.dumps({'key': self.key, 'v': 2, 'cells': cells, 'checks': checks, 'snail': snail}).encode()
            req = urllib.request.Request(SITE + '/api/tank', data=body, method='POST',
                                         headers={'Content-Type': 'application/json', 'User-Agent': 'picasso-pi'})
            urllib.request.urlopen(req, timeout=10).close()
            with self.lock:                        # sent: take away only what was sent
                self.cells = [a - b for a, b in zip(self.cells, cells)]
                self.checks -= checks
                self.snail.points = [q for q in self.snail.points if q not in snail]
        except Exception as e:
            log('could not send favourite spots (will try again):', e)


# ---------------------------------------------------------------- test pictures
SNAPS = os.environ.get('FISH_SNAPS', '1') != '0'
SNAP_DIR = os.path.expanduser(os.environ.get('FISH_SNAP_DIR', '~/picasso-snaps'))
SNAP_KEEP = 60


def save_snap(frame, finder, snail=None):
    """Save one small picture with a red circle where the finder thinks Picasso is,
    and a yellow one around the snail.
    Only the newest 60 are kept, so the memory card never fills up."""
    img = Image.fromarray(np.ascontiguousarray(frame[:, :, :3])).resize((640, 480))
    d = ImageDraw.Draw(img)
    if finder.pos is not None:
        x, y = finder.pos[0] / 2, finder.pos[1] / 2
        d.ellipse((x - 30, y - 30, x + 30, y + 30), outline=(255, 50, 50), width=4)
    if snail:
        x, y = snail
        d.ellipse((x - 18, y - 18, x + 18, y + 18), outline=(255, 220, 60), width=3)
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


class Watchdog(threading.Thread):
    """If the internet drops quietly, ffmpeg can freeze without closing, and then everything waits forever.
    So: no video sent for FREEZE seconds (or the main loop is stuck) = stop hard, and systemd starts us again."""
    FREEZE = float(os.environ.get('FREEZE_SECONDS', '45'))

    def __init__(self, ff):
        super().__init__(daemon=True)
        self.ff = ff
        self.video = self.loop = time.monotonic()

    def quit(self, why):
        log('RESTART:', why)
        try:
            self.ff.kill()
        finally:
            os._exit(RESTART)       # not sys.exit: that would wait for the frozen parts

    def run(self):
        while True:
            time.sleep(2)
            now = time.monotonic()
            if now - self.video > self.FREEZE:
                self.quit('no video was sent for %d seconds' % (now - self.video))
            if now - self.loop > self.FREEZE:
                self.quit('the camera gave no picture for %d seconds' % (now - self.loop))


RESTART = 3     # exit code: it was working and then stopped (stream_youtube.sh reads this)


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

    dog = Watchdog(ff)

    class Output(FileOutput):
        def outputframe(self, *a, **k):
            super().outputframe(*a, **k)
            dog.video = time.monotonic()        # this frame was taken by ffmpeg

    encoder = H264Encoder(bitrate=bitrate, repeat=True, iperiod=60)
    dog.start()
    picam2.start_recording(encoder, Output(ff.stdin))
    log('streaming to YouTube with the talking bubble')

    try:
        spots = SpotMap()
    except Exception as e:      # never let this stop the stream
        log('favourite spots are off:', e)
        spots = None
    Talker(finder, speech, spots.snail if spots else None).start()

    next_report, snail = 0, None
    try:
        while ff.poll() is None:
            t = time.time()
            dog.loop = time.monotonic()
            try:
                buf = picam2.capture_buffer('lores')
                finder.update(*split_yuv420(buf, stride))
                if spots and t >= spots.snail.next_look and not is_night() and not finder.dark and speech.body is None:
                    spots.snail.next_look = t + SnailFinder.EVERY       # (not while a bubble covers the picture)
                    frame = picam2.capture_array('main')
                    small = Image.fromarray(np.ascontiguousarray(frame[:, :, :3])).resize((640, 480))
                    snail = spots.snail.look(np.asarray(small), finder.pos, t)
                if spots:
                    spots.look(finder, time.time(), is_night())
            except Exception as e:
                log('finder error:', e)
            if t >= next_report:
                next_report = t + 60
                p = finder.pos
                log('Picasso is ' + ('in the picture at x=%d y=%d (found by %s)' % (p[0], p[1], finder.how) if p else 'not found') +
                    (' (dark)' if finder.dark else ''))
                try:
                    if snail:
                        log('the snail is at x=%d y=%d' % snail)
                    if SNAPS:
                        save_snap(picam2.capture_array('main'), finder, snail)
                except Exception as e:
                    log('could not save test picture:', e)
            time.sleep(max(0.0, 0.25 - (time.time() - t)))   # about 4 checks a second
        dog.quit('ffmpeg stopped (code %s)' % ff.returncode)     # systemd starts us again
    finally:
        try:
            picam2.stop_recording()
        except Exception:
            pass


def preview(src, dst, text):
    """Test the finder and the bubble on a photo, without a camera."""
    img = Image.open(src).convert('RGB').resize((W, H))
    small = np.asarray(img.resize((LW, LH)).convert('YCbCr'))
    finder = FishFinder()
    finder.tank_u = finder.tank_v = np.zeros((LH // 2, LW // 2), np.float32)   # one photo: nothing learned yet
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

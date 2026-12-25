#!/usr/bin/env python3
"""
Pets, their room, food and toys in fine coloured pencil. The pencil itself is Fine in pencil-draw.py.
Every pet is drawn from the same few functions at three ages, awake and asleep; hopping and chewing are done by CSS.

Run: uv run --with pillow --with numpy python3 scripts/pencil-pets.py [name ...]
"""
import importlib.util, math, random, sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

spec = importlib.util.spec_from_file_location("pencil_draw", Path(__file__).with_name("pencil-draw.py"))
pen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pen)
Fine, curve, blob, dense, star, mix, darker, away_from, fit, trim = pen.Fine, pen.curve, pen.blob, pen.dense, pen.star, pen.mix, pen.darker, pen.away_from, pen.fit, pen.trim

INK = (58, 48, 46)
STAGES = ("baby", "young", "grown")


# ---- more strokes for the fine pencil ----

def strokes(s, segs, press=0.85):
    """Many thin single pencil strokes at once. segs: (points, colour, width)"""
    if not segs:
        return
    win, x0, y0, w, h = s._window([p for pts, _, _ in segs for p in pts], 6)
    im, mask = Image.new("RGB", (w, h)), Image.new("L", (w, h))
    d, m = ImageDraw.Draw(im), ImageDraw.Draw(mask)
    for pts, colour, width in segs:
        at = [(x - x0, y - y0) for x, y in pts]
        d.line(at, fill=tuple(int(v) for v in colour), width=width + 4)
        m.line(at, fill=255, width=width)
    k = np.asarray(mask.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255 * press * (0.72 + 0.28 * s.tooth[win])
    s.rgb[win] = s.rgb[win] * (1 - k[..., None]) + np.asarray(im, np.float32) / 255 * k[..., None]
    s.alpha[win] = np.maximum(s.alpha[win], k)


def tint(s, x, y, rx, ry, colour, k):
    """A soft patch of colour on what is already there: cheeks, shade under a chin"""
    pts = blob(x, y, rx, ry, wob=0)
    soft = max(rx, ry) * 0.45
    win, x0, y0, w, h = s._window(pts, soft * 2.5)
    a = (s._soft(win, x0, y0, w, h, pts, soft) * k * (0.6 + 0.6 * s.tooth[win]))[..., None]
    s.rgb[win] = s.rgb[win] * (1 - a) + np.array(colour, np.float32) / 255 * a


def fur(s, pts, colour, way, dark=None, light=None, hair=30, edge=1.0, thick=1.0, **kw):
    """A furry thing: soft hatching, then single hairs on top, and hairs instead of a hard outline. way(x, y): where hairs point"""
    dark = dark or mix(darker(colour, 0.5), (60, 44, 48), 0.25)
    light = light or mix(colour, (255, 252, 244), 0.6)
    s.paint(pts, colour, way, dark=dark, line=0, **{"bulge": 80, "stroke": (hair + 10, 4), **kw})
    p = np.array(pts, float)
    x0, y0, x1, y1 = (*p.min(0), *p.max(0))
    inside = np.asarray(s._area(int(x0), int(y0), int(x1 - x0) + 2, int(y1 - y0) + 2, pts)) > 0
    segs = []
    for _ in range(int((x1 - x0) * (y1 - y0) / (hair * 9) * thick)):
        x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        if not inside[int(y - int(y0)), int(x - int(x0))]:
            continue
        a, n = math.radians(way(x, y) + random.gauss(0, 11)), hair * random.uniform(0.6, 1.2)
        c = dark if random.random() < 0.42 + 0.3 * ((x - x0) / (x1 - x0) + (y - y0) / (y1 - y0) - 1) else light
        bow = random.uniform(-3, 3)
        segs.append(([(x, y), (x + math.cos(a) * n / 2 - math.sin(a) * bow, y + math.sin(a) * n / 2 + math.cos(a) * bow), (x + math.cos(a) * n, y + math.sin(a) * n)], mix(colour, c, random.uniform(0.35, 0.8)), 2))
    strokes(s, segs, 0.7)
    if not edge:
        return
    closed = np.array([*pts, pts[0]], float)
    far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(closed, axis=0).T))])
    turn = 1 if np.sum(closed[:-1, 0] * closed[1:, 1] - closed[1:, 0] * closed[:-1, 1]) > 0 else -1
    segs = []
    for at in np.arange(0, far[-1], 4.2):
        x, y = np.interp(at, far, closed[:, 0]), np.interp(at, far, closed[:, 1])
        bx, by = np.interp((at + 6) % far[-1], far, closed[:, 0]), np.interp((at + 6) % far[-1], far, closed[:, 1])
        n = math.hypot(bx - x, by - y) or 1
        nx, ny = (by - y) / n * turn, -(bx - x) / n * turn
        a = math.radians(way(x, y) + random.gauss(0, 16))
        lean = random.uniform(-0.55, 0.75)
        dx, dy = math.cos(a) + nx * 0.4 - ny * lean, math.sin(a) + ny * 0.4 + nx * lean
        n = math.hypot(dx, dy) or 1
        dx, dy, size = dx / n, dy / n, hair * random.uniform(0.55, 1.0) * edge
        segs.append(([(x - dx * size * 0.55 - nx * 3, y - dy * size * 0.55 - ny * 3), (x, y), (x + dx * size * 0.45, y + dy * size * 0.45)], mix(mix(colour, dark, 0.8), INK, random.uniform(0.0, 0.42)), random.choice((2, 2, 3))))
    strokes(s, segs, 0.82)


def scissors(s, size, border=22):
    """Cut out in one piece: narrow gaps and small holes stay paper, as real scissors would leave them"""
    a = Image.new("L", (s.w // 4 + 40, s.h // 4 + 40))
    a.paste(Image.fromarray((s.alpha > 0.5).astype(np.uint8) * 255).resize((s.w // 4, s.h // 4)), (20, 20))
    a = a.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15)).crop((20, 20, 20 + s.w // 4, 20 + s.h // 4))
    shut = np.asarray(a.resize((s.w, s.h), Image.Resampling.BICUBIC), np.float32) / 255
    k = np.clip(s.alpha, 0, 1)[..., None]
    whole = np.maximum(k, shut[..., None])
    s.rgb = (s.rgb * k + np.array(pen.PAPER, np.float32) * (whole - k)) / np.maximum(whole, 0.004)
    s.alpha = whole[..., 0]
    return fit(trim(s.cut_out(border)), size)


def eye(s, x, y, r, asleep=False, iris=(96, 62, 44), white=False):
    """Round and shiny; asleep it is a calm downward curve with three lashes"""
    if asleep:
        s.trace(curve([(x - r * 1.05, y - r * 0.1), (x - r * 0.5, y + r * 0.42), (x + r * 0.5, y + r * 0.42), (x + r * 1.05, y - r * 0.1)], False), 8, INK)
        for k in (-0.72, 0, 0.72):
            s.trace([(x + k * r, y + r * (0.46 - 0.3 * k * k)), (x + k * r * 1.35, y + r * (0.8 - 0.3 * k * k))], 5, INK)
        return
    if white:
        s.paint(blob(x, y, r * 1.5, r * 1.36, n=20, wob=0.008), (250, 248, 240), 60, dark=(186, 196, 206), bulge=20, stroke=(20, 3), line=6)
    s.paint(blob(x, y, r * 0.98, r * 1.08, n=20, wob=0.005), (40, 32, 34), 70, light=(70, 56, 54), dark=(18, 14, 18), bulge=16, stroke=(16, 3), line=4)
    s.paint(curve([(x - r * 0.66, y + r * 0.3), (x, y + r * 0.52), (x + r * 0.66, y + r * 0.3), (x + r * 0.4, y + r * 0.8), (x, y + r * 0.92), (x - r * 0.4, y + r * 0.8)]), iris, 10, bulge=10, stroke=(12, 3), line=0)
    for dx, dy, q in ((-0.32, -0.42, 0.34), (0.34, 0.2, 0.15)):
        s.paint(blob(x + dx * r, y + dy * r, q * r, wob=0), (255, 255, 252), 60, dark=(236, 240, 248), bulge=8, stroke=(8, 3), line=0, lit=0.4)


def smile(s, x, y, w, h=0.35, width=6):
    s.trace(curve([(x - w, y - w * 0.1), (x - w * 0.55, y + w * h), (x, y), (x + w * 0.55, y + w * h), (x + w, y - w * 0.1)], False), width, INK)


class Pet:
    """The sheet of one pet at one age. head() and body() turn its own units into points; babies have big heads on small bodies."""

    def __init__(self, stage, asleep, seed, top=0.0):
        self.s = Fine(1300, 1400, seed=seed)
        self.age, self.asleep = STAGES.index(stage), asleep
        self.R, self.B = ((284, 228), (276, 262), (274, 296))[self.age]
        if asleep:
            # Lying on its side of the sheet: head down on the paws, body behind it
            self.B *= (1.12, 1.04, 1.0)[self.age]
            self.bx, self.by = 800, 800
            self.hx, self.hy = 800 - self.B * 0.62 - self.R * 0.45, 800 + self.B * 0.82 - self.R * 0.9
        else:
            self.hx, self.hy = 650, 90 + self.R * (1 + top)
            self.bx, self.by = 650, self.hy + self.R * 0.6

    def head(self, *pts):
        return [(self.hx + self.R * x, self.hy + self.R * y) for x, y in pts]

    def body(self, *pts):
        return [(self.bx + self.B * x, self.by + self.B * y) for x, y in pts]

    def sides(self, *pts):
        return [*pts, *[(-x, y) for x, y in pts[::-1] if x]]

    def finish(self, size=420):
        return scissors(self.s, size)


# ---- pets ----

def koala(stage, asleep):
    p = Pet(stage, asleep, 201 + STAGES.index(stage) * 2 + asleep, 0.05)
    s, R, B = p.s, p.R, p.B
    grey, deep, cream, pale = (176, 188, 204), (84, 94, 118), (250, 232, 192), (240, 240, 238)
    claw = (70, 66, 78)

    def paw(x, y, r, n=4, way=90):
        for i in range(n):
            a = math.radians(way + (i - (n - 1) / 2) * 24)
            s.paint(curve([(x + r * 0.75 * math.cos(a) - 7 * math.sin(a), y + r * 0.75 * math.sin(a) + 7 * math.cos(a)), (x + r * 1.25 * math.cos(a), y + r * 1.25 * math.sin(a)), (x + r * 0.75 * math.cos(a) + 7 * math.sin(a), y + r * 0.75 * math.sin(a) - 7 * math.cos(a))]), claw, way, bulge=6, stroke=(10, 3), line=3)

    down = lambda x, y: 90 + (x - p.bx) / B * -22
    if asleep:
        fur(s, curve(p.body((-1.0, 0.72), (-0.95, 0.0), (-0.4, -0.52), (0.35, -0.6), (0.98, -0.22), (1.12, 0.35), (0.86, 0.74), (0.0, 0.8))), grey, lambda x, y: 20 + (x - p.bx) / B * 50, dark=deep, bulge=110)
        fur(s, curve(p.body((0.3, 0.76), (0.32, 0.32), (0.66, 0.12), (1.0, 0.3), (1.08, 0.66), (0.8, 0.82))), grey, lambda x, y: 70, dark=deep, bulge=60)
        fur(s, curve(p.body((0.42, 0.84), (0.44, 0.6), (0.8, 0.56), (1.16, 0.66), (1.14, 0.86), (0.8, 0.9))), grey, lambda x, y: 10, dark=deep, bulge=36)
    else:
        for sx in (-1, 1):
            fur(s, curve([(p.bx + sx * B * x, p.by + B * y) for x, y in ((0.3, 1.0), (0.62, 0.86), (1.02, 1.0), (1.12, 1.32), (0.92, 1.62), (0.4, 1.66))]), grey, down, dark=deep, bulge=60)
        fur(s, curve(p.body(*p.sides((0.0, -0.1), (0.52, 0.06), (0.72, 0.6), (0.78, 1.16), (0.52, 1.6), (0.0, 1.7)))), grey, down, dark=deep, bulge=100)
        fur(s, curve(p.body(*p.sides((0.0, 0.05), (0.34, 0.2), (0.42, 0.72), (0.38, 1.24), (0.0, 1.5)))), pale, down, dark=(158, 164, 182), bulge=70, edge=0.8)
        for sx in (-1, 1):
            at = lambda x, y: (p.bx + sx * B * x, p.by + B * y)
            # Soles towards us, toes up
            x, y = at(0.94, 1.42)
            fur(s, blob(x, y, B * 0.33, B * 0.36, wob=0.02), grey, lambda x, y: -90, dark=deep, bulge=40, hair=22)
            paw(x, y - B * 0.08, B * 0.24, 4, -90 + sx * 14)
            s.paint(blob(x, y + B * 0.05, B * 0.19, B * 0.2, wob=0.02), (150, 142, 158), 60, bulge=24, stroke=(20, 4), line=3)
            arm = curve([at(0.5, 0.16), at(0.76, 0.42), at(0.76, 0.86), at(0.5, 1.2), at(0.24, 1.2), at(0.28, 0.98), at(0.46, 0.7), at(0.38, 0.36)])
            fur(s, arm, grey, lambda x, y, sx=sx: 90 + sx * 24, dark=deep, bulge=50)
            paw(*at(0.32, 1.1), B * 0.14, 4, 100 + sx * 10)
        tint(s, p.bx, p.by + B * 0.1, B * 0.5, B * 0.16, (70, 74, 98), 0.55)

    for sx in (-1, 1):
        at = lambda x, y: (p.hx + sx * R * x, p.hy + R * y)
        cx, cy = at(0.98, -0.55)
        out = lambda x, y, cx=cx, cy=cy: math.degrees(math.atan2(y - cy, x - cx))
        fur(s, blob(cx, cy, R * 0.5, R * 0.48, wob=0.03), grey, out, dark=deep, bulge=50, hair=40, edge=1.3)
        fur(s, blob(cx + sx * R * 0.02, cy + R * 0.04, R * 0.3, R * 0.29, wob=0.04), cream, out, dark=(206, 164, 120), bulge=30, hair=34, edge=0.9)
    face = curve(p.head(*p.sides((0.0, -0.86), (0.5, -0.8), (0.88, -0.44), (0.98, 0.06), (0.8, 0.52), (0.42, 0.78), (0.0, 0.84))))
    fur(s, face, grey, lambda x, y: math.degrees(math.atan2(y - p.hy - R * 0.15, x - p.hx)), dark=deep, bulge=110, edge=1.1)
    tint(s, p.hx, p.hy + R * 0.56, R * 0.34, R * 0.16, (250, 250, 248), 0.75)
    for sx in (-1, 1):
        tint(s, p.hx + sx * R * 0.62, p.hy + R * 0.3, R * 0.15, R * 0.11, (244, 134, 146), 0.7)
        eye(s, p.hx + sx * R * 0.42, p.hy + R * 0.02, R * 0.135, asleep)
        if not asleep:
            s.trace(curve([(p.hx + sx * R * 0.34, p.hy - R * 0.25), (p.hx + sx * R * 0.44, p.hy - R * 0.3), (p.hx + sx * R * 0.53, p.hy - R * 0.25)], False), 5, INK, press=170)
    s.paint(curve(p.head(*p.sides((0.0, -0.08), (0.12, -0.03), (0.17, 0.16), (0.15, 0.34), (0.0, 0.42)))), (72, 70, 80), 80, dark=(34, 32, 42), light=(150, 150, 164), bulge=26, stroke=(22, 4), line=5, relief=1.4)
    s.trace([(p.hx, p.hy + R * 0.42), (p.hx, p.hy + R * 0.5)], 5, INK)
    smile(s, p.hx, p.hy + R * 0.5, R * 0.16)
    if asleep:
        for x in (-0.62, 0.3):
            fur(s, blob(p.hx + R * x, p.hy + R * 0.82, R * 0.3, R * 0.15, wob=0.02), grey, lambda x, y: 180, dark=deep, bulge=26, hair=22)
    return p.finish()


def puffs(s, spots, colour=(250, 250, 248), dark=(150, 168, 196)):
    """Cloud: overlapping balls of wool with a curl on some"""
    for x, y, r in spots:
        s.paint(blob(x, y, r, r * 0.92, n=16, wob=0.025), colour, away_from(x - r * 0.3, y - r * 0.4, 90), dark=dark, bulge=int(r * 0.6) + 4, stroke=(22, 4), line=4, relief=1.2)
        a0 = random.uniform(0, 6.28)
        s.trace([(x + r * 0.55 * (1 - q) * math.cos(a0 + q * 7), y + r * 0.5 * (1 - q) * math.sin(a0 + q * 7)) for q in np.linspace(0, 0.85, 30)], 3, (150, 160, 180), press=130)


def cloud_dragon(stage, asleep):
    p = Pet(stage, asleep, 221 + STAGES.index(stage) * 2 + asleep, 0.42)
    s, R, B = p.s, p.R, p.B
    teal, deep, gold, amber = (92, 196, 196), (24, 104, 124), (252, 220, 112), (206, 138, 48)
    skin = dict(dark=deep, stroke=(34, 4), line=5)
    horned = dict(dark=amber, bulge=22, stroke=(24, 4), line=5, relief=1.3)

    def spikes(line, size):
        """Little yellow triangles along the back"""
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            n = math.hypot(x1 - x0, y1 - y0)
            nx, ny = (y1 - y0) / n, -(x1 - x0) / n
            s.paint(curve([(x0, y0), ((x0 + x1) / 2 + nx * size, (y0 + y1) / 2 + ny * size), (x1, y1)], steps=6), gold, 60, **horned)

    def spots(pts):
        for x, y, r in pts:
            s.paint(blob(x, y, r, r * 0.8, wob=0.04), gold, 50, dark=amber, bulge=10, stroke=(14, 3), line=3)

    if asleep:
        spikes(p.body((-0.3, -0.48), (0.02, -0.6), (0.36, -0.62), (0.68, -0.5), (0.95, -0.26), (1.12, 0.04)), 60)
        s.paint(curve(p.body((-1.0, 0.72), (-0.95, 0.0), (-0.4, -0.5), (0.35, -0.6), (0.98, -0.22), (1.12, 0.35), (0.9, 0.74), (0.0, 0.8))), teal, lambda x, y: 20 + (x - p.bx) / B * 60, bulge=110, **skin)
        spots([(*q, B * r) for q, r in zip(p.body((0.1, -0.3), (0.36, -0.12), (0.62, -0.28)), (0.1, 0.07, 0.08))])
        s.paint(curve(p.body((0.22, 0.76), (0.26, 0.3), (0.6, 0.12), (0.92, 0.32), (0.96, 0.7), (0.7, 0.8))), teal, 70, bulge=50, **skin)
        # The tail comes round in front
        tail = curve(p.body((1.02, 0.1), (1.3, 0.42), (1.12, 0.86), (0.5, 0.98), (-0.12, 0.94), (-0.34, 0.82), (-0.1, 0.76), (0.45, 0.74), (0.86, 0.6)))
        s.paint(tail, teal, 8, bulge=40, **skin)
        spots([(*q, B * 0.05) for q in p.body((0.95, 0.72), (0.6, 0.85), (0.25, 0.86))])
    else:
        tip = p.body((0.42, 1.5), (0.9, 1.5), (1.24, 1.24), (1.42, 0.72), (1.62, 0.98), (1.52, 1.44), (1.12, 1.8), (0.5, 1.86))
        spikes(p.body((0.78, 1.4), (0.98, 1.34), (1.16, 1.18), (1.28, 0.98), (1.36, 0.78)), 52)
        s.paint(curve(tip), teal, lambda x, y: -40, bulge=50, **skin)
        spots([(*q, B * r) for q, r in zip(p.body((1.02, 1.6), (1.28, 1.36), (1.42, 1.08)), (0.07, 0.06, 0.045))])
        for sx in (-1, 1):
            at = lambda x, y: (p.bx + sx * B * x, p.by + B * y)
            wing = [at(0.5, 0.5), at(0.86, -0.06), at(1.3, -0.12), at(1.24, 0.12), at(1.32, 0.32), at(1.1, 0.4), at(1.08, 0.6), at(0.86, 0.58), at(0.66, 0.74)]
            s.paint(curve(wing, steps=8), gold, away_from(*at(0.5, 0.5)), dark=amber, bulge=40, stroke=(34, 4), line=5)
            for q in ((1.22, -0.06), (1.22, 0.3), (1.0, 0.54)):
                s.trace(curve([at(0.56, 0.5), at((0.56 + q[0]) / 2, (0.5 + q[1]) / 2 - 0.06), at(*q)], False), 4, amber, press=170)
            foot = curve([at(0.22, 1.2), at(0.6, 1.1), at(0.78, 1.4), at(0.76, 1.8), at(0.86, 1.98), at(0.5, 2.04), at(0.2, 1.98), at(0.24, 1.7)])
            s.paint(foot, teal, 84, bulge=50, **skin)
            for q in (0.36, 0.54, 0.72):
                s.paint(curve([at(q - 0.06, 1.97), at(q, 1.86), at(q + 0.06, 1.97), at(q, 2.07)]), (252, 246, 226), 80, dark=(190, 170, 150), bulge=8, stroke=(10, 3), line=4)
        s.paint(curve(p.body(*p.sides((0.0, -0.1), (0.5, 0.06), (0.68, 0.6), (0.74, 1.12), (0.5, 1.62), (0.0, 1.74)))), teal, lambda x, y: 90 - (x - p.bx) / B * 30, bulge=100, **skin)
        s.paint(curve(p.body(*p.sides((0.0, 0.0), (0.34, 0.2), (0.46, 0.7), (0.46, 1.16), (0.3, 1.54), (0.0, 1.62)))), (253, 230, 150), 4, dark=(222, 164, 82), bulge=70, stroke=(36, 4), line=4)
        for y in (0.62, 0.9, 1.18, 1.42):
            w = 0.44 if y < 1.3 else 0.36
            s.trace(curve(p.body((-w, y - 0.05), (0, y + 0.04), (w, y - 0.05)), False), 4, amber, press=170)
        for sx in (-1, 1):
            at = lambda x, y: (p.bx + sx * B * x, p.by + B * y)
            s.paint(curve([at(0.48, 0.24), at(0.76, 0.42), at(0.82, 0.84), at(0.6, 1.1), at(0.36, 1.06), at(0.42, 0.86), at(0.52, 0.72), at(0.42, 0.46)]), teal, 90 + sx * 14, bulge=44, **skin)
            for q in ((0.36, 1.0), (0.45, 1.08), (0.56, 1.1)):
                x, y = at(*q)
                s.paint(curve([(x - 9, y - 10), (x, y + 24), (x + 9, y - 10)]), (252, 246, 226), 80, dark=(190, 170, 150), bulge=6, stroke=(10, 3), line=3)

    # Wool behind the head, then the head, then wool under the chin
    puffs(s, [(*q, R * r) for q, r in [((p.hx + R * 0.98 * math.cos(a), p.hy + R * (0.2 + 0.74 * math.sin(a))), 0.27) for a in np.linspace(-0.25, math.pi + 0.25, 11)]])
    for sx in (-1, 1):
        at = lambda x, y: (p.hx + sx * R * x, p.hy + R * y)
        s.paint(curve([at(0.8, -0.34), at(1.02, -0.6), at(1.3, -0.6), at(1.22, -0.34), at(0.96, -0.14)]), teal, 20 * sx, bulge=26, **skin)
        s.paint(curve([at(0.94, -0.34), at(1.06, -0.48), at(1.2, -0.5), at(1.12, -0.36), at(1.0, -0.26)]), (250, 200, 176), 20 * sx, bulge=14, stroke=(16, 3), line=3)
        s.paint(curve([at(0.3, -0.72), at(0.36, -1.0), at(0.34, -1.26), at(0.54, -1.12), at(0.68, -1.3), at(0.74, -1.0), at(0.62, -0.62)], steps=10), gold, 80, **horned)
        for q in (0.86, 0.98):
            s.trace(curve([at(0.38, -q), at(0.52, -q + 0.06), at(0.68, -q)], False), 4, amber, press=170)
    spikes(p.head((-0.24, -0.78), (0, -0.84), (0.24, -0.78)), 56)
    s.paint(curve(p.head(*p.sides((0.0, -0.84), (0.5, -0.76), (0.86, -0.42), (0.92, 0.02), (0.84, 0.42), (0.46, 0.7), (0.0, 0.76)))), teal, lambda x, y: math.degrees(math.atan2(y - p.hy - R * 0.3, x - p.hx)) + 90, bulge=110, **skin)
    spots([(*q, R * r) for q, r in zip(p.head((-0.12, -0.56), (0.1, -0.62), (0.06, -0.44)), (0.07, 0.06, 0.045))])
    s.paint(curve(p.head(*p.sides((0.0, 0.1), (0.36, 0.12), (0.56, 0.34), (0.4, 0.62), (0.0, 0.68)))), (150, 222, 214), 6, dark=(64, 160, 164), bulge=50, stroke=(28, 4), line=0)
    for sx in (-1, 1):
        x, y = p.hx + sx * R * 0.42, p.hy - R * 0.12
        eye(s, x, y, R * 0.145, asleep, white=True)
        tint(s, p.hx + sx * R * 0.68, p.hy + R * 0.26, R * 0.13, R * 0.09, (244, 140, 146), 0.7)
        s.paint(blob(p.hx + sx * R * 0.12, p.hy + R * 0.2, R * 0.03, R * 0.022, wob=0), deep, 60, bulge=4, stroke=(8, 3), line=3)
    if asleep:
        smile(s, p.hx, p.hy + R * 0.42, R * 0.16)
        for x in (-0.5, 0.36):
            s.paint(blob(p.hx + R * x, p.hy + R * 0.86, R * 0.28, R * 0.14, wob=0.02), teal, 10, bulge=26, **skin)
    else:
        s.paint(curve(p.head((-0.27, 0.34), (0, 0.4), (0.27, 0.34), (0.17, 0.55), (0, 0.61), (-0.17, 0.55))), (120, 48, 58), 10, bulge=14, stroke=(16, 3), line=6)
        s.paint(curve(p.head((-0.13, 0.54), (0, 0.48), (0.13, 0.54), (0, 0.6))), (240, 130, 136), 10, bulge=10, stroke=(12, 3), line=0)
        for x in (-0.17, 0.17):
            s.paint(dense(p.head((x - 0.045, 0.375), (x + 0.045, 0.375), (x, 0.45)), 8), (254, 252, 244), 80, bulge=6, stroke=(8, 3), line=3)
    return p.finish()


PETS = {"pet_koala": koala, "pet_boss_cloud_dragon": cloud_dragon}


# ---- the room ----

def planks(s, pts, colour, deep, lines, way=0):
    """Wood: paint, then grain along it"""
    s.paint(pts, colour, way, dark=deep, bulge=26, stroke=(60, 4), line=5)
    for line in lines:
        s.trace(line, 3, deep, press=120)


def wash_wall(colour, line, motif=None):
    """Painted boards. Stands at the back, so it stays pale and quiet"""
    s = Fine(1400, 560, seed=300 + colour[0] + colour[2])
    s.paint([(-30, -30), (1430, -30), (1430, 590), (-30, 590)], colour, 88, dark=mix(line, darker(line), 0.25), light=mix(colour, (255, 255, 252), 0.5), bulge=8, relief=0.35, stroke=(80, 6), line=0, lit=0.06)
    for i in range(1, 14):
        x = i * 100
        s.trace([(x + 2 * math.sin(y / 90 + i), y) for y in range(-10, 571, 10)], 4, darker(line, 0.72), press=140)
        s.trace([(x + 6, y) for y in range(-10, 571, 10)], 4, mix(colour, (255, 255, 252), 0.7), press=150)
    if motif:
        motif(s)
    # Skirting board
    s.paint([(-20, 506), (1420, 506), (1420, 580), (-20, 580)], (206, 168, 122), 2, dark=(138, 98, 66), bulge=20, stroke=(70, 5), line=5)
    s.trace([(x, 522) for x in range(-10, 1411, 10)], 3, (138, 98, 66), press=150)
    return Image.fromarray((np.clip(s.rgb, 0, 1) * 255).astype(np.uint8))


def floor_wood():
    s = Fine(1400, 520, seed=331)
    wood, deep = (222, 178, 130), (146, 100, 64)
    s.paint([(-30, -30), (1430, -30), (1430, 550), (-30, 550)], wood, 0, dark=deep, bulge=8, relief=0.4, stroke=(90, 6), line=0)
    y, rows = 0.0, 0
    while y < 520:
        deep_y = 34 + rows * 13
        for x0 in np.arange(-200 + (rows * 317) % 420, 1400, 420):
            tone = random.uniform(-0.1, 0.12)
            s.paint([(x0, y), (x0 + 420, y), (x0 + 420, y + deep_y), (x0, y + deep_y)], mix(wood, deep if tone < 0 else (255, 240, 214), abs(tone) * 1.8), 0, dark=deep, bulge=10, relief=0.6, stroke=(90, 5), line=0)
            s.trace([(x0, y + 1), (x0 + 420, y + 1)], 3, deep, press=170)
            s.trace([(x0, y), (x0, y + deep_y)], 3, deep, press=170)
            for _ in range(3):
                gx, gy = x0 + random.uniform(20, 200), y + random.uniform(0.2, 0.8) * deep_y
                s.trace([(gx + t, gy + 3 * math.sin(t / 40)) for t in range(0, int(random.uniform(80, 190)), 8)], 2, deep, press=100)
        y, rows = y + deep_y, rows + 1
    return Image.fromarray((np.clip(s.rgb, 0, 1) * 255).astype(np.uint8))


def round_rug():
    s = Fine(1300, 380, seed=341)
    for r, c, d in ((1, (218, 146, 122), (146, 74, 66)), (0.83, (244, 222, 184), (190, 148, 104)), (0.62, (180, 200, 150), (104, 132, 88)), (0.38, (246, 224, 186), (190, 148, 104)), (0.16, (218, 146, 122), (146, 74, 66))):
        s.paint(blob(650, 190, 600 * r, 150 * r, n=40, wob=0.004), c, lambda x, y: math.degrees(math.atan2((y - 190) * 4, x - 650)) + 90, dark=d, bulge=20, relief=0.7, stroke=(26, 5), line=5)
    fringe = [([(650 + 600 * math.cos(a), 190 + 150 * math.sin(a)), (650 + 630 * math.cos(a), 190 + 172 * math.sin(a) + 4)], (150, 96, 80), 4) for a in np.arange(0, 6.28, 0.035)]
    strokes(s, fringe)
    return scissors(s, 560, 16)


def basket_bed():
    s = Fine(1200, 760, seed=342)
    cane, deep = (218, 168, 106), (128, 80, 48)
    s.paint(blob(600, 270, 520, 180, n=30, wob=0.004), (150, 104, 66), 10, bulge=40, stroke=(40, 5))
    # A soft mattress with a tartan of thin lines
    s.paint(curve([(130, 290), (220, 170), (420, 128), (600, 120), (780, 128), (980, 170), (1070, 290), (900, 400), (600, 430), (300, 400)]), (226, 236, 222), 8, dark=(140, 160, 156), bulge=60, stroke=(44, 5), line=5)
    for x0, x1 in ((330, 250), (510, 480), (690, 720), (870, 950)):
        s.trace(curve([(x0, 152), ((x0 + x1) / 2 + 8, 270), (x1, 410)], False), 3, (140, 160, 156), press=150)
    s.trace(curve([(160, 300), (380, 250), (600, 240), (820, 250), (1040, 300)], False), 3, (140, 160, 156), press=150)
    for x, y in ((420, 330), (600, 185), (790, 335)):
        for dx, dy, q in ((0, 8, 17), (-22, -10, 8), (-8, -18, 8), (9, -18, 8), (23, -10, 8)):
            s.paint(blob(x + dx, y + dy, q, q * 0.75, wob=0.01), (236, 150, 146), 20, bulge=6, stroke=(10, 3), line=2)
    front = curve([(76, 268), (190, 380), (400, 436), (600, 446), (800, 436), (1010, 380), (1124, 268)], False)
    under = curve([(1090, 470), (1010, 610), (820, 676), (600, 688), (380, 676), (190, 610), (110, 470)], False)
    s.paint(front + under, cane, 4, dark=deep, bulge=60, stroke=(36, 5))
    # Woven: short bent strips, each row shifted by half
    for row in range(4):
        for i in range(17):
            u = (i + (row % 2) / 2) / 16.5
            if u > 1:
                continue
            x = 120 + 960 * u
            bend = 1 - ((x - 600) / 520) ** 2
            y = 336 + row * (30 + 20 * max(0, bend)) + 118 * max(0, bend) ** 0.5
            w = 40 * (0.55 + 0.45 * max(0, bend))
            if y > 650 or bend < 0.2:
                continue
            s.paint(curve([(x - w, y), (x, y - 19), (x + w, y), (x, y + 19)], steps=6), mix(cane, (250, 214, 150), 0.25), 2, dark=deep, bulge=12, stroke=(24, 4), line=4, relief=1.3)
    rim = curve([(70, 262), (190, 372), (400, 430), (600, 440), (800, 430), (1010, 372), (1130, 262)], False)
    lower = [(x, y + 46) for x, y in rim[::-1]]
    s.paint(rim + lower, cane, 20, dark=deep, bulge=18, stroke=(24, 5), relief=1.3)
    for i in range(6, len(rim) - 4, 4):
        x, y = rim[i]
        s.trace([(x - 12, y + 3), (x + 12, y + 42)], 4, deep, press=170)
    return scissors(s, 440, 18)


def leafy_plant():
    s = Fine(1100, 1420, seed=343)
    leaf, deep = (132, 184, 104), (44, 98, 66)
    root = (550, 960)
    for x, y, long, wide, lean, k in ((90, 330, 430, 210, 52, 0.1), (1010, 310, 430, 210, -52, 0.0), (270, 100, 440, 220, 28, 0.3), (830, 90, 440, 220, -28, 0.2), (550, 40, 460, 230, 0, 0.4), (80, 690, 390, 180, 82, 0.0), (1020, 670, 390, 180, -82, 0.1), (360, 430, 420, 200, 24, 0.3), (740, 420, 420, 200, -26, 0.45)):
        a = math.radians(90 - lean * 0.75)
        ax, ay = math.cos(a) * long, math.sin(a) * long
        s.trace(curve([(x + ax * 0.5, y + ay * 0.5), ((x + ax + root[0]) / 2, (y + ay + root[1]) / 2 - 20), root], False), 13, (88, 132, 72))
        at = lambda u, v: (x + ax * u - math.sin(a) * wide * v, y + ay * u + math.cos(a) * wide * v)
        s.paint(curve([at(0, 0), at(0.25, 0.42), at(0.6, 0.55), at(0.88, 0.3), at(1, 0), at(0.88, -0.3), at(0.6, -0.55), at(0.25, -0.42)], steps=9), mix(leaf, (214, 232, 140), k), 90 - lean * 0.75 + 36, dark=deep, bulge=44, stroke=(34, 5), line=5, folds=[([at(0.08, 0), at(0.95, 0)], 12, -0.3)])
        s.trace([at(0.04, 0), at(0.98, 0)], 4, deep, press=190)
        for u in (0.3, 0.48, 0.66, 0.82):
            for v in (-1, 1):
                s.trace(curve([at(u, 0), at(u - 0.08, v * 0.2), at(u - 0.18, v * 0.4)], False), 3, deep, press=130)
    clay, dark = (222, 138, 100), (140, 68, 52)
    s.paint(blob(550, 962, 196, 40, wob=0.005), (116, 82, 62), 5, bulge=16, stroke=(24, 5), line=4)
    s.paint(curve([(362, 1010), (738, 1010)], False) + curve([(700, 1340), (550, 1362), (400, 1340)], False), clay, 86, dark=dark, bulge=70, stroke=(46, 5), relief=1.2)
    s.paint([*curve([(336, 962), (550, 1006), (764, 962)], False), *curve([(756, 1048), (550, 1092), (344, 1048)], False)], mix(clay, (255, 220, 190), 0.25), 4, dark=dark, bulge=26, stroke=(36, 5), relief=1.2)
    s.trace([(386 + i * 4, 1190 + 20 * math.sin(math.pi * i / 82) + 22 * math.sin(i * 0.46)) for i in range(83)], 11, (250, 226, 190), press=220)
    return scissors(s, 440, 20)


def bookshelf():
    s = Fine(1080, 1420, seed=344)
    wood, deep = (206, 154, 104), (112, 70, 46)
    board = lambda x0, y0, x1, y1, way, c=wood: s.paint(dense([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 20), c, way, dark=deep, bulge=18, stroke=(60, 5), line=5)
    for x in (120, 880):
        board(x, 1310, x + 80, 1366, 88)
    board(70, 60, 1010, 1320, 88, (150, 106, 74))
    shades = ((132, 176, 200), (222, 130, 110), (168, 194, 136), (240, 204, 116), (186, 156, 208), (242, 168, 172))
    for shelf in range(3):
        base = 450 + shelf * 415
        x = 126.0
        i = shelf * 2
        while x < (640 if shelf != 1 else 900):
            w, h = random.uniform(44, 76), random.uniform(230, 318)
            c = shades[i % 6]
            lean = 0
            if x + w > (620 if shelf != 1 else 880):
                lean = 46
            s.paint(dense([(x + lean, base - h), (x + w + lean, base - h + lean * 0.24), (x + w, base), (x, base)], 16), c, 88, dark=darker(c, 0.55), bulge=16, stroke=(44, 4), line=5, relief=1.2)
            for q in (0.16, 0.24, 0.8):
                s.trace([(x + 7 + lean * (1 - q), base - h * (1 - q)), (x + w - 7 + lean * (1 - q), base - h * (1 - q))], 5, mix(c, (255, 250, 230), 0.75), press=210)
            x += w + 4 + lean * 0.8
            i += 1
        board(90, base, 990, base + 42, 1)
    # Things she might have found: a globe, a little plant
    s.paint(blob(800, 330, 84, n=20, wob=0.005), (124, 190, 214), 30, dark=(48, 104, 146), bulge=40, stroke=(28, 4), line=5)
    for land in ([(740, 300), (780, 262), (820, 290), (800, 340), (760, 350)], [(830, 350), (870, 326), (866, 372), (838, 392)]):
        s.paint(curve(land), (158, 196, 118), 50, bulge=12, stroke=(16, 4), line=3)
    s.paint(curve([(760, 450), (780, 416), (820, 416), (840, 450)]), wood, 0, dark=deep, bulge=10, stroke=(20, 4), line=5)
    s.trace(curve([(770, 250), (890, 270), (900, 380), (800, 424)], False), 9, (176, 130, 62))
    for lean, long in ((-46, 120), (-16, 150), (16, 146), (48, 116)):
        pen.small_leaf(s, 800, 1170, long, 62, lean + 180, (132, 184, 104))
    s.paint(curve([(730, 1160), (870, 1160), (850, 1282), (750, 1282)], steps=6), (222, 138, 100), 86, dark=(140, 68, 52), bulge=26, stroke=(30, 5), line=5)
    for x0, x1 in ((62, 116), (964, 1018)):
        board(x0, 56, x1, 1326, 88)
    board(40, 34, 1040, 86, 1, (222, 172, 120))
    board(56, 1286, 1024, 1330, 1)
    return scissors(s, 480, 20)


# ---- things that go with a pet ----

def nest():
    s = Fine(1300, 700, seed=361)
    straw, deep = (226, 182, 112), (132, 88, 48)
    s.paint(curve([(50, 150), (330, 270), (650, 300), (970, 270), (1250, 150), (1270, 400), (1080, 600), (650, 660), (220, 600), (30, 400)]), straw, 10, dark=deep, bulge=90, stroke=(70, 5), line=0)
    # Straws and twigs laid along the bowl
    for i in range(230):
        x = random.uniform(70, 1230)
        top, low = 150 + 150 * (1 - ((x - 650) / 600) ** 2), 180 + 470 * max(0, 1 - ((x - 650) / 630) ** 2) ** 0.5
        y, long = random.uniform(top + 10, max(top + 20, low - 10)), random.uniform(50, 130)
        a = math.radians((x - 650) / 600 * -34 * (1 if y < 380 else 1.5) + random.gauss(0, 16))
        c = mix(random.choice((straw, (242, 210, 146), (196, 146, 86))), deep, max(0, (y - 380) / 700))
        line = curve([(x - math.cos(a) * long, y - math.sin(a) * long), (x, y + random.uniform(-8, 8)), (x + math.cos(a) * long, y + math.sin(a) * long)], False, 6)
        strokes(s, [([(u + 2, v + 4) for u, v in line], deep, 9), (line, c, 8), ([(u, v - 2) for u, v in line], mix(c, (255, 246, 214), 0.5), 2)], 0.95)
    for x, y, lean in ((190, 330, 60), (1080, 380, -70), (560, 470, 80)):
        pen.small_leaf(s, x, y, 110, 60, lean, (150, 188, 112))
    return scissors(s, 420, 18)


def medal():
    s = Fine(900, 1060, seed=362)
    for sx in (-1, 1):
        s.paint(dense([(450 + sx * 20, 560), (450 + sx * 210, 480), (450 + sx * 310, 960), (450 + sx * 190, 900), (450 + sx * 110, 1000)], 12), (110, 164, 204), 80 * sx, dark=(46, 86, 138), bulge=40, stroke=(44, 5))
    s.paint(blob(450, 370, 330, n=30, wob=0.003), (246, 200, 84), away_from(450, 370, 90), dark=(184, 116, 34), bulge=60, stroke=(40, 5), relief=1.3, line=8)
    s.paint(blob(450, 370, 250, n=30, wob=0.003), (252, 222, 132), 50, dark=(212, 148, 54), bulge=40, stroke=(36, 5), line=5)
    s.paint(dense(star(450, 380, 200), 10), (255, 250, 226), 50, dark=(230, 180, 96), bulge=40, stroke=(28, 4), line=6)
    return scissors(s, 160, 40)


ROOM = {f.__name__: f for f in (round_rug, basket_bed, leafy_plant, bookshelf)}
PAINTS = {"wall_cream": partial(wash_wall, (250, 238, 212), (226, 200, 160)), "floor_wood": floor_wood}

JOBS = {
    **{f"pets/{pet}-{stage}{'-sleep' if asleep else ''}": partial(f, stage, asleep) for pet, f in PETS.items() for stage in STAGES for asleep in (False, True)},
    **{f"pets/{f.__name__}": f for f in (nest, medal)},
    **{f"room/{n}": f for n, f in {**ROOM, **PAINTS}.items()},
}


def run(name):
    pen.save(JOBS[name](), name, 84)


if __name__ == "__main__":
    wanted = [n for n in JOBS if not sys.argv[1:] or any(a in n for a in sys.argv[1:])]
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, wanted))

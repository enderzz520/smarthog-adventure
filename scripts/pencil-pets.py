#!/usr/bin/env python3
"""
Pets, their room, food and toys in fine coloured pencil. The pencil itself is Fine in pencil-draw.py.
Every pet is drawn from the same few functions at three ages, awake and asleep; hopping and chewing are done by CSS.

Run: uv run --with pillow --with numpy python3 scripts/pencil-pets.py [name ...]
"""
import base64, importlib.util, io, math, random, sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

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


def beam(s, x, y, w, width=7):
    """A plain smile, for faces without a nose"""
    s.trace(curve([(x - w, y - w * 0.16), (x - w * 0.55, y + w * 0.24), (x, y + w * 0.38), (x + w * 0.55, y + w * 0.24), (x + w, y - w * 0.16)], False), width, INK)


def smile(s, x, y, w, h=0.35, width=6):
    s.trace(curve([(x - w, y - w * 0.1), (x - w * 0.55, y + w * h), (x, y), (x + w * 0.55, y + w * h), (x + w, y - w * 0.1)], False), width, INK)


def frame(cx, cy, k, sx=1):
    """Own units: (0, 0) is (cx, cy); sx=-1 mirrors"""
    return lambda x, y: (cx + sx * k * x, cy + k * y)


def ring(at, pts, steps=14):
    """Closed curve through the right half of an outline, mirrored"""
    return curve([at(x, y) for x, y in [*pts, *[(-x, y) for x, y in pts[::-1] if x]]], steps=steps)


def loop(at, *pts, steps=14):
    return curve([at(x, y) for x, y in pts], steps=steps)


def wild_eye(s, x, y, r, asleep, sx, look=0.0):
    """The road monsters' eyes: an almond of white with a tall dark pupil"""
    if asleep:
        return eye(s, x, y + r * 0.2, r, True)
    s.paint(curve([(x - sx * r * 1.45, y + r * 0.12), (x - sx * r * 0.7, y - r * 0.86), (x + sx * r * 0.45, y - r * 1.0), (x + sx * r * 1.5, y - r * 0.12), (x + sx * r * 0.7, y + r * 0.86), (x - sx * r * 0.6, y + r * 0.84)]), (252, 250, 242), 60, dark=(196, 202, 208), bulge=18, stroke=(18, 3), line=7)
    x += look * r
    s.paint(blob(x, y, r * 0.58, r * 0.78, n=20, wob=0.005), (42, 34, 36), 80, light=(74, 60, 58), dark=(18, 14, 18), bulge=12, stroke=(14, 3), line=3)
    for dx, dy, q in ((-0.2, -0.3, 0.22), (0.2, 0.26, 0.1)):
        s.paint(blob(x + dx * r, y + dy * r, q * r, wob=0), (255, 255, 252), 60, bulge=6, stroke=(8, 3), line=0, lit=0.4)


def grin(s, at, w, h, fangs=(), tongue=True, width=7):
    """Open laughing mouth. fangs: (x, 1 = from the top / -1 = from below)"""
    top = lambda x: 0.16 * w * (x / w) ** 2 * -1 + 0.0
    s.paint(curve([at(-w, -0.18 * w), at(-w * 0.5, -0.03 * w), at(0, 0.02 * w), at(w * 0.5, -0.03 * w), at(w, -0.18 * w), at(w * 0.72, h * 0.62), at(0, h), at(-w * 0.72, h * 0.62)]), (96, 40, 50), 12, dark=(52, 24, 34), bulge=16, stroke=(18, 3), line=width)
    if tongue:
        s.paint(loop(at, (-w * 0.45, h * 0.78), (0, h * 0.52), (w * 0.45, h * 0.78), (0, h * 0.95)), (240, 132, 138), 10, bulge=10, stroke=(12, 3), line=0)
    for x, side in fangs:
        y = top(x) + 0.01 if side > 0 else h * (0.93 - 0.35 * abs(x) / w)
        q = w * 0.13
        s.paint(dense([at(x - q, y), at(x + q, y), at(x, y + side * h * 0.3)], 8), (255, 252, 242), 80, bulge=6, stroke=(8, 3), line=3)


def sparkle(s, x, y, r):
    s.paint(curve([(x + (r if i % 2 == 0 else r * 0.36) * math.cos(i * math.pi / 4 - math.pi / 2), y + (r if i % 2 == 0 else r * 0.36) * math.sin(i * math.pi / 4 - math.pi / 2)) for i in range(8)], steps=5), (253, 218, 96), 50, dark=(214, 146, 48), bulge=12, stroke=(16, 3), line=5)


def cloud(s, spots, colour=(250, 250, 250), dark=(170, 184, 208)):
    """One fluffy bank: a single soft outline round all the lumps, loose curls inside"""
    for x, y, r in spots:
        s.paint(blob(x, y, r + 5, r * 0.95 + 5, n=18, wob=0.02), (122, 124, 138), 40, line=0, bulge=8, stroke=(16, 3), relief=0)
    for x, y, r in spots:
        s.paint(blob(x, y, r, r * 0.95, n=18, wob=0.02), colour, 40, dark=dark, line=0, bulge=int(r * 0.7) + 4, stroke=(24, 4), relief=0.55, lit=0.16)
    for x, y, r in spots:
        a0 = random.uniform(2.2, 4.4)
        s.trace([(x + r * 0.62 * math.cos(a0 + q), y + r * 0.58 * math.sin(a0 + q)) for q in np.linspace(0, random.uniform(1.6, 2.6), 16)], 3, (158, 166, 188), press=120)


def bat_wing(s, at, colour, dark, size=1.0):
    """Dragon wing from the shoulder at (0, 0) outwards and up"""
    w = lambda x, y: at(x * size, y * size)
    s.paint(curve([w(0, 0.08), w(0.3, -0.5), w(0.86, -0.72), w(0.8, -0.42), w(0.98, -0.2), w(0.72, -0.1), w(0.72, 0.14), w(0.46, 0.12), w(0.2, 0.34)], steps=9), colour, away_from(*w(0, 0.1)), dark=dark, bulge=36, stroke=(34, 4), line=6)
    for q in ((0.82, -0.66), (0.9, -0.2), (0.66, 0.1)):
        s.trace(curve([w(0.06, 0.08), w(q[0] / 2, q[1] / 2 - 0.04), w(*q)], False), 4, dark, press=180)


def feather_wing(s, at, colour, dark, size=1.0, ragged=0.0):
    """Bird wing from the shoulder at (0, 0): the arm goes up and out, long feathers hang from it. ragged: how pointed they are"""
    w = lambda x, y: at(x * size, y * size)
    tips = [(1.12, -0.66), (1.14, -0.32), (1.04, -0.02), (0.86, 0.22), (0.62, 0.38), (0.36, 0.44)]
    roots = [(0.72, -0.44), (0.7, -0.24), (0.6, -0.08), (0.46, 0.04), (0.3, 0.12), (0.14, 0.16)]
    for (tx, ty), (rx, ry) in zip(tips[::-1], roots[::-1]):  # from the body outwards, each over the last
        n = math.hypot(tx - rx, ty - ry)
        nx, ny = -(ty - ry) / n, (tx - rx) / n
        rx, ry = rx - (tx - rx) * 0.5, ry - (ty - ry) * 0.5
        u = lambda q, v: w(rx + (tx - rx) * q + nx * v, ry + (ty - ry) * q + ny * v)
        way = math.degrees(math.atan2(u(1, 0)[1] - u(0, 0)[1], u(1, 0)[0] - u(0, 0)[0]))
        s.paint(curve([u(0, -0.1), u(0.6, -0.15), u(0.88, -0.11 + 0.05 * ragged), u(1 + 0.08 * ragged, 0), u(0.88, 0.11 - 0.05 * ragged), u(0.6, 0.15), u(0, 0.1)], steps=8), colour, way, dark=dark, bulge=16, stroke=(28, 4), line=5)
        s.trace([u(0.4, 0), u(0.94, 0)], 3, dark, press=130)
    s.paint(curve([w(-0.08, 0.2), w(0.02, -0.16), w(0.36, -0.52), w(0.74, -0.76), w(1.06, -0.84), w(0.98, -0.6), w(0.76, -0.38), w(0.56, -0.16), w(0.32, 0.08), w(0.1, 0.24)], steps=9), mix(colour, (255, 255, 248), 0.28), away_from(*w(0, 0.3)), dark=dark, bulge=30, stroke=(26, 4), line=5)
    for x, y in ((0.26, -0.16), (0.44, -0.32), (0.64, -0.48), (0.24, 0.02)):
        s.trace(curve([w(x - 0.08, y - 0.02), w(x + 0.02, y + 0.08), w(x + 0.1, y - 0.04)], False), 3, dark, press=140)


class Pet:
    """The sheet of one pet at one age. Babies: big head, small body, and horns or wings only just showing (g runs 0..1)."""

    def __init__(self, stage, asleep, seed, top=0.1, R=(322, 290, 276), B=(188, 256, 306)):
        self.s = Fine(1500, 1500, seed=seed + STAGES.index(stage) * 2 + asleep)
        self.stage, self.asleep, self.neck = stage, asleep, None
        age = STAGES.index(stage)
        self.g, self.R, self.B = age / 2, R[age], B[age]
        if asleep:
            # Lying on the page: head down on the paws, body behind it
            self.B *= (1.25, 1.06, 0.94)[age]
            self.bx, self.by = 900, 850
            self.hx, self.hy = 900 - self.B * 0.6 - self.R * 0.42, 850 + self.B * 0.82 - self.R * 0.92
        else:
            self.hx, self.hy = 750, 130 + self.R * (1 + top)
            self.bx, self.by = 750, self.hy + self.R * 0.6
        self.H, self.Hl = frame(self.hx, self.hy, self.R), frame(self.hx, self.hy, self.R, -1)
        self.T, self.Tl = frame(self.bx, self.by, self.B), frame(self.bx, self.by, self.B, -1)
        self.radial = lambda x, y: math.degrees(math.atan2(y - self.hy - self.R * 0.15, x - self.hx))
        self.down = lambda x, y: 90 - (x - self.bx) / self.B * 24

    def finish(self, size=420):
        """neck: where a scarf ties, in percent of the square box the picture is shown in"""
        s = self.s
        out = scissors(s, size)
        if not self.asleep and self.neck:
            on = Image.fromarray((s.alpha > 0.5).astype(np.uint8) * 255).getbbox()
            w, h = on[2] - on[0] + 44, on[3] - on[1] + 44
            x, y, wide = self.neck
            n = max(w, h)
            self.fit = [round(50 + ((x - on[0] + 22) - w / 2) / n * 100), round(100 - (on[3] + 22 - y) / n * 100), round(wide / n * 100)]
        return out


# ---- animals that sit up and lie down ----

def critter(stage, asleep, seed, coat, deep, head=None, belly=None, furry=True, feet="sole", claw=(84, 72, 72), toes=(222, 164, 158), top=0.1, back=None, ears=None, face=None, chest=None, crown=None, lie=None, fold=None, shape=None, **size):
    """One body for all furry and scaly friends; the hooks add what makes each of them itself. Hooks get (pet, cover)."""
    p = Pet(stage, asleep, seed, top, **size)
    s, R, B, H, T = p.s, p.R, p.B, p.H, p.T
    head = head or coat

    def cover(pts, colour, way, dark=deep, **kw):
        if furry:
            fur(s, pts, colour, way, dark=dark, **kw)
        else:
            kw.pop("hair", 0), kw.pop("edge", 0)
            s.paint(pts, colour, way, **{"dark": dark, "stroke": (34, 4), "line": 6, "bulge": 60, **kw})

    if asleep:
        if lie:
            lie(p, cover)
        cover(loop(T, (-1.0, 0.72), (-0.95, 0.0), (-0.4, -0.5), (0.35, -0.58), (0.92, -0.22), (1.04, 0.35), (0.84, 0.74), (0.0, 0.8)), coat, lambda x, y: 20 + (x - p.bx) / B * 50, bulge=110)
        cover(loop(T, (0.24, 0.76), (0.26, 0.32), (0.6, 0.12), (0.92, 0.3), (0.98, 0.66), (0.72, 0.82)), coat, lambda x, y: 70, bulge=60)
        cover(loop(T, (0.36, 0.84), (0.38, 0.62), (0.72, 0.58), (1.06, 0.66), (1.04, 0.86), (0.72, 0.9)), coat, lambda x, y: 10, bulge=36)
        if fold:
            fold(p)
    else:
        if back:
            back(p, cover)
        for A, sx in ((p.T, 1), (p.Tl, -1)):
            if feet == "stand":
                cover(loop(A, (0.16, 1.3), (0.7, 1.2), (0.76, 1.5), (0.68, 1.78), (0.82, 1.92), (0.48, 1.98), (0.16, 1.92), (0.2, 1.7)), coat, lambda x, y: 84, bulge=44)
                for q in (0.3, 0.48, 0.66):
                    s.paint(loop(A, (q - 0.055, 1.91), (q, 1.81), (q + 0.055, 1.91), (q, 2.01)), (253, 248, 230), 80, dark=(190, 170, 150), bulge=8, stroke=(10, 3), line=4)
            else:
                cover(loop(A, (0.3, 1.0), (0.62, 0.86), (0.96, 1.0), (1.02, 1.32), (0.86, 1.62), (0.4, 1.66)), coat, p.down, bulge=60)
        cover(ring(T, ((0.0, -0.1), (0.52, 0.04), (0.8, 0.56), (0.86, 1.1), (0.6, 1.56), (0.0, 1.68)) if feet == "stand" else ((0.0, -0.1), (0.52, 0.06), (0.72, 0.6), (0.78, 1.16), (0.52, 1.6), (0.0, 1.7))), coat, p.down, bulge=100)
        if belly:
            cover(ring(T, ((0.0, 0.05), (0.34, 0.2), (0.46, 0.72), (0.44, 1.24), (0.0, 1.56))), belly, p.down, dark=darker(belly, 0.72), bulge=70, edge=0.7, **({} if furry else {"line": 4}))
        if chest:
            chest(p, cover)
        for A, sx in ((p.T, 1), (p.Tl, -1)):
            if feet == "sole":
                x, y = A(0.9, 1.42)
                cover(blob(x, y, B * 0.32, B * 0.35, wob=0.02), coat, lambda x, y: -90, bulge=40, hair=22)
                s.paint(blob(x, y + B * 0.07, B * 0.17, B * 0.15, wob=0.02), toes, 60, bulge=20, stroke=(18, 4), line=3)
                for q in (-0.17, 0, 0.17):
                    s.paint(blob(x + B * q, y - B * (0.19 - abs(q) * 0.35), B * 0.055, wob=0.02), toes, 60, bulge=8, stroke=(10, 3), line=3)
            elif feet == "long":
                cover(loop(A, (0.2, 1.72), (0.24, 1.46), (0.52, 1.42), (0.86, 1.56), (0.94, 1.74), (0.6, 1.84), (0.32, 1.84)), coat, lambda x, y, sx=sx: 90 - sx * 70, bulge=36, hair=22)
                for q in (0.6, 0.76):
                    s.trace(curve([A(q, 1.8), A(q + 0.03, 1.72), A(q + 0.02, 1.66)], False), 4, INK, press=170)
            cover(loop(A, (0.5, 0.16), (0.76, 0.42), (0.76, 0.86), (0.52, 1.16), (0.26, 1.16), (0.28, 0.96), (0.46, 0.7), (0.38, 0.36)), coat, lambda x, y, sx=sx: 90 + sx * 24, bulge=50)
            for q in ((0.28, 1.12), (0.38, 1.16), (0.48, 1.14)):
                s.trace([A(*q), A(q[0] - 0.02, q[1] - 0.08)], 4, INK, press=160)
        tint(s, p.bx, p.by + B * 0.1, B * 0.5, B * 0.16, darker(deep, 0.8), 0.5)
        p.neck = (*T(0, 0.12), R * 1.5)
    if ears:
        ears(p, cover)
    cover(ring(H, shape or ((0.0, -0.86), (0.5, -0.8), (0.88, -0.44), (0.98, 0.06), (0.8, 0.52), (0.42, 0.78), (0.0, 0.84))), head, p.radial if furry else (lambda x, y: p.radial(x, y) + 90), bulge=110)
    face(p, cover)
    if crown:
        crown(p, cover)
    if asleep:
        for x in (-0.6, 0.3):
            cover(blob(*H(x, 0.82), R * 0.28, R * 0.14, wob=0.02), coat, lambda x, y: 180, bulge=26, hair=22)
    return p


def round_ears(x, y, r, colour, inner, inner_dark):
    def draw(p, cover):
        for A in (p.H, p.Hl):
            cx, cy = A(x, y)
            out = lambda u, v, cx=cx, cy=cy: math.degrees(math.atan2(v - cy, u - cx))
            cover(blob(cx, cy, p.R * r, p.R * r * 0.96, wob=0.02), colour, out, bulge=40, hair=30)
            cover(blob(*A(x, y + r * 0.1), p.R * r * 0.6, p.R * r * 0.58, wob=0.03), inner, out, dark=inner_dark, bulge=22, hair=24, edge=0.7)
    return draw


def plain_face(muzzle=None, nose=(0.15, 0.1), nose_y=0.18, nose_colour=(70, 60, 64), cheeks=(244, 140, 144), blush=0.6, eyes=(0.42, 0.0, 0.135), mouth=0.17, big_smile=False):
    def draw(p, cover):
        s, R, H = p.s, p.R, p.H
        if muzzle:
            tint(s, *H(0, 0.36), R * 0.36, R * 0.22, muzzle, 0.95)
        for sx in (-1, 1):
            if cheeks:
                tint(s, *H(sx * 0.64, 0.3), R * 0.14, R * 0.1, cheeks, blush)
            eye(s, *H(sx * eyes[0], eyes[1]), R * eyes[2], p.asleep)
        if nose:
            w, h = nose
            s.paint(ring(H, ((0.0, nose_y - h), (w * 0.7, nose_y - h * 0.8), (w, nose_y - h * 0.1), (w * 0.55, nose_y + h * 0.75), (0.0, nose_y + h))), nose_colour, 80, dark=darker(nose_colour, 0.5), light=mix(nose_colour, (255, 255, 255), 0.5), bulge=20, stroke=(20, 4), line=5, relief=1.4)
            y = nose_y + h
            s.trace([H(0, y), H(0, y + 0.08)], 5, INK)
            if big_smile and not p.asleep:
                grin(s, frame(*H(0, y + 0.1), R), 0.2, 0.2)
            else:
                smile(s, *H(0, y + 0.08), R * mouth)
    return draw


def quokka(stage, asleep):
    nut, deep = (206, 144, 86), (116, 66, 40)

    def tail(p, cover):
        k = 0.6 + 0.4 * p.g
        cover(loop(p.T, (0.4, 1.4), (0.9, 1.5), (0.9 + 0.5 * k, 1.36), (0.9 + 0.78 * k, 1.02), (0.96 + 0.8 * k, 1.1), (0.94 + 0.6 * k, 1.6), (0.8, 1.76), (0.4, 1.7)), nut, lambda x, y: -30, bulge=26, hair=22)

    return critter(stage, asleep, 401, nut, deep, belly=(252, 236, 202), feet="long", back=tail,
                   ears=round_ears(0.68, -0.76, 0.27, (176, 108, 64), (240, 176, 158), (186, 104, 92)),
                   face=plain_face((253, 236, 208), nose=(0.13, 0.085), nose_y=0.14, big_smile=True))


def wombala(stage, asleep):
    def ears(p, cover):
        round_ears(0.84, -0.6, 0.38 + 0.06 * p.g, (236, 232, 228), (250, 232, 212), (206, 176, 160))(p, cover)

    def fluff(p, cover):
        """Cloud Wombala wears a bit of cloud; it grows into a collar"""
        q = p.g
        if not p.asleep and q:
            cloud(p.s, [(*p.T(x, 0.2 + 0.18 * (1 - (x / 0.6) ** 2)), p.B * (0.11 + 0.07 * q)) for x in np.linspace(-0.55, 0.55, 7)])

    def star(p, cover):
        sparkle(p.s, *p.H(0, -1.16), p.R * (0.13 + 0.07 * p.g))
        if p.g == 1 and not p.asleep:
            sparkle(p.s, *p.T(1.16, 0.62), p.B * 0.15)

    return critter(stage, asleep, 411, (186, 176, 168), (98, 88, 92), head=(216, 210, 204), belly=(240, 234, 226), top=0.5, ears=ears, chest=fluff, crown=star,
                   face=plain_face((250, 246, 240), nose=(0.17, 0.125), nose_colour=(120, 110, 108)))


def cloud_koala(stage, asleep):
    white, deep, blue = (222, 230, 242), (120, 136, 168), (120, 200, 244)

    def back(p, cover):
        for A in (p.T, p.Tl):
            feather_wing(p.s, lambda x, y, A=A: A(0.5 + x, 0.42 + y), blue, (44, 112, 170), 0.4 + 0.5 * p.g)

    def bank(p, cover):
        r = 0.13 + 0.05 * p.g
        cloud(p.s, [(*p.T(x, 1.72 + dy), p.B * (r + e)) for x, dy, e in ((-0.72, 0.02, 0), (-0.42, -0.02, 0.05), (-0.08, 0.02, 0.03), (0.28, -0.01, 0.05), (0.62, 0.03, 0))])

    p = critter(stage, asleep, 421, white, deep, head=(234, 240, 248), belly=(252, 252, 250), top=0.42, back=back, fold=lambda p: feather_wing(p.s, lambda x, y: p.T(-0.12 + x * 0.9, -0.02 + y * 0.62), blue, (44, 112, 170), 0.52 + 0.4 * p.g),
                ears=round_ears(0.94, -0.56, 0.46, (246, 248, 252), (214, 230, 250), (150, 172, 212)),
                crown=lambda p, c: sparkle(p.s, *p.H(0, -1.12), p.R * (0.12 + 0.07 * p.g)),
                face=plain_face((253, 253, 252), nose=(0.15, 0.2), nose_y=0.16, nose_colour=(136, 150, 176)))
    if not asleep:
        bank(p, None)
    return p


def pointed_ears(colour, inner, tall=0.5, x=0.44):
    def draw(p, cover):
        for A in (p.H, p.Hl):
            k = tall * (0.62 + 0.38 * p.g)
            for q, c, d in ((1, colour, None), (0.56, inner, darker(inner, 0.62))):
                pts = loop(A, (x - 0.2 * q, -0.66), (x - 0.12 * q, -0.76 - k * q * 0.7), (x + 0.12, -0.8 - k * q), (x + 0.24 * q, -0.76 - k * q * 0.55), (x + 0.22 * q, -0.56))
                cover(pts, c, lambda x, y: -90, bulge=26, hair=26, **({"dark": d} if d else {}), edge=1 if q == 1 else 0.6)
    return draw


def hop_tail(colour):
    def draw(p, cover):
        k = 0.6 + 0.4 * p.g
        cover(loop(p.T, (0.3, 1.3), (0.8, 1.4), (0.8 + 0.6 * k, 1.42), (0.8 + 0.96 * k, 1.2), (0.86 + 0.98 * k, 1.34), (0.8 + 0.66 * k, 1.72), (0.7, 1.82), (0.3, 1.7)), colour, lambda x, y: -14, bulge=34, hair=22)
    return draw


def skyhopper(stage, asleep):
    amber, deep, cream = (240, 172, 74), (150, 84, 36), (253, 230, 160)

    def back(p, cover):
        hop_tail((224, 146, 62))(p, cover)
        for A in (p.T, p.Tl):
            feather_wing(p.s, lambda x, y, A=A: A(0.44 + x, 0.4 + y), cream, (190, 134, 56), 0.38 + 0.6 * p.g)

    return critter(stage, asleep, 431, (226, 150, 66), deep, head=amber, belly=(254, 236, 188), feet="long", top=0.55, back=back,
                   fold=lambda p: feather_wing(p.s, lambda x, y: p.T(-0.12 + x * 0.9, -0.02 + y * 0.62), cream, (190, 134, 56), 0.52 + 0.4 * p.g),
                   ears=pointed_ears((176, 104, 56), (246, 190, 150), 0.56), crown=lambda p, c: sparkle(p.s, *p.H(0, -1.08), p.R * (0.11 + 0.07 * p.g)),
                   face=plain_face((254, 238, 198), nose=(0.11, 0.075), nose_y=0.16, mouth=0.2))


def starhop(stage, asleep):
    amber, deep = (244, 176, 80), (150, 84, 36)

    def crown(p, cover):
        x, y = p.H(0, -0.62)
        p.s.paint(dense(star(x, y, p.R * (0.27 + 0.11 * p.g), -90, 0.5), 8), (253, 220, 92), 50, dark=(214, 146, 48), bulge=28, stroke=(26, 4), line=6, relief=1.2)

    def pocket(p, cover):
        """A pocket full of stars, as its story says"""
        if p.g:
            for x, y, r in ((-0.16, 0.92, 0.14), (0.16, 0.88, 0.17))[: 2 if p.g == 1 else 1]:
                p.s.paint(dense(star(*p.T(x, y), p.B * r, -80, 0.5), 8), (253, 220, 92), 50, dark=(214, 146, 48), bulge=12, stroke=(16, 3), line=4)
            cover(loop(p.T, (-0.38, 0.98), (0, 1.06), (0.38, 0.98), (0.34, 1.36), (0, 1.48), (-0.34, 1.36)), (248, 214, 150), lambda x, y: 90, dark=(190, 124, 70), bulge=36, edge=0.7)

    return critter(stage, asleep, 441, (226, 150, 66), deep, head=amber, belly=(254, 236, 188), feet="long", top=0.12, back=hop_tail((226, 150, 66)), chest=pocket,
                   ears=round_ears(0.74, -0.7, 0.32, (182, 104, 56), (244, 184, 150), (182, 104, 84)), crown=crown,
                   face=plain_face((254, 238, 198), nose=(0.11, 0.075), nose_y=0.16, big_smile=True))


def paddle(colour=(128, 104, 88)):
    """Flat platypus tail with its criss-cross pattern"""
    def draw(p, cover, at=None):
        k = 0.7 + 0.3 * p.g
        A = at or (lambda x, y: p.T(0.62 + x * k, 1.36 + y * k))
        p.s.paint(loop(A, (0, 0.2), (0.3, -0.14), (0.74, -0.24), (0.98, -0.02), (0.86, 0.28), (0.44, 0.42), (0.08, 0.4)), colour, -20, bulge=34, stroke=(28, 4), line=6)
        for i in range(5):
            u = 0.2 + i * 0.15
            p.s.trace([A(u, -0.04 - u * 0.12), A(u + 0.16, 0.32 - i * 0.02)], 3, darker(colour, 0.55), press=150)
            p.s.trace([A(u + 0.12, -0.1 - u * 0.1), A(u - 0.04, 0.34)], 3, darker(colour, 0.55), press=150)
    return draw


def bill(s, H, colour, dark, asleep, k=1.0, y=0.26):
    A = lambda u, v: H(u * k, y + v * k)
    s.paint(ring(A, ((0.0, -0.16), (0.2, -0.17), (0.36, -0.06), (0.52, 0.08), (0.5, 0.24), (0.26, 0.31), (0.0, 0.32))), colour, 8, dark=dark, bulge=40, stroke=(28, 4), line=6)
    for sx in (-1, 1):
        s.paint(blob(*A(sx * 0.11, 0.0), 8, 11, wob=0), INK, 80, bulge=4, stroke=(8, 3), line=0)
    s.trace(curve([A(-0.42, 0.04), A(-0.24, 0.19), A(0, 0.23), A(0.24, 0.19), A(0.42, 0.04)], False), 4, dark, press=200)


def pebbleguard(stage, asleep):
    gold, deep = (214, 164, 72), (120, 78, 36)

    def armour(p, cover):
        """Baby carries one round stone; the breastplate comes with age"""
        s, T, g = p.s, p.T, p.g
        k = 0.62 + 0.38 * g
        A = lambda x, y: T(x * k, 0.78 + (y - 0.78) * k)
        s.paint(dense([A(-0.56, 0.36), A(0, 0.2), A(0.56, 0.36), A(0.48, 1.1), A(0, 1.34), A(-0.48, 1.1)], 20), (170, 184, 200), 66, dark=(84, 98, 122), bulge=50, stroke=(36, 4), line=7)
        for a, b in (((-0.56, 0.36), (-0.2, 0.62)), ((0.56, 0.36), (0.2, 0.62)), ((-0.48, 1.1), (-0.2, 0.92)), ((0.48, 1.1), (0.2, 0.92))):
            s.trace([A(*a), A(*b)], 4, (96, 110, 134), press=170)
        s.paint(blob(*A(0, 0.77), p.B * 0.19 * k, wob=0.01), (253, 218, 92), 50, dark=(206, 136, 44), bulge=20, stroke=(20, 4), line=6, relief=1.3)

    def ears(p, cover):
        round_ears(0.72, -0.68, 0.2, (190, 140, 62), (244, 212, 160), (180, 128, 70))(p, cover)

    def face(p, cover):
        plain_face(None, nose=None, eyes=(0.4, -0.14, 0.13))(p, cover)
        bill(p.s, p.H, (253, 230, 164), (184, 128, 62), p.asleep, 0.82, 0.24)

    def back(p, cover):
        paddle()(p, cover)
        if p.g == 1:
            for A in (p.T, p.Tl):
                p.s.paint(loop(A, (0.36, 0.16), (0.62, -0.02), (0.92, 0.16), (0.9, 0.42), (0.6, 0.44)), (170, 184, 200), 40, dark=(84, 98, 122), bulge=30, stroke=(28, 4), line=6)

    return critter(stage, asleep, 451, (184, 130, 58), deep, head=gold, belly=None, feet="long", back=back, ears=ears, chest=armour, face=face,
                   lie=lambda p, c: paddle()(p, c, lambda x, y: p.T(0.84 + x * 0.6, 0.4 + y * 0.8)),
                   crown=lambda p, c: sparkle(p.s, *p.H(0.98, -0.62), p.R * (0.12 + 0.06 * p.g)))


def sunbird(stage, asleep):
    sun, deep, blue = (252, 204, 78), (186, 116, 36), (112, 194, 240)

    def back(p, cover):
        for A in (p.T, p.Tl):
            feather_wing(p.s, lambda x, y, A=A: A(0.44 + x, 0.42 + y), blue, (40, 108, 168), 0.38 + 0.6 * p.g)

    def face(p, cover):
        plain_face((255, 240, 190), nose=None, eyes=(0.4, -0.04, 0.135))(p, cover)
        s, H = p.s, p.H
        s.paint(ring(H, ((0.0, 0.1), (0.16, 0.18), (0.24, 0.3), (0.1, 0.4), (0.0, 0.46))), (250, 160, 78), 80, dark=(186, 90, 36), bulge=24, stroke=(22, 4), line=6)
        s.trace(curve([H(-0.22, 0.29), H(-0.08, 0.32), H(0, 0.36), H(0.08, 0.32), H(0.22, 0.29)], False), 4, (150, 70, 34))

    def crest(p, cover):
        sparkle(p.s, *p.H(0, -1.12 - 0.12 * p.g), p.R * (0.12 + 0.07 * p.g))
        for a in ((-16, 0, 16), (-24, -8, 8, 24), (-34, -17, 0, 17, 34))[int(p.g * 2)]:
            t, k = math.radians(a - 90), 0.16 + 0.12 * p.g
            x, y = p.H(a / 130, -0.8)
            u = lambda q, v: (x + p.R * (math.cos(t) * q * k - math.sin(t) * v), y + p.R * (math.sin(t) * q * k + math.cos(t) * v))
            p.s.paint(curve([u(-0.3, -0.05), u(0.6, -0.07), u(1, 0), u(0.6, 0.07), u(-0.3, 0.05)]), (253, 226, 130), a - 90, dark=deep, bulge=12, stroke=(18, 4), line=4)

    return critter(stage, asleep, 461, (246, 180, 62), deep, head=sun, belly=(255, 242, 190), top=0.5, back=back, face=face, crown=crest,
                   fold=lambda p: feather_wing(p.s, lambda x, y: p.T(-0.12 + x * 0.9, -0.02 + y * 0.62), blue, (40, 108, 168), 0.52 + 0.4 * p.g),
                   ears=round_ears(0.76, -0.68, 0.34, (254, 226, 140), (255, 240, 200), (216, 164, 92)))


def horns(colour, dark, tall, x=0.5, lean=0.2):
    def draw(p, cover):
        k = tall * (0.34 + 0.66 * p.g)
        for A in (p.H, p.Hl):
            p.s.paint(loop(A, (x - 0.17, -0.64), (x - 0.08, -0.72 - k * 0.6), (x + lean * k * 1.6, -0.74 - k), (x + 0.14 + lean * k, -0.7 - k * 0.42), (x + 0.2, -0.54)), colour, 76, dark=dark, bulge=22, stroke=(24, 4), line=6, relief=1.3)
            for q in (0.22, 0.46)[: 1 if p.g == 0 else 2]:
                p.s.trace(curve([A(x - 0.11 + q * 0.1, -0.7 - k * q), A(x + 0.05 + q * 0.1, -0.66 - k * q), A(x + 0.17 + q * 0.1, -0.7 - k * q)], False), 4, dark, press=170)
    return draw


def bolt(s, at, colour=(253, 220, 86), dark=(206, 136, 40)):
    s.paint(dense([at(0.16, -1), at(-0.5, 0.12), at(-0.06, 0.12), at(-0.24, 1), at(0.5, -0.22), at(0.08, -0.22), at(0.42, -1)], 10), colour, 60, dark=dark, bulge=16, stroke=(22, 4), line=6)


def sky_emperor(stage, asleep):
    indigo, deep, peri = (124, 126, 232), (52, 46, 140), (166, 178, 250)

    def back(p, cover):
        s, T, g = p.s, p.T, p.g
        k = 0.5 + 0.5 * g
        cover(loop(T, (0.3, 1.3), (0.84, 1.4), (0.86 + 0.5 * k, 1.24), (0.9 + 0.62 * k, 0.86), (0.96 + 0.8 * k, 1.1), (0.92 + 0.56 * k, 1.62), (0.7, 1.8), (0.3, 1.74)), (108, 108, 220), lambda x, y: -40, bulge=40)
        bolt(s, lambda x, y: (T(0.93 + 0.7 * k, 0.86)[0] + x * p.B * 0.2 * k, T(0, 0.8)[1] + y * p.B * 0.24 * k))
        for A in (p.T, p.Tl):
            bat_wing(s, lambda x, y, A=A: A(0.42 + x, 0.42 + y), peri, (70, 70, 170), 0.5 + 0.78 * g)

    def face(p, cover):
        plain_face(None, nose=None, blush=0.7)(p, cover)
        s, H = p.s, p.H
        for x in (-0.07, 0.07):
            s.paint(blob(*H(x, 0.2), 8, 7, wob=0), deep, 60, bulge=4, stroke=(8, 3), line=0)
        if p.asleep:
            beam(s, *H(0, 0.34), p.R * 0.17)
        else:
            grin(s, frame(*H(0, 0.34), p.R), 0.2, 0.2, ((-0.1, 1), (0.1, 1)))
        bolt(s, frame(*H(0, -0.48), p.R * (0.2 + 0.1 * p.g)))

    return critter(stage, asleep, 471, (108, 108, 220), deep, head=indigo, belly=(208, 214, 254), furry=False, feet="long", top=0.62, back=back, face=face,
                   ears=horns((253, 220, 98), (200, 130, 40), 0.62), crown=(lambda p, c: sparkle(p.s, *p.H(0, -1.2), p.R * 0.17) if p.g == 1 else None),
                   fold=lambda p: bat_wing(p.s, lambda x, y: p.T(-0.12 + x * 0.9, -0.02 + y * 0.62), peri, (70, 70, 170), 0.52 + 0.4 * p.g))


def flame(s, x, y, w, h):
    for k, c, d in ((1, (250, 150, 60), (206, 74, 36)), (0.62, (254, 214, 88), (240, 150, 50))):
        A = lambda u, v: (x + u * w * k, y - v * h * k)
        s.paint(loop(A, (0, 0), (-0.46, 0.16), (-0.5, 0.42), (-0.2, 0.68), (-0.06, 1.0), (0.2, 0.72), (0.26, 0.56), (0.46, 0.5), (0.46, 0.18)), c, 90, dark=d, bulge=20, stroke=(24, 4), line=5 if k == 1 else 0)


def ember(stage, asleep):
    fire, deep = (250, 140, 62), (168, 62, 34)

    def ears(p, cover):
        flame(p.s, *p.H(0, -0.74), p.R * (0.34 + 0.2 * p.g), p.R * (0.42 + 0.44 * p.g))
        horns((254, 220, 98), (204, 132, 40), 0.56, 0.52, 0.16)(p, cover)

    def back(p, cover):
        k = 0.55 + 0.45 * p.g
        cover(loop(p.T, (0.3, 1.36), (0.8, 1.46), (0.84 + 0.44 * k, 1.3), (0.88 + 0.56 * k, 0.98), (0.98 + 0.62 * k, 1.1), (0.9 + 0.5 * k, 1.6), (0.7, 1.76), (0.3, 1.72)), fire, lambda x, y: -40, bulge=30)
        flame(p.s, *p.T(0.94 + 0.59 * k, 1.08), p.B * 0.36 * k, p.B * 0.5 * k)

    return critter(stage, asleep, 481, (252, 164, 84), deep, head=fire, belly=(255, 216, 146), furry=False, top=0.6 if stage != "baby" else 0.4, back=back, ears=ears, toes=(255, 214, 140),
                   face=plain_face((255, 206, 140), nose=(0.06, 0.04), nose_y=0.2, nose_colour=(150, 62, 44), big_smile=True),
                   crown=lambda p, c: sparkle(p.s, *p.H(1.0, -0.56), p.R * (0.12 + 0.05 * p.g)))


# ---- the first five keep their own pictures; only their sleep is drawn. Colours come from those pictures. ----

GROWN = dict(R=(262, 262, 262), B=(320, 320, 320))


def koala(stage, asleep):
    def ears(p, cover):
        round_ears(0.98, -0.55, 0.5, (208, 213, 222), (252, 238, 204), (214, 178, 132))(p, cover)
    return critter(stage, asleep, 201, (194, 200, 212), (100, 106, 124), head=(198, 204, 215), ears=ears, **GROWN,
                   face=plain_face((250, 250, 248), nose=(0.17, 0.25), nose_y=0.17, nose_colour=(78, 78, 84), cheeks=(246, 168, 172), blush=0.45, eyes=(0.44, 0.06, 0.13)))


def wombat(stage, asleep):
    return critter(stage, asleep, 206, (142, 106, 78), (66, 46, 34), **GROWN, ears=round_ears(0.66, -0.74, 0.24, (124, 92, 68), (150, 118, 94), (84, 60, 48)),
                   shape=((0.0, -0.8), (0.5, -0.78), (0.9, -0.44), (1.04, 0.1), (0.9, 0.56), (0.46, 0.8), (0.0, 0.84)),
                   face=plain_face((172, 138, 108), nose=(0.22, 0.15), nose_y=0.2, nose_colour=(66, 62, 62), cheeks=None, eyes=(0.48, -0.02, 0.12)))


def joey(stage, asleep):
    def ears(p, cover):
        for A, lean in ((p.H, 1), (p.Hl, 1)):
            for q, c, d in ((1, (174, 122, 78), None), (0.62, (246, 192, 168), (196, 124, 100))):
                cover(loop(A, (0.42 - 0.18 * q, -0.6), (0.44 - 0.16 * q, -1.05 * (0.4 + 0.6 * q)), (0.72, -0.72 - 0.72 * q), (0.74 + 0.2 * q, -0.76 - 0.36 * q), (0.7 + 0.1 * q, -0.5)), c, lambda x, y: -80, bulge=30, edge=1 if q == 1 else 0.6, **({"dark": d} if d else {}))

    def tail(p, cover):
        cover(loop(p.T, (0.7, 0.5), (1.1, 0.5), (1.16, 0.86), (0.7, 1.0), (0.05, 0.98), (-0.24, 0.92), (0.1, 0.84), (0.66, 0.8)), (170, 118, 74), lambda x, y: 180, bulge=26, hair=22)
    p = critter(stage, asleep, 208, (174, 122, 76), (102, 64, 40), ears=ears, R=(236, 236, 236), B=(320, 320, 320),
                shape=((0.0, -0.84), (0.46, -0.78), (0.8, -0.42), (0.84, 0.06), (0.6, 0.48), (0.36, 0.78), (0.0, 0.86)),
                face=plain_face((226, 184, 142), nose=(0.13, 0.09), nose_y=0.32, nose_colour=(88, 62, 54), cheeks=(240, 158, 140), blush=0.35, eyes=(0.42, 0.0, 0.13), mouth=0.15))
    return p


def platypus(stage, asleep):
    def face(p, cover):
        plain_face(None, nose=None, cheeks=None, eyes=(0.42, -0.16, 0.13))(p, cover)
        bill(p.s, p.H, (242, 208, 178), (176, 122, 92), True, 1.05, 0.2)
    p = critter(stage, asleep, 210, (136, 94, 66), (64, 40, 28), **GROWN, face=face, lie=lambda p, c: paddle((126, 110, 98))(p, c, lambda x, y: p.T(0.84 + x * 0.6, 0.42 + y * 0.8)))
    s = p.s
    for x in (-0.6, 0.3):  # webbed feet
        cx, cy = p.H(x, 0.86)
        s.paint(curve([(cx - 74, cy + 8), (cx - 50, cy - 30), (cx + 40, cy - 34), (cx + 72, cy + 4), (cx + 44, cy + 34), (cx + 22, cy + 20), (cx, cy + 38), (cx - 22, cy + 20), (cx - 46, cy + 34)]), (90, 70, 58), 90, bulge=20, stroke=(22, 4), line=5)
    return p


def kookaburra(stage, asleep):
    """A bird sleeps sitting: fluffed up into a ball, eyes shut"""
    p = Pet(stage, True, 212, R=(300, 300, 300), B=(300, 300, 300))
    s, R = p.s, 300
    A, Al = frame(750, 760, R), frame(750, 760, R, -1)
    cream, brown, blue = (250, 242, 224), (188, 142, 106), (82, 158, 208)
    for M in (A, Al):
        s.paint(loop(M, (0.1, 1.02), (0.24, 0.9), (0.5, 0.96), (0.62, 1.1), (0.36, 1.14)), (170, 112, 80), 10, bulge=16, stroke=(18, 4), line=5)
    fur(s, ring(A, ((0, -0.4), (0.7, -0.2), (1.04, 0.3), (0.94, 0.8), (0.5, 1.04), (0, 1.08))), cream, lambda x, y: 90, dark=(198, 170, 134), bulge=110)
    for M in (A, Al):
        fur(s, loop(M, (0.74, -0.06), (1.06, 0.2), (1.18, 0.62), (0.98, 0.98), (0.78, 0.76), (0.72, 0.36)), brown, lambda x, y: 88, dark=(110, 74, 54), bulge=46)
        for x, y in ((0.86, 0.62), (0.98, 0.56), (1.1, 0.5)):
            s.paint(loop(lambda u, v: M(x + u - v * 0.1, y + v), (-0.07, -0.1), (0.05, -0.12), (0.08, 0.14), (0.02, 0.36), (-0.06, 0.16)), blue, 88, dark=(36, 92, 150), bulge=14, stroke=(22, 4), line=4)
    H, Hl = frame(750, 560, R), frame(750, 560, R, -1)
    for a in (-30, -10, 10, 30):
        q = math.radians(a - 90)
        x, y = H(a / 130, -0.66)
        fur(s, curve([(x - 26, y), (x + math.cos(q) * 78, y + math.sin(q) * 78), (x + 26, y)], steps=8), cream, lambda x, y, a=a: a - 90, dark=(176, 140, 104), bulge=16, hair=26)
    fur(s, ring(H, ((0, -0.76), (0.5, -0.68), (0.84, -0.3), (0.88, 0.14), (0.66, 0.5), (0, 0.66))), cream, lambda x, y: math.degrees(math.atan2(y - 580, x - 750)), dark=(198, 170, 134), bulge=100)
    for M, sx in ((H, 1), (Hl, -1)):
        fur(s, loop(M, (0.34, 0.12), (0.6, 0.02), (0.88, 0.06), (0.84, 0.28), (0.56, 0.28)), (184, 138, 102), lambda x, y, sx=sx: 90 - sx * 80, dark=(120, 80, 58), bulge=24, edge=0.7, hair=24)
        eye(s, *M(0.42, -0.16), R * 0.135, True)
    s.paint(ring(H, ((0, -0.04), (0.2, 0.06), (0.3, 0.2), (0.14, 0.36), (0, 0.46))), (150, 160, 174), 84, dark=(76, 84, 104), light=(206, 212, 222), bulge=30, stroke=(26, 4), line=6, relief=1.3)
    s.trace(curve([H(-0.28, 0.19), H(-0.1, 0.22), H(0, 0.26), H(0.1, 0.22), H(0.28, 0.19)], False), 4, (62, 66, 82))
    return p


# ---- owls ----

def owl(stage, asleep, seed, coat, deep, tuft, belly, belly_dark, extra=None, wood=False):
    p = Pet(stage, True, seed)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (250, 290, 330)[STAGES.index(stage)]
    tall = (0.86, 1.12, 1.42)[STAGES.index(stage)]
    A, Al = frame(750, 760, k), frame(750, 760, k, -1)

    def cover(pts, c, way, dark=deep, **kw):
        if wood:
            s.paint(pts, c, way, dark=dark, **{"bulge": 70, "stroke": (60, 4), "line": 7, **kw})
        else:
            fur(s, pts, c, way, dark=dark, **{"bulge": 70, **kw})
    if extra:
        extra(p, A, k, tall, "back")
    ear = 0.02 + 0.54 * g
    for M in (A, Al):  # feet, wings, ear tufts
        s.paint(loop(M, (0.12, tall), (0.24, tall - 0.1), (0.5, tall - 0.06), (0.6, tall + 0.08), (0.34, tall + 0.12)), (244, 172, 78), 10, dark=(176, 100, 40), bulge=16, stroke=(18, 4), line=5)
        cover(loop(M, (0.36, -0.74), (0.6, -0.86 - ear * 0.7), (0.78, -0.96 - ear), (0.86, -0.6 - ear * 0.4), (0.82, -0.42)), tuft, lambda x, y: -80, bulge=30)
    cover(ring(A, ((0, -0.94), (0.5, -0.88), (0.88, -0.54), (0.98, 0.0), (0.96, tall * 0.5), (0.72, tall * 0.88), (0, tall))), coat, lambda x, y: 90 - (x - 750) / k * 20, bulge=110)
    cover(ring(A, ((0, -0.06), (0.44, 0.06), (0.62, tall * 0.45), (0.46, tall * 0.84), (0, tall * 0.92))), belly, lambda x, y: 90, dark=belly_dark, bulge=60, **({"line": 5} if wood else {"edge": 0.7}))
    rows = (1, 2, 3)[STAGES.index(stage)]
    for r in range(rows):
        y = 0.3 + r * 0.24
        for x in ((-0.2, 0.2) if r % 2 else (-0.34, 0, 0.34)):
            s.trace(curve([A(x - 0.12, y), A(x, y + 0.1), A(x + 0.12, y)], False), 6, mix(belly_dark, deep, 0.4), press=190)
    for M, sx in ((A, 1), (Al, -1)):
        w = 0.7 + 0.3 * g
        cover(loop(M, (0.74, -0.06), (1.0, 0.04), (0.98 + 0.12 * w, tall * 0.44), (0.88, tall * 0.44 + 0.42 * w), (0.7, tall * 0.36)), tuft, lambda x, y, sx=sx: 90 + sx * 8, bulge=40)
        for q in (0.3, 0.55):
            s.trace(curve([M(0.78, tall * q), M(0.9, tall * q + 0.08), M(1.0, tall * q)], False), 4, deep, press=170)
        x, y = M(0.38, -0.36)
        s.paint(blob(x, y, k * (0.39 - 0.07 * g), n=24, wob=0.008), (253, 250, 238), away_from(x, y), dark=(206, 196, 180), bulge=30, stroke=(28, 4), line=6)
        eye(s, x - sx * k * 0.03, y, k * (0.21 - 0.05 * g), asleep)
        tint(s, *M(0.64, -0.02), k * 0.13, k * 0.09, (244, 140, 144), 0.55)
    s.paint(ring(A, ((0, -0.3), (0.12, -0.2), (0.1, -0.06), (0, 0.08))), (250, 170, 70), 84, dark=(190, 104, 36), bulge=18, stroke=(20, 4), line=6)
    if extra:
        extra(p, A, k, tall, "front")
    p.neck = (*A(0, 0.08), k * 1.5)
    return p


def wood_owl(stage, asleep):
    def grain(p, A, k, tall, where):
        """Carved wood: rings on the forehead and long grain down the sides"""
        if where == "front":
            for sx in (-1, 1):
                for i in range(3):
                    p.s.trace(curve([A(sx * (0.7 + i * 0.07), -0.5 + i * 0.12), A(sx * (0.66 + i * 0.07), 0.0), A(sx * (0.6 + i * 0.05), tall * 0.9 - i * 0.14)], False), 3, (100, 58, 34), press=130)
            for r in (0.05, 0.1, 0.15):
                p.s.trace(blob(*A(0, -0.72), k * r * 1.3, k * r * 0.8, wob=0.03), 4, (112, 66, 38), closed=True, press=160)
    return owl(stage, asleep, 501, (196, 128, 72), (104, 58, 34), (164, 100, 58), (252, 224, 158), (196, 140, 78), grain, wood=True)


def river_owl(stage, asleep):
    def water(p, A, k, tall, where):
        if where == "back":
            sparkle(p.s, *A(0, -1.2), k * (0.13 + 0.07 * p.g))
            return
        for i in range((1, 2, 3)[int(p.g * 2)]):
            y = tall + 0.02 + i * 0.09
            w = 0.62 + 0.14 * i
            top = curve([A(-w, y - 0.1), A(-w * 0.6, y + 0.03), A(-w * 0.2, y - 0.05), A(w * 0.2, y + 0.03), A(w * 0.6, y - 0.05), A(w, y - 0.1)], False)
            p.s.paint(top + [(x, v + k * 0.08) for x, v in top[::-1]], (132, 208, 246), 4, dark=(46, 124, 190), bulge=12, stroke=(28, 4), line=5)
    return owl(stage, asleep, 511, (50, 146, 138), (14, 74, 82), (32, 110, 112), (176, 242, 228), (84, 178, 172), water)


# ---- friends from the road: the same creature she met there ----

def puff(stage, asleep):
    p = Pet(stage, True, 521)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (230, 262, 290)[STAGES.index(stage)]
    A, Al = frame(750, 720, k), frame(750, 720, k, -1)
    orange, deep, red = (250, 154, 66), (196, 84, 34), (244, 116, 66)
    limb = dict(dark=(170, 62, 36), bulge=18, stroke=(22, 4), line=6)
    big = 0.52 + 0.48 * g
    for M, sx in ((A, 1), (Al, -1)):
        if asleep:
            s.paint(loop(M, (0.5, 0.8), (0.8, 0.84), (0.86, 0.98), (0.6, 1.02), (0.42, 0.96)), red, 10, **limb)
            hand, turn = M(0.98, 0.74), -20
        else:
            s.paint(loop(M, (0.24, 0.8), (0.4, 0.8), (0.4, 1.14), (0.64, 1.16), (0.68, 1.28), (0.28, 1.3)), red, 80, **limb)
            s.trace([M(0.25, 1.02), M(0.4, 1.02)], 4, (170, 62, 36))
            e, w = (1.0 + 0.2 * big, 0.06 - 0.02 * g), (0.98 + 0.36 * big, -0.5 * big)
            s.paint(loop(M, (0.8, -0.02), (e[0] - 0.02, e[1] - 0.08), (w[0] - 0.07, w[1]), (w[0] + 0.08, w[1]), (e[0] + 0.1, e[1] + 0.06), (0.84, 0.16)), red, 60, **limb)
            s.trace([M(e[0] - 0.06, e[1] - 0.1), M(e[0] + 0.12, e[1] + 0.02)], 4, (170, 62, 36))
            hand, turn = M(*w), 0
        # Claw: two halves that open upwards
        q, t = k * (0.24 + 0.24 * g), math.radians(turn)
        C = lambda u, v: (hand[0] + sx * q * (u * math.cos(t) - v * math.sin(t)), hand[1] + q * (u * math.sin(t) + v * math.cos(t)))
        s.paint(loop(C, (-0.28, 0.1), (-0.72, -0.4), (-0.62, -1.1), (-0.26, -1.5), (-0.3, -1.0), (-0.06, -0.74), (0.12, -1.0), (0.3, -1.6), (0.68, -1.1), (0.66, -0.4), (0.26, 0.12)), red, 80, **limb)
        s.trace(curve([C(-0.06, -0.72), C(-0.14, -0.5), C(-0.04, -0.34)], False), 4, (170, 62, 36))
        h = 0.26 + 0.34 * g
        M = frame(750, 720 + (k * 0.2 if asleep else 0), k, sx)
        s.paint(loop(M, (0.24, -0.8), (0.28, -0.88 - h * 0.6), (0.4 + 0.08 * g, -0.92 - h), (0.5, -0.86 - h * 0.4), (0.54, -0.7)), (253, 220, 92), 76, dark=(208, 140, 44), bulge=18, stroke=(22, 4), line=6, relief=1.3)
    # Shaggy: tufts all the way round, more of them with age
    n = (22, 26, 30)[STAGES.index(stage)]
    squash = 0.9 if asleep else 1.0
    edge = [A((1.0 if i % 2 else 0.88 - 0.02 * g) * math.cos(a + (0.07 if i % 2 else 0)), squash * (1.0 if i % 2 else 0.88 - 0.02 * g) * math.sin(a + (0.07 if i % 2 else 0)) + (1 - squash)) for i in range(n * 2) for a in (math.pi * i / n,)]
    radial = lambda x, y: math.degrees(math.atan2(y - 720 + k * 0.1, x - 750)) + 6
    fur(s, dense(edge, 10), orange, radial, dark=deep, bulge=90, hair=40, edge=0.8)
    for M, sx in ((A, 1), (Al, -1)):
        wild_eye(s, *M(0.38, -0.2), k * (0.2 - 0.02 * g), asleep, sx, 0.1 * sx)
        tint(s, *M(0.62, 0.14), k * 0.13, k * 0.09, (240, 96, 90), 0.5)
    if asleep:
        beam(s, *A(0, 0.26), k * 0.2)
    else:
        grin(s, frame(*A(0, 0.2), k), 0.36, 0.36, ((-0.17, 1), (0.14, 1), (0.02, 1)))
    p.neck = (*A(0, 0.76), k * 1.4)
    return p


def crystal_leaf(s, x, y, long, turn, c=(108, 196, 184), dark=(28, 104, 112)):
    t = math.radians(turn)
    at = lambda u, v: (x + long * (math.cos(t) * u - math.sin(t) * v), y + long * (math.sin(t) * u + math.cos(t) * v))
    s.paint(dense([at(0, -0.14), at(0.34, -0.3), at(0.46, -0.2), at(0.7, -0.24), at(1, 0), at(0.76, 0.2), at(0.52, 0.18), at(0.36, 0.3), at(0, 0.14)], 10), c, turn + 30, dark=dark, bulge=24, stroke=(28, 4), line=6, relief=1.3)
    s.trace([at(0.02, 0), at(0.92, 0)], 4, dark, press=180)
    for u, v in ((0.38, 0.24), (0.38, -0.24), (0.68, 0.18), (0.68, -0.18)):
        s.trace([at(u - 0.16, 0), at(u, v)], 3, dark, press=140)


def mist_cub(stage, asleep):
    p = Pet(stage, True, 531)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (236, 272, 306)[STAGES.index(stage)]
    A, Al = frame(750, 720, k), frame(750, 720, k, -1)
    plum, deep = (188, 124, 196), (92, 46, 124)
    skin = dict(dark=deep, stroke=(30, 4), line=6)
    leaves = (((0.44, -0.74, 0.4, -72), (0.68, -0.6, 0.34, -34)), ((0.4, -0.76, 0.56, -80), (0.62, -0.66, 0.6, -46), (0.8, -0.44, 0.38, -12)),
              ((0.36, -0.78, 0.66, -84), (0.56, -0.7, 0.8, -56), (0.76, -0.52, 0.62, -26), (0.86, -0.26, 0.42, 0)))[STAGES.index(stage)]
    for M, sx in ((A, 1), (Al, -1)):
        for x, y, long, turn in leaves:
            crystal_leaf(s, *M(x * (0.92 if asleep else 1), y * 0.8 if asleep else y), k * long, turn if sx > 0 else 180 - turn)
        if asleep:
            s.paint(loop(M, (0.3, 0.84), (0.62, 0.78), (0.84, 0.92), (0.7, 1.04), (0.36, 1.04)), plum, 10, bulge=26, **skin)
            continue
        q = 0.7 + 0.3 * g
        s.paint(loop(M, (0.2, 0.8), (0.52, 0.76), (0.54, 1.06), (0.76, 1.16), (0.7, 1.3), (0.26, 1.3), (0.2, 1.1)), plum, 84, bulge=36, **skin)
        s.paint(loop(M, (0.82, -0.02), (0.86 + 0.28 * q, 0.1), (0.86 + 0.5 * q, 0.42), (0.9 + 0.5 * q, 0.62), (0.76 + 0.36 * q, 0.6), (0.84 + 0.12 * q, 0.34), (0.8, 0.28)), plum, 60, bulge=32, **skin)
        for x in (0.44, 0.56):
            s.trace([M(x, 1.28), M(x + 0.01, 1.2)], 4, INK, press=170)
        for x in (0.84, 0.94):
            s.trace([M(x + 0.4 * q, 0.6), M(x + 0.39 * q, 0.5)], 4, INK, press=170)
    # Bumpy like a berry
    squash = 0.92 if asleep else 1.0
    n = 15
    edge = []
    for i in range(n):
        a0 = 2 * math.pi * i / n
        for q in (0.12, 0.5, 0.88):
            a, r = a0 + 2 * math.pi / n * q, (1.0 if q == 0.5 else 0.93)
            edge.append(A(r * math.cos(a), squash * r * math.sin(a) + (1 - squash)))
    s.paint(curve(edge, steps=6), plum, away_from(750, 720, 90), bulge=110, **skin)
    for a, r in [(random.uniform(0, 6.28), random.uniform(0.5, 0.78)) for _ in range(22)]:
        x, y = A(r * math.cos(a), squash * r * math.sin(a))
        q = random.uniform(0.09, 0.15) * k
        s.trace([(x + q * math.cos(a - 1.1 + t), y + q * math.sin(a - 1.1 + t)) for t in np.linspace(0, 2.2, 14)], 4, deep, press=140)
    for M, sx in ((A, 1), (Al, -1)):
        wild_eye(s, *M(0.36, -0.16), k * 0.19, asleep, sx)
        tint(s, *M(0.62, 0.16), k * 0.13, k * 0.09, (246, 120, 160), 0.6)
        if not asleep:  # cheeky, not angry: short brows, only a little slanted
            s.trace(curve([M(0.2, -0.4), M(0.36, -0.47), M(0.54, -0.5)], False), 11, (74, 40, 92))
    if asleep:
        beam(s, *A(0, 0.28), k * 0.2)
    else:
        grin(s, frame(*A(0, 0.24), k), 0.32, 0.36, ((-0.2, 1), (0.2, 1), (-0.13, -1), (0.13, -1)))
    p.neck = (*A(0, 0.8), k * 1.4)
    return p


def dragon_tail(p, cover, skin, spots=True, spike=(252, 220, 112), amber=(206, 138, 48)):
    """Curls out to the right, longer with age"""
    s, T, g = p.s, p.T, p.g
    k = 0.42 + 0.58 * g
    top = [T(0.7, 1.22), T(0.7 + 0.36 * k, 1.28), T(0.7 + 0.74 * k, 1.1), T(0.7 + 0.98 * k, 0.7)]
    line = curve(top, False, 6)
    n = (3, 4, 5)[int(g * 2)]
    for i in range(n):
        (x0, y0), (x1, y1) = line[int(i * (len(line) - 1) / n)], line[int((i + 0.9) * (len(line) - 1) / n)]
        q = math.hypot(x1 - x0, y1 - y0) or 1
        s.paint(curve([(x0, y0 + 8), ((x0 + x1) / 2 + (y1 - y0) / q * p.B * 0.17, (y0 + y1) / 2 - (x1 - x0) / q * p.B * 0.17), (x1, y1 + 8)], steps=6), spike, 60, dark=amber, bulge=14, stroke=(18, 4), line=5)
    s.paint(curve([*top[1:], T(0.74 + 1.06 * k, 0.86), T(0.7 + 0.94 * k, 1.4), T(0.7 + 0.5 * k, 1.72), T(0.5, 1.8), T(0.3, 1.5), top[0]]), skin["c"], lambda x, y: -40, bulge=44, dark=skin["d"], stroke=(34, 4), line=6)
    if spots:
        for x, y, r in ((0.3, 1.52, 0.06), (0.6, 1.4, 0.055), (0.84, 1.14, 0.04)):
            s.paint(blob(*T(0.7 + x * k, y), p.B * r, p.B * r * 0.8, wob=0.04), spike, 50, dark=amber, bulge=8, stroke=(12, 3), line=3)


def antler(p, tall, colour=(252, 224, 120), dark=(206, 138, 48)):
    """The dragon's forked horns; a baby only has two bumps"""
    for A in (p.H, p.Hl):
        k = tall * (0.26 + 0.74 * p.g)
        pts = [(0.34, -0.7), (0.4, -0.74 - k * 0.5), (0.38, -0.78 - k * 0.86), (0.5, -0.76 - k * 0.7), (0.62, -0.8 - k), (0.7, -0.78 - k * 0.8), (0.68, -0.74 - k * 0.4), (0.66, -0.58)] if p.g else [(0.36, -0.7), (0.42, -0.8 - k * 0.5), (0.54, -0.86 - k * 0.5), (0.64, -0.76 - k * 0.3), (0.66, -0.6)]
        p.s.paint(loop(A, *pts, steps=9), colour, 80, dark=dark, bulge=20, stroke=(24, 4), line=6, relief=1.3)
        if p.g:
            for q in (0.2, 0.42):
                p.s.trace(curve([A(0.4, -0.74 - k * q), A(0.53, -0.7 - k * q), A(0.66, -0.74 - k * q)], False), 4, dark, press=170)


def cloud_dragon(stage, asleep):
    teal, deep, gold, amber = (112, 202, 194), (28, 108, 122), (252, 224, 120), (206, 138, 48)
    skin = {"c": teal, "d": deep}

    def back(p, cover):
        dragon_tail(p, cover, skin)
        for A in ((p.T, p.Tl) if p.g == 1 else (p.T, p.Tl)):
            bat_wing(p.s, lambda x, y, A=A: A(0.42 + x, 0.5 + y), gold, amber, 0.62 + 0.62 * p.g)

    def wool(p, under):
        """Thick and round over the cheeks, one bank under the chin"""
        s, R, H = p.s, p.R, p.H
        k = 0.8 + 0.2 * p.g
        if under:
            cloud(s, [(*H(x, 0.72 + 0.1 * math.cos(x * 2)), R * r * k) for x, r in ((-0.62, 0.2), (-0.36, 0.23), (-0.08, 0.21), (0.2, 0.24), (0.46, 0.21), (0.66, 0.18))])
        else:
            cloud(s, [(*H(sx * x, y), R * r * k) for sx in (-1, 1) for x, y, r in ((0.92, -0.08, 0.24), (1.08, 0.16, 0.26), (1.02, 0.44, 0.27), (0.82, 0.64, 0.25))])

    def ears(p, cover):
        s, H = p.s, p.H
        wool(p, False)
        for A in (p.H, p.Hl):
            s.paint(loop(A, (0.78, -0.4), (0.98, -0.62), (1.22, -0.62), (1.16, -0.4), (0.94, -0.2)), teal, 20, dark=deep, bulge=24, stroke=(26, 4), line=6)
            s.paint(loop(A, (0.92, -0.4), (1.02, -0.52), (1.13, -0.54), (1.06, -0.4), (0.98, -0.32)), (250, 204, 178), 20, bulge=12, stroke=(16, 3), line=3)
        antler(p, 0.62)
        for x, r in ((-0.2, 0.1), (0.0, 0.13), (0.2, 0.1)):
            q = r * (0.6 + 0.7 * p.g)
            s.paint(loop(H, (x - 0.1, -0.78), (x, -0.86 - q), (x + 0.1, -0.78), steps=8), gold, 60, dark=amber, bulge=14, stroke=(18, 4), line=5)

    def face(p, cover):
        s, R, H = p.s, p.R, p.H
        for x, y, r in ((-0.14, -0.6, 0.07), (0.04, -0.66, 0.055), (0.0, -0.48, 0.05)):
            s.paint(blob(*H(x, y), R * r * 0.8, R * r, wob=0.04), gold, 50, dark=amber, bulge=10, stroke=(14, 3), line=3)
        for sx in (-1, 1):
            wild_eye(s, *H(sx * 0.4, -0.12), R * (0.2 - 0.02 * p.g), p.asleep, sx)
            tint(s, *H(sx * 0.64, 0.22), R * 0.14, R * 0.1, (244, 140, 146), 0.6)
            s.trace(curve([H(sx * 0.06, 0.16), H(sx * 0.12, 0.11), H(sx * 0.17, 0.15)], False), 6, deep)
        if p.asleep:
            beam(s, *H(0, 0.34), R * 0.2)
        else:
            grin(s, frame(*H(0, 0.32), R), 0.34, 0.3, ((-0.2, 1), (0.2, 1)))
        wool(p, True)

    def chest(p, cover):
        s, T = p.s, p.T
        for y in (0.5, 0.78, 1.06, 1.32):
            w = 0.45 if y < 1.2 else 0.38
            s.trace(curve([T(-w, y - 0.04), T(0, y + 0.05), T(w, y - 0.04)], False), 4, amber, press=170)

    def lie(p, cover):
        s, T = p.s, p.T
        line = curve([T(-0.3, -0.44), T(0.0, -0.54), T(0.35, -0.56), T(0.66, -0.42), T(0.9, -0.16)], False, 5)
        for i in range(5):
            (x0, y0), (x1, y1) = line[i * 4], line[i * 4 + 3]
            q = math.hypot(x1 - x0, y1 - y0)
            s.paint(curve([(x0, y0 + 10), ((x0 + x1) / 2 + (y1 - y0) / q * 50, (y0 + y1) / 2 - (x1 - x0) / q * 50), (x1, y1 + 10)], steps=6), gold, 60, dark=amber, bulge=14, stroke=(18, 4), line=5)

    p = critter(stage, asleep, 541, teal, deep, belly=(253, 236, 166), furry=False, feet="stand", top=0.5, back=back, ears=ears, face=face, chest=chest, lie=lie, fold=lambda p: bat_wing(p.s, lambda x, y: p.T(0.0 + x * 0.9, 0.1 + y * 0.7), gold, amber, 0.46 + 0.42 * p.g), toes=(253, 236, 166),
                R=(330, 292, 276), B=(178, 250, 322))
    if asleep:
        s, T = p.s, p.T
        for x, y, r in ((0.1, -0.26, 0.09), (0.36, -0.1, 0.06), (0.56, -0.26, 0.07)):
            s.paint(blob(*T(x, y), p.B * r, p.B * r * 0.8, wob=0.04), gold, 50, dark=amber, bulge=10, stroke=(14, 3), line=3)
    else:
        p.neck = (*p.H(0, 0.94), p.R * 1.4)
    return p


def storm_king(stage, asleep):
    blue, deep, violet, gold, teal = (150, 190, 228), (72, 72, 158), (140, 118, 214), (253, 224, 104), (96, 196, 202)
    skin = {"c": blue, "d": deep}

    def patches(s, at, spots):
        for x, y, rx, ry, c in spots:
            tint(s, *at(x, y), rx, ry, c, 1.0)

    def back(p, cover):
        dragon_tail(p, cover, skin, spots=False, spike=(150, 220, 214), amber=(48, 128, 144))
        for A in (p.T, p.Tl):
            feather_wing(p.s, lambda x, y, A=A: A(0.4 + x, 0.42 + y), teal, (28, 104, 122), 0.42 + 0.72 * p.g, 1.0)

    def chest(p, cover):
        B = p.B
        patches(p.s, p.T, ((-0.34, 0.5, B * 0.2, B * 0.3, violet), (0.36, 0.8, B * 0.2, B * 0.34, gold), (-0.1, 1.1, B * 0.3, B * 0.2, teal), (0.1, 0.5, B * 0.16, B * 0.2, teal), (-0.44, 1.3, B * 0.18, B * 0.2, violet), (0.4, 1.4, B * 0.18, B * 0.14, violet)))

    def ears(p, cover):
        """The crown sits behind the forehead line; its lightning grows"""
        s, H, g = p.s, p.H, p.g
        w, h = 0.3 + 0.16 * g, 0.2 + 0.2 * g
        if g:
            bolt(s, lambda x, y: H(0.06 + x * 0.24 * g, -0.86 - h - 0.2 * g + y * 0.3 * g))
        s.paint(dense([H(-w, -0.66), H(-w * 1.14, -0.8 - h), H(-w * 0.62, -0.84 - h * 0.4), H(-w * 0.3, -0.82 - h * 1.1), H(0, -0.84 - h * 0.45), H(w * 0.3, -0.82 - h * 1.1), H(w * 0.62, -0.84 - h * 0.4), H(w * 1.14, -0.8 - h), H(w, -0.66)], 10), gold, 80, dark=(206, 138, 40), bulge=22, stroke=(24, 4), line=6, relief=1.2)

    def collar(p):
        s, H, R = p.s, p.H, p.R
        cloud(s, [(*H(x, 0.84 - 0.16 * (x / 0.8) ** 2 + 0.03 * (i % 2)), R * (0.17 + 0.04 * p.g + 0.03 * (i % 2))) for i, x in enumerate(np.linspace(-0.82, 0.82, 8))])

    def face(p, cover):
        s, R, H = p.s, p.R, p.H
        patches(s, H, ((-0.5, -0.4, R * 0.24, R * 0.2, violet), (0.6, -0.1, R * 0.16, R * 0.3, gold), (0.1, 0.6, R * 0.3, R * 0.12, violet), (0.1, -0.5, R * 0.24, R * 0.14, teal)))
        for sx in (-1, 1):
            wild_eye(s, *H(sx * 0.44, -0.1), R * 0.18, p.asleep, sx)
            tint(s, *H(sx * 0.66, 0.24), R * 0.13, R * 0.09, (244, 140, 170), 0.6)
        if p.asleep:
            beam(s, *H(0, 0.34), R * 0.2)
        else:
            grin(s, frame(*H(0, 0.28), R), 0.4, 0.32, ((-0.28, 1), (-0.1, 1), (0.1, 1), (0.28, 1), (-0.14, -1), (0.14, -1)), tongue=False)
        collar(p)

    p = critter(stage, asleep, 551, blue, deep, head=(162, 190, 232), furry=False, feet="stand", top=0.72 if stage == "grown" else 0.4, back=back, ears=ears, face=face, chest=chest, toes=gold,
                shape=((0.0, -0.86), (0.46, -0.78), (0.8, -0.42), (0.86, 0.06), (0.74, 0.5), (0.4, 0.76), (0.0, 0.82)),
                fold=lambda p: feather_wing(p.s, lambda x, y: p.T(-0.12 + x * 0.9, -0.02 + y * 0.62), teal, (28, 104, 122), 0.52 + 0.4 * p.g, 1.0), B=(188, 262, 340))
    if asleep:
        B = p.B
        patches(p.s, p.T, ((0.2, -0.3, B * 0.24, B * 0.14, violet), (0.7, 0.0, B * 0.14, B * 0.2, gold), (0.6, 0.5, B * 0.2, B * 0.14, teal)))
    else:
        p.neck = (*p.H(0, 1.0), p.R * 1.35)
    return p


# ---- crystal, sea and stars ----

def frost(stage, asleep):
    p = Pet(stage, True, 561)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (232, 268, 300)[STAGES.index(stage)]
    A, Al = frame(750, 760, k), frame(750, 760, k, -1)
    ice, deep, pale = (140, 212, 248), (44, 116, 184), (232, 246, 254)
    glass = dict(dark=deep, stroke=(36, 4), line=6, bulge=36, relief=1.3)

    def shard(x, y, long, wide, turn, c=ice):
        t = math.radians(turn)
        at = lambda u, v: (x + long * math.cos(t) * u - wide * math.sin(t) * v, y + long * math.sin(t) * u + wide * math.cos(t) * v)
        s.paint(dense([at(0, -0.5), at(0.72, -0.5), at(1, 0), at(0.72, 0.5), at(0, 0.5)], 12), c, turn, **glass)
        s.trace([at(0, 0.08), at(0.74, 0.08), at(1, 0)], 4, deep, press=150)

    crest = (((0.86, -0.5, 0.2, -48),), ((0.84, -0.5, 0.46, -48),), ((0.66, -0.68, 0.66, -66), (0.88, -0.46, 0.86, -42), (0.98, -0.12, 0.6, -12)))[STAGES.index(stage)]
    for M, sx in ((A, 1), (Al, -1)):
        for x, y, long, turn in crest:
            shard(*M(x * 0.92, y * 0.92), k * long, k * (0.17 + 0.07 * g), turn if sx > 0 else 180 - turn, mix(ice, (190, 170, 250), 0.35))
        if asleep:
            s.paint(dense([M(0.2, 0.86), M(0.52, 0.84), M(0.66, 0.96), M(0.5, 1.06), M(0.2, 1.06)], 10), ice, 10, **glass)
        else:
            s.paint(dense([M(0.18, 0.8), M(0.52, 0.8), M(0.6, 1.14), M(0.5, 1.24), M(0.16, 1.24)], 10), ice, 84, **glass)
            q = 0.7 + 0.3 * g
            s.paint(dense([M(0.8, 0.06), M(0.86 + 0.24 * q, 0.2), M(0.86 + 0.26 * q, 0.5), M(0.74 + 0.2 * q, 0.66), M(0.78, 0.44)], 10), ice, 70, **glass)
    out = [(0, -1.04), (0.92, -0.42), (0.72, 0.9), (-0.72, 0.9), (-0.92, -0.42)]
    inn = [(0, -0.72), (0.64, -0.28), (0.52, 0.68), (-0.52, 0.68), (-0.64, -0.28)]
    s.paint(dense([A(*q) for q in out], 14), ice, 60, **{**glass, "bulge": 70})
    for i, tone in enumerate((0.45, 0.1, 0.0, 0.2, 0.55)):  # facets: each side of the frame catches its own light
        j = (i + 1) % 5
        s.paint(dense([A(*out[i]), A(*out[j]), A(*inn[j]), A(*inn[i])], 14), mix(mix(ice, (92, 160, 224), 0.5), pale, tone), 40 + i * 50, dark=deep, stroke=(36, 4), line=4, bulge=20)
    s.paint(dense([A(*q) for q in inn], 14), pale, 60, dark=(140, 190, 232), stroke=(36, 4), line=5, bulge=50)
    for M in (A, Al):
        eye(s, *M(0.28, -0.02), k * 0.13, asleep, iris=(60, 110, 170))
        tint(s, *M(0.42, 0.24), k * 0.11, k * 0.08, (246, 156, 180), 0.6)
    beam(s, *A(0, 0.24), k * 0.17)
    sparkle(s, *A(0, -1.02), k * (0.16 + 0.1 * g))
    p.neck = (*A(0, 0.72), k * 1.3)
    return p


def reef_titan(stage, asleep):
    p = Pet(stage, True, 571)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (270, 320, 370)[STAGES.index(stage)]
    A, Al = frame(750, 800, k), frame(750, 800, k, -1)
    sea, deep, light = (78, 176, 232), (18, 82, 146), (120, 206, 246)
    skin = dict(dark=deep, stroke=(38, 4), line=6)
    if g:  # the tail fluke comes up behind once it is no longer a baby
        q = 0.5 + 0.5 * g
        T = lambda x, y: A(0.62 + x * q, -0.4 + y * q)
        s.paint(loop(T, (-0.2, 0.3), (0.06, -0.1), (0.06, -0.42), (-0.3, -0.72), (0.12, -0.74), (0.24, -0.6), (0.4, -0.78), (0.76, -0.68), (0.34, -0.4), (0.32, 0.0), (0.24, 0.4), steps=9), sea, 80, bulge=30, **skin)
    if g == 1:
        for x, y, r in ((-0.34, -0.66, -100), (-0.16, -0.72, -84), (0.02, -0.74, -70)):
            t = math.radians(r)
            tip = (x + 0.36 * math.cos(t), y + 0.36 * math.sin(t))
            for (a, b), w in ((((x, y + 0.1), tip), 26), (((x, y - 0.14), (tip[0] - 0.14, tip[1] + 0.1)), 18), (((x, y - 0.1), (tip[0] + 0.13, tip[1] + 0.12)), 18)):
                s.line([A(*a), A((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), A(*b)], (190, 74, 96), w + 9, 1, 0, press=255)
                s.line([A(*a), A((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), A(*b)], (250, 140, 146), w, 1, 0, press=255)
    f = 0.62 + 0.38 * g
    for M in (A, Al):
        drop = 0.44 if asleep else 0
        F = lambda x, y, M=M: M(0.82 + x * f, -0.1 + drop + y * f * (0.5 if asleep else 1))
        s.paint(loop(F, (-0.04, 0.24), (0.0, -0.3), (0.2, -0.62), (0.46, -0.62), (0.5, -0.3), (0.32, 0.08), (0.08, 0.34)), light, 70, dark=deep, stroke=(32, 4), line=6, bulge=36)
        for x, y in ((0.24, -0.46), (0.38, -0.4), (0.4, -0.16)):
            s.trace(curve([F(0.04, 0.14), F(x * 0.55, y * 0.4), F(x, y)], False), 4, (30, 104, 168), press=160)
    s.paint(ring(A, ((0, -0.66), (0.5, -0.6), (0.9, -0.28), (1.02, 0.12), (0.84, 0.48), (0.46, 0.64), (0, 0.68))), sea, lambda x, y: 8 + (x - 750) / k * 20, bulge=120, **skin)
    s.paint(ring(A, ((0, 0.1), (0.4, 0.06), (0.68, 0.22), (0.62, 0.44), (0.34, 0.58), (0, 0.61))), (206, 238, 252), 6, dark=(110, 180, 224), bulge=44, stroke=(36, 4), line=4)
    for x in (-0.36, -0.18, 0.18, 0.36):
        s.trace(curve([A(x, 0.44), A(x * 0.92, 0.54), A(x * 0.84, 0.6)], False), 3, (90, 156, 204), press=150)
    for x, y, r in ((-0.52, -0.42, 0.085), (-0.38, -0.5, 0.055), (0.56, -0.42, 0.07)):  # sea bubbles that stuck
        s.paint(blob(*A(x, y), k * r, wob=0.01), (166, 238, 246), 60, dark=(40, 142, 176), bulge=14, stroke=(16, 3), line=5, relief=1.4)
    for M in (A, Al):
        eye(s, *M(0.4, -0.12), k * 0.125, asleep, iris=(50, 100, 150))
        tint(s, *M(0.62, 0.08), k * 0.12, k * 0.08, (246, 146, 170), 0.6)
    beam(s, *A(0, 0.2), k * 0.26)
    if not asleep:
        sparkle(s, *A(0, -0.9 - 0.3 * g), k * (0.12 + 0.05 * g))
    p.neck = (*A(0, 0.5), k * 1.2)
    return p


def star_emperor(stage, asleep):
    p = Pet(stage, True, 581)
    p.asleep = asleep
    s, g = p.s, p.g
    k = (250, 280, 300)[STAGES.index(stage)]
    A, Al = frame(750, 760, k), frame(750, 760, k, -1)
    night, deep, glow, gold = (74, 70, 164), (28, 22, 86), (126, 130, 240), (254, 222, 94)
    halo = [(750 + k * 1.44 * math.cos(a), 800 + k * 0.4 * math.sin(a) - k * 0.24 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 90)]
    front = [q for a, q in zip(np.linspace(0, 2 * math.pi, 90), halo) if 0.1 < a < math.pi - 0.1]

    def belt(pts):
        for w, c in ((40, (196, 134, 48)), (30, (250, 210, 104)), (9, (255, 240, 186))):
            s.line(pts, c, w, 1, 0.6, press=255)
    if g == 1:
        belt(halo)
    if g:
        for x, h in (((-0.5, 0.24), (0, 0.34), (0.5, 0.24)) if g == 1 else ((-0.3, 0.16), (0, 0.22), (0.3, 0.16))):
            y = -math.sqrt(1 - x * x)
            s.paint(curve([A(x - 0.13, y + 0.1), A(x * 1.1, y - h), A(x + 0.13, y + 0.1)], steps=8), gold, 80, dark=(206, 138, 40), bulge=16, stroke=(20, 4), line=6)
    for M in (A, Al):
        q = 0.96 if asleep else 1.0
        s.paint(loop(M, (0.2, q - 0.14), (0.5, q - 0.2), (0.62, q + 0.04), (0.42, q + 0.14), (0.18, q + 0.1)), night, 10, dark=deep, bulge=22, stroke=(22, 4), line=6)
    s.paint(blob(*A(0, 0), k, n=30, wob=0.003), night, away_from(750, 760, 90), dark=deep, bulge=90, stroke=(38, 4), line=7,
            wash=[(blob(*A(-0.1, -0.05), k * 0.62, wob=0), glow, k * 0.2, 0.95), (blob(*A(0.5, 0.5), k * 0.3, wob=0), (196, 110, 210), k * 0.16, 0.6)])
    for _ in range(16):
        a, r = random.uniform(0, 6.28), random.uniform(0.8, 0.93)
        s.paint(blob(*A(r * math.cos(a), r * math.sin(a)), random.uniform(3, 7), wob=0), (255, 250, 226), 60, bulge=3, stroke=(6, 3), line=0, lit=0.4)
    s.paint(curve(star(*A(0, 0.03), k * 0.84, -90, 0.62), steps=6), gold, away_from(*A(0, 0)), dark=(220, 146, 44), bulge=44, stroke=(34, 4), line=7, relief=1.1)
    for M in (A, Al):
        eye(s, *M(0.22, 0.0), k * 0.115, asleep, white=not asleep)
        tint(s, *M(0.4, 0.16), k * 0.09, k * 0.06, (244, 130, 110), 0.7)
    beam(s, *A(0, 0.19), k * 0.13)
    if g == 1:
        belt(front)
    if not asleep:
        for x, y, r in ((0, -1.5 + 0.2 * (1 - g), 0.17), (-1.06, -0.82, 0.13), (1.06, -0.82, 0.13)):
            sparkle(s, *A(x, y), k * r)
    p.neck = (*A(0, 0.84), k * 1.3)
    return p


#: Drawn awake and asleep at three ages
PETS = {
    "pet_quokka": quokka, "pet_wood_owl": wood_owl, "pet_mon_puff": puff, "pet_mon_sparkling": mist_cub, "pet_mon_ember": ember, "pet_mon_frost": frost,
    "pet_boss_cloud_dragon": cloud_dragon, "pet_boss_storm_king": storm_king, "pet_boss_reef_titan": reef_titan, "pet_boss_star_emperor": star_emperor,
    "pet_fuse_wombala": wombala, "pet_fuse_skyhopper": skyhopper, "pet_fuse_riverowl": river_owl, "pet_fuse_pebbleguard": pebbleguard, "pet_fuse_sunbird": sunbird,
    "pet_fuse_starhop": starhop, "pet_fuse_sky_emperor": sky_emperor, "pet_fuse_cloud_koala": cloud_koala,
}
#: Keep their first pictures; one sleeping picture each
SLEEPERS = {"pet_wombat": wombat, "pet_koala": koala, "pet_joey": joey, "pet_platypus": platypus, "pet_kookaburra": kookaburra}
#: Also walk the road or are a Boss there, so the grown one is big enough for that
ROAD = ("pet_mon_puff", "pet_mon_sparkling", "pet_boss_cloud_dragon", "pet_boss_storm_king")


def pet_picture(pet, stage, asleep):
    p = {**PETS, **SLEEPERS}[pet](stage, asleep)
    im = p.finish(640 if pet in ROAD and stage == "grown" and not asleep else 420)
    im.info["neck"] = getattr(p, "fit", None)
    return im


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


def scarf(colour):
    c = tuple(int(colour[i:i + 2], 16) for i in (0, 2, 4))
    s, deep, pale = Fine(1100, 760, seed=365), darker(c, 0.5), mix(c, (255, 252, 240), 0.72)
    for tail, way in (([(610, 250), (800, 210), (960, 560), (900, 660), (760, 640)], 70), ([(560, 260), (700, 270), (740, 640), (640, 700), (530, 640)], 85)):
        s.paint(curve(tail), c, way, dark=deep, bulge=50, stroke=(44, 5), line=6)
        (x0, y0), (x1, y1) = tail[4], tail[2] if way == 70 else tail[2]
        for k in np.linspace(0.05, 0.95, 9):
            x, y = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 24 * math.sin(k * math.pi)
            s.trace([(x, y - 14), (x + random.uniform(-6, 10), y + 44)], 7, mix(c, deep, random.uniform(0, 0.6)))
    s.paint(curve([(40, 90), (300, 190), (550, 215), (800, 190), (1060, 90), (1070, 210), (840, 330), (550, 370), (260, 330), (30, 210)]), c, lambda x, y: (x - 550) / 510 * -28, dark=deep, bulge=60, stroke=(46, 5), line=6)
    for x in (170, 330, 770, 930):
        lean, y = (x - 550) / 510, 268 - 130 * ((x - 550) / 510) ** 2
        s.paint(curve([(x - 26 - lean * 20, y - 44), (x + 26 - lean * 20, y - 46), (x + 26 + lean * 20, y + 48), (x - 26 + lean * 20, y + 50)]), pale, 80, dark=mix(c, pale, 0.4), bulge=16, stroke=(24, 4), line=0)
    s.paint(curve([(560, 190), (680, 180), (730, 280), (680, 390), (570, 390), (530, 290)]), c, 60, dark=deep, bulge=46, stroke=(34, 5), relief=1.3, line=6)
    return scissors(s, 260, 16)


def badge():
    """Round paper badge without its colours: they are the child's own two and lie underneath (avatarArt.ts)"""
    s = Fine(1000, 1000, seed=366)
    hatch = Image.new("RGBA", (1000, 1000), (255, 253, 246, 0))
    d = ImageDraw.Draw(hatch)
    for _ in range(2600):
        a, r = random.uniform(0, math.tau), 440 * math.sqrt(random.random())
        x, y, t = 500 + r * math.cos(a), 500 + r * math.sin(a), math.radians(-55 + random.gauss(0, 8))
        light = random.random() > 0.35 + (x + y - 1000) / 880 * 0.45
        d.line([(x - math.cos(t) * 30, y - math.sin(t) * 30), (x + math.cos(t) * 30, y + math.sin(t) * 30)], fill=(255, 253, 246, random.randint(70, 150)) if light else (96, 84, 130, random.randint(24, 60)), width=6)
    page = np.asarray(hatch, np.float32) / 255
    yy, xx = np.mgrid[0:1000, 0:1000]
    s.rgb, s.alpha = page[..., :3].copy(), page[..., 3] * (np.hypot(xx - 500, yy - 500) < 446)
    rim = blob(500, 500, 482, n=40, wob=0.002)
    s.paint(rim, (253, 250, 242), 60, holes=[blob(500, 500, 440, n=40, wob=0.002)], dark=(214, 200, 184), bulge=14, stroke=(24, 4), line=6)
    return fit(trim(s.image()), 256)


ROOM = {f.__name__: f for f in (round_rug, basket_bed, leafy_plant, bookshelf)}
PAINTS = {"wall_cream": partial(wash_wall, (250, 238, 212), (226, 200, 160)), "floor_wood": floor_wood}

JOBS = {
    **{f"pets/{pet}-{stage}{'-sleep' if asleep else ''}": partial(pet_picture, pet, stage, asleep) for pet in PETS for stage in STAGES for asleep in (False, True)},
    **{f"pets/{pet}-sleep": partial(pet_picture, pet, "grown", True) for pet in SLEEPERS},
    **{f"pets/{f.__name__}": f for f in (nest, medal)},
    **{f"pets/scarf-{c}": partial(scarf, c) for c in ("b5533c", "4f7f98", "6f8f55", "d9a53f")},
    **{f"room/{n}": f for n, f in {**ROOM, **PAINTS}.items()},
}


def run(name):
    im = JOBS[name]()
    pen.save(im, name, 84)
    return name, im.info.get("neck")


def write_necks(necks):
    lines = "".join(f"  '{name[5:].rsplit('-', 1)[0]}@{name.rsplit('-', 1)[1]}': {{ x: {x}, y: {y}, w: {w} }},\n" for name, (x, y, w) in necks)
    (Path(__file__).resolve().parent.parent / "src/pets/necks.ts").write_text(
        "// Written by scripts/pencil-pets.py: where a scarf ties, in percent of the picture box\nexport const NECKS: Record<string, { x: number; y: number; w: number }> = {\n" + lines + "};\n")


#: How much of the picture, from the top, is the face; the rest are all face
HEADS = {"pet_wood_owl": 0.72, "pet_mon_puff": 1, "pet_mon_sparkling": 1, "pet_mon_frost": 1, "pet_boss_reef_titan": 1, "pet_boss_star_emperor": 1, "pet_kookaburra": 0.62, "pet_joey": 0.42, "pet_platypus": 0.66, "pet_wombat": 0.6}


def write_faces():
    """Small faces for the badge of a pet the child fused. Inside the code, because an SVG picture cannot load files"""
    root = Path(__file__).resolve().parent.parent

    def url(im):
        out = io.BytesIO()
        im.save(out, "WEBP", quality=64, alpha_quality=40, method=6)
        return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()

    lines = ""
    for pet in (*SLEEPERS, *PETS):
        im = Image.open(root / (f"public/assets/items/{pet}.png" if pet in SLEEPERS else f"public/assets/pencil/pets/{pet}-baby.webp")).convert("RGBA")
        im = trim(im)
        share = HEADS.get(pet, 0.62)
        if share < 1:
            # The head only, cut round below the chin, with a new paper edge
            head = im.crop((0, 0, im.width, int(im.height * share)))
            x0, _, x1, y1 = head.getbbox()
            keep = Image.new("L", head.size)
            ImageDraw.Draw(keep).rounded_rectangle((x0, -y1, x1, y1 - 8), (x1 - x0) * 0.36, fill=255)
            head.putalpha(ImageChops.multiply(head.getchannel("A"), keep.filter(ImageFilter.GaussianBlur(1))))
            im = Image.new("RGBA", head.size, (253, 250, 242, 0))
            im.putalpha(head.getchannel("A").filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(1)))
            im = trim(Image.alpha_composite(im, head))
        im.thumbnail((96, 96), Image.Resampling.LANCZOS)
        face = Image.new("RGBA", (96, 96))
        face.paste(im, ((96 - im.width) // 2, (96 - im.height) // 2))
        lines += f"  {pet}: '{url(face)}',\n"
    (root / "src/pets/faces.ts").write_text(
        f"// Written by scripts/pencil-pets.py: pictures inside the badge of a pet the child fused\nexport const BADGE = '{url(badge())}';\nexport const FACES: Record<string, string> = {{\n{lines}}};\n")


if __name__ == "__main__":
    wanted = [n for n in JOBS if not sys.argv[1:] or any(a in n for a in sys.argv[1:])]
    with ProcessPoolExecutor(8) as pool:
        necks = [n for n in pool.map(run, wanted) if n[1]]
    if not sys.argv[1:]:
        write_necks(necks)
    if not sys.argv[1:] or "faces" in sys.argv:
        write_faces()

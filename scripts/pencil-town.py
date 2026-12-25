#!/usr/bin/env python3
"""
The town in fine pencil: map, buildings, residents, decorations. Brushes come from pencil-draw.py.
Positions are in units: a building is 100 x 100 with its foot at the bottom edge, the map is 400 x 300.
Pictures land in public/assets/pencil/town/. Look: docs/ART-STYLE.md.

Run: uv run --with pillow --with numpy python3 scripts/pencil-town.py [name ...]
"""
import importlib.util, math, random, sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location("pencil_draw", Path(__file__).with_name("pencil-draw.py"))
pd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pd)
curve, blob, mix, darker = pd.curve, pd.blob, pd.mix, pd.darker

GRASS, LEAF, PINE, MOSS = (150, 200, 98), (112, 178, 82), (74, 146, 96), (176, 206, 104)
SAND, EARTH, WOOD, BARK = (246, 220, 160), (176, 124, 80), (212, 158, 98), (146, 98, 62)
CREAM, WHITE, STONE, SLATE = (253, 238, 204), (250, 248, 240), (204, 200, 194), (112, 122, 146)
RED, CORAL, ORANGE, YELLOW = (226, 82, 76), (240, 128, 108), (240, 154, 78), (250, 208, 88)
PINK, PURPLE, BLUE, SKY, SEA = (244, 156, 178), (160, 124, 200), (92, 148, 206), (150, 208, 236), (84, 188, 204)
GLASS, GLOW, DARK = (176, 220, 240), (255, 226, 138), (104, 74, 64)


class Town(pd.Fine):
    """The fine pencil in picture units, with stroke, shading and outline that suit the size of each thing"""

    def __init__(self, seed, w=100, h=100, k=8, opaque=False, thin=1.0):
        super().__init__(round(w * k), round(h * k), seed=seed, opaque=opaque)
        self.k, self.thin = k, thin
        self.zoom = (1.0, 0, 0)  # draws everything smaller or bigger around one point

    def px(self, pts):
        z, cx, cy = self.zoom
        return [((cx + (x - cx) * z) * self.k, (cy + (y - cy) * z) * self.k) for x, y in pts]

    def fill(self, pts, colour, angle=58, line=None, folds=(), wash=(), **kw):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        small = max(1.0, min(max(xs) - min(xs), max(ys) - min(ys)) * self.k)
        kw.setdefault("bulge", int(min(60, max(5, small * 0.3))))
        kw.setdefault("stroke", (int(min(40, max(9, small * 0.6))), 5 if small > 90 else 4 if small > 40 else 3))
        self.paint(self.px(pts), colour, angle, line=((6 if small > 90 else 5 if small > 36 else 4) if line is None else line) * self.thin,
                   folds=[(self.px(p), w * self.k, d) for p, w, d in folds], wash=[(self.px(p), c, b * self.k, s) for p, c, b, s in wash], **kw)

    def ink(self, pts, width=0.6, colour=pd.GRAPHITE, press=215, smooth=False):
        self.trace(self.px(curve(pts, False) if smooth else pts), width * self.k, colour, press=press)

    def band(self, pts, width, colour):
        """A ribbon, rope or slide: one thick line with a thin edge"""
        self.ink(pts, width + 1.2, press=250)
        self.ink(pts, width, colour, 255)

    def oval(self, x, y, rx, ry=None, colour=WHITE, wob=0.0, **kw):
        self.fill(blob(x, y, rx, ry, n=16, wob=wob), colour, **kw)

    def box(self, x, y, w, h, colour, **kw):
        self.fill([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], colour, **kw)

    # ---- surfaces: q is a four-sided face as bottom left, bottom right, top right, top left ----
    @staticmethod
    def on(q, u, v):
        (ax, ay), (bx, by), (cx, cy), (dx, dy) = q
        return ((ax * (1 - u) + bx * u) * (1 - v) + (dx * (1 - u) + cx * u) * v, (ay * (1 - u) + by * u) * (1 - v) + (dy * (1 - u) + cy * u) * v)

    def tiles(self, q, colour, rows=5, cols=9, sag=0.42):
        """Rows of round tiles"""
        ink = darker(colour, 0.62)
        for r in range(rows):
            for c in range(cols + 1):
                u0, u1 = max(0, (c - (r % 2) / 2) / cols), min(1, (c + 1 - (r % 2) / 2) / cols)
                if u1 - u0 < 0.02:
                    continue
                v = (r + 0.62) / rows
                pts = [self.on(q, u0 + (u1 - u0) * t, v - sag * math.sin(math.pi * t) / rows) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
                self.ink(pts, 0.42, ink, 170)

    def boards(self, q, colour, n=5, upright=False):
        ink = darker(colour, 0.62)
        for i in range(1, n):
            t = i / n
            self.ink([self.on(q, t, 0), self.on(q, t, 1)] if upright else [self.on(q, 0, t), self.on(q, 1, t)], 0.4, ink, 165)

    def bricks(self, q, colour, rows=5, cols=5, share=1.0):
        ink = darker(colour, 0.66)
        for r in range(rows):
            if r:
                self.ink([self.on(q, 0, r / rows), self.on(q, 1, r / rows)], 0.36, ink, int(150 * share))
            for c in range(cols + 1):
                u = (c + (r % 2) / 2) / cols
                if 0.03 < u < 0.97:
                    self.ink([self.on(q, u, r / rows), self.on(q, u, (r + 1) / rows)], 0.36, ink, int(150 * share))

    # ---- houses, seen a little from the right: the front, one side wall, one roof ----
    def walls(self, x, y, w, h, d, colour, side=None):
        """Front and side wall standing on y. d is how deep the house goes back. Returns both faces."""
        s = d * 0.42
        front = [(x, y), (x + w, y), (x + w, y - h), (x, y - h)]
        flank = [(x + w, y), (x + w + d, y - s), (x + w + d, y - s - h), (x + w, y - h)]
        self.fill(flank, side or mix(darker(colour, 0.86), (206, 150, 130), 0.3), 82, relief=0.5)
        self.fill(front, colour, 84, relief=0.55, lit=0.05)
        return front, flank

    def gable(self, x, y, w, h, d, wall, roof, over=3, rows=5):
        """Pointed front, the roof runs back to the right. y is the top of the wall."""
        s, mid = d * 0.42, x + w / 2
        self.fill([(x, y), (x + w, y), (mid, y - h)], wall, 84, relief=0.5, lit=0.05)
        drop = over * h / (w / 2)
        q = [(x + w + over, y + drop), (x + w + over + d, y + drop - s), (mid + d, y - h - s - 1), (mid, y - h - 1)]
        self.fill(q, roof, 62, relief=0.8)
        self.tiles(q, roof, rows, max(3, round(d / 4)))
        # The edge of the roof over the front: a painted board
        for a, b in (((x - over, y + drop), (mid, y - h - 1)), ((x + w + over, y + drop), (mid, y - h - 1))):
            self.fill([a, (a[0], a[1] + 3), (b[0], b[1] + 3.6), b], mix(roof, WHITE, 0.42), 20 if a[0] < b[0] else -20)

    def eaves(self, x, y, w, h, d, wall, roof, over=3, rows=5):
        """The long side of the roof faces us, the gable is on the right."""
        s = d * 0.42
        top = y - s / 2 - h
        self.fill([(x + w, y), (x + w + d, y - s), (x + w + d / 2, top)], mix(darker(wall, 0.86), (206, 150, 130), 0.3), 82, relief=0.4)
        self.fill([(x + w + d / 2, top), (x + w + d / 2 + over, top), (x + w + d + over, y - s + 2), (x + w + d + over - 2.4, y - s + 2.6)], darker(roof, 0.75), 60)
        q = [(x - over, y + 2.4), (x + w + over * 0.6, y + 2.4), (x + w + d / 2 + over, top), (x + d / 2 - over * 0.4, top)]
        self.fill(q, roof, 74, relief=0.9, lit=0.03)
        self.tiles(q, roof, rows, max(5, round(w / 5)))
        self.ink([q[3], q[2]], 1.1, darker(roof, 0.7))
        return q

    def window(self, x, y, w, h, frame=WHITE, glass=GLASS, box=None, round_top=False, bars=True):
        """x, y is the upper left corner"""
        def shape(g):
            if not round_top:
                return [(x - g, y - g), (x + w + g, y - g), (x + w + g, y + h + g), (x - g, y + h + g)]
            r = w / 2 + g
            return [(x - g, y + h + g), *[(x + w / 2 - r * math.cos(a), y + w / 2 - r * math.sin(a)) for a in [math.pi * i / 10 for i in range(11)]], (x + w + g, y + h + g)]
        self.fill(shape(1.2), frame, 80, relief=0.4)
        self.fill(shape(0), glass, 52, relief=0.7, line=4)
        self.ink([(x + w * 0.16, y + h * 0.55), (x + w * 0.42, y + h * 0.2)], 0.8, (255, 255, 255), 190)
        if bars:
            self.ink([(x + w / 2, y), (x + w / 2, y + h)], 0.9, frame, 240)
            self.ink([(x, y + h * 0.5), (x + w, y + h * 0.5)], 0.9, frame, 240)
        if box:
            self.flowerbox(x - 1.6, y + h + 1.2, w + 3.2, box)

    def flowerbox(self, x, y, w, colours):
        n = max(3, round(w / 3.4))
        for i in range(n):
            self.oval(x + w * (i + 0.5) / n, y - 0.2, 1.9, 1.6, LEAF, line=3)
        for i in range(n):
            self.oval(x + w * (i + 0.5) / n, y - 1.5 - (i % 2) * 0.8, 1.35, colour=colours[i % len(colours)], line=3)
        self.box(x, y, w, 2.6, WOOD, angle=4)

    def door(self, x, y, w, h, colour, glass=True):
        """x is the middle, y the doorstep"""
        r = w / 2
        def arch(g):
            return [(x - r - g, y), *[(x - (r + g) * math.cos(a), y - h + r - (r + g) * math.sin(a)) for a in [math.pi * i / 12 for i in range(13)]], (x + r + g, y)]
        self.fill(arch(1.3), mix(colour, WHITE, 0.72), 86, relief=0.4)
        self.fill(arch(0), colour, 88, relief=0.8)
        for u in (-0.33, 0.33):
            self.ink([(x + r * u, y - 0.5), (x + r * u, y - h + r)], 0.36, darker(colour, 0.66), 160)
        if glass:
            self.oval(x, y - h + r * 1.02, r * 0.52, colour=GLOW, line=4)
        self.oval(x + r * 0.62, y - h * 0.4, 0.8, colour=YELLOW, line=3)
        self.box(x - r - 2.2, y - 0.6, w + 4.4, 2.4, STONE, angle=3)

    def awning(self, x, y, w, h, a, b, n=6, out=2.5):
        """Striped cloth with a scalloped edge"""
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n
            x0, x1 = x - out + (w + 2 * out) * u0, x - out + (w + 2 * out) * u1
            edge = [(x1 - (x1 - x0) * t, y + h + 2.6 * math.sin(math.pi * t)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
            self.fill([(x + w * u0, y), (x + w * u1, y), *edge], (a, b)[i % 2], 86, relief=0.7, line=4)
        self.ink([(x - out, y + h), (x + w + out, y + h)], 0.4, darker(a, 0.7), 120)

    # ---- nature ----
    def grass(self, x=50, y=90, rx=46, ry=7.5, colour=GRASS):
        """The piece of meadow a building stands on"""
        rim = [(x + rx * math.cos(2 * math.pi * i / 26) * (1 + random.uniform(-0.02, 0.02)), y + ry * math.sin(2 * math.pi * i / 26) * (1 + random.uniform(-0.06, 0.06))) for i in range(26)]
        self.fill(curve(rim, steps=6), colour, 78, dark=mix(darker(colour, 0.66), PINE, 0.3), wash=[(blob(x - rx * 0.4, y - ry * 0.3, rx * 0.4, ry * 0.5), MOSS, 3, 0.8), (blob(x + rx * 0.45, y + ry * 0.4, rx * 0.4, ry * 0.4), LEAF, 3, 0.7)])
        for i in range(int(rx / 3)):
            self.tuft(x + rx * 0.9 * random.uniform(-1, 1), y + ry * random.uniform(0.2, 0.75))

    def tuft(self, x, y, k=1.0):
        for lean in (-1.1, 0.1, 1.2):
            self.ink([(x + lean * 0.3 * k, y), (x + lean * k, y - 2.4 * k)], 0.42, darker(LEAF, 0.7), 190)

    def clump(self, x, y, r, leaf=LEAF, ry=None):
        """A ball of leaves with a bumpy edge"""
        ry = ry or r * 0.86
        n = max(7, round(r * 0.9) + 5)
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n + random.uniform(-0.1, 0.1)
            for t, g in ((0, 0.93), (0.33, 1.05), (0.66, 1.05)):
                b = a + 2 * math.pi * t / n
                pts.append((x + r * g * math.cos(b), y + ry * g * math.sin(b)))
        self.fill(curve(pts, steps=4), leaf, 48, dark=mix(darker(leaf, 0.58), (40, 96, 96), 0.3), light=mix(leaf, (250, 250, 170), 0.55), relief=1.25)
        for _ in range(int(r * 0.9)):
            a, q = random.uniform(0, 6.28), random.uniform(0.1, 0.72)
            cx, cy = x + r * q * math.cos(a), y + ry * q * math.sin(a)
            self.ink([(cx - 1.1, cy), (cx - 0.4, cy + 0.8), (cx + 0.5, cy + 0.8), (cx + 1.1, cy)], 0.36, darker(leaf, 0.6), 150)

    def tree(self, x, y, r, leaf=LEAF, tall=1.0, fruit=None):
        """Round tree: r is the size of its crown, y the ground"""
        top = y - r * 2.0 * tall
        self.fill(curve([(x - r * 0.24, y), (x - r * 0.14, y - r * 0.6), (x - r * 0.16, top + r * 0.4), (x + r * 0.16, top + r * 0.4), (x + r * 0.15, y - r * 0.6), (x + r * 0.27, y)]), BARK, 86)
        for dx, dy, q in ((-0.52, 0.28, 0.62), (0.52, 0.3, 0.6), (0, -0.12, 0.8)):
            self.clump(x + dx * r, top + dy * r, r * q, leaf)
        for i, (dx, dy) in enumerate(((-0.6, 0.3), (0.1, -0.3), (0.55, 0.35), (-0.1, 0.35), (-0.3, -0.25)) if fruit else ()):
            self.oval(x + dx * r, top + dy * r, r * 0.14, colour=fruit, line=3)

    def flower(self, x, y, r, colour, tall=6.0, petals=6, leafy=True):
        """x, y is the foot of the stem"""
        if tall:
            self.ink([(x, y), (x + 0.4, y - tall)], 0.8, darker(LEAF, 0.74), 235)
            if leafy:
                self.fill(blob(x + r * 0.6, y - tall * 0.36, r * 0.62, r * 0.3, rot=-0.6), LEAF, 30, line=3)
        cy = y - tall
        for i in range(petals):
            a = 2 * math.pi * i / petals + 0.3
            self.fill(blob(x + r * 0.62 * math.cos(a), cy + r * 0.62 * math.sin(a), r * 0.5, r * 0.36, n=10, rot=a, wob=0), colour, math.degrees(a), line=3)
        self.oval(x, cy, r * 0.34, colour=YELLOW if colour != YELLOW else ORANGE, line=3)

    def stones(self, places, colour=STONE):
        for x, y, r in places:
            self.oval(x, y, r, r * 0.66, colour, wob=0.07, relief=1.2)

    def flag(self, x, y, colour, tall=11, w=8):
        """A pennant on a stick, y is the foot of the stick"""
        self.ink([(x, y), (x, y - tall)], 0.9, BARK, 245)
        self.fill(curve([(x, y - tall), (x + w * 0.5, y - tall + 0.4), (x + w, y - tall + 2.8), (x + w * 0.5, y - tall + 4), (x, y - tall + 5.6)], steps=5), colour, 12)

    def bunting(self, x0, y0, x1, y1, sag, colours, n=6):
        rope = [(x0 + (x1 - x0) * t / 20, y0 + (y1 - y0) * t / 20 + sag * math.sin(math.pi * t / 20)) for t in range(21)]
        self.ink(rope, 0.5, BARK, 235)
        for i in range(n):
            t = (i + 0.5) / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * math.sin(math.pi * t)
            self.fill([(x - 2.1, y), (x + 2.1, y), (x + 0.1, y + 4.6)], colours[i % len(colours)], 80, line=3)

    def loaf(self, x, y, w, h, colour=(224, 160, 86)):
        self.oval(x, y, w, h, colour, dark=(150, 90, 44))
        for i in (-0.45, 0, 0.45):
            self.ink([(x + w * i - w * 0.1, y + h * 0.1), (x + w * i + w * 0.14, y - h * 0.6)], 0.5, (252, 226, 170), 220)

    def done(self, size=340, border=15):
        im = pd.fit(self.cut_out(border), size)
        out = pd.drop_shadow(im)
        own, alpha = np.asarray(im.getchannel("A"), np.float32), np.asarray(out.getchannel("A"), np.float32)
        fade = np.clip((im.height - 1 - np.arange(im.height)) / (0.045 * max(im.size)), 0, 1)[:, None]  # never a hard edge at the foot
        out.putalpha(Image.fromarray(np.clip(own + (alpha - own) * fade, 0, 255).astype(np.uint8)))
        return out


# ---- the island ----

def town_map():
    s = Town(3, 400, 300, 4, opaque=True, thin=0.5)
    full = lambda y0, y1: [(-5, y0), (405, y0), (405, y1), (-5, y1)]
    s.fill(full(-5, 36), SKY, 28, line=0, relief=0, stroke=(60, 5), wash=[(full(18, 40), (226, 243, 242), 6, 0.95), (blob(330, -5, 100, 12), (118, 190, 232), 9, 0.7), (blob(60, -5, 100, 12), (118, 190, 232), 9, 0.7)])
    for x, y, r in ((34, 18, 0.95), (366, 17, 0.95), (106, 12, 0.6)):
        bumps = [(x + dx * r, y + dy * r) for dx, dy in ((-21, 5), (-20, 0), (-13, -3), (-9, -9), (-1, -12), (6, -9), (10, -5), (17, -4), (21, 1), (20, 5), (0, 6))]
        s.fill(curve(bumps, steps=8), WHITE, 40, dark=(178, 210, 230), line=2, relief=0.9, bulge=22)
    s.fill(full(32, 305), SEA, 3, line=0, relief=0, stroke=(64, 5), wash=[(full(28, 44), (62, 160, 196), 5, 0.75), (blob(200, 176, 200, 134), (158, 228, 226), 8, 0.95)])
    s.ink([(-2, 32), (402, 32)], 0.4, (70, 140, 168), 150)
    for ridge, c in ((((322, 33), (332, 28), (340, 26), (352, 33)), (156, 200, 196)),):
        s.fill(curve(ridge, False) + [(ridge[0][0], 33.2)], c, 60, line=1.6, relief=0.7)
    # The island: beach with little bays, then the meadow
    shore = [(17, 96), (24, 70), (50, 57), (84, 56), (112, 51), (150, 53), (186, 48), (226, 51), (258, 48), (296, 53), (330, 50), (366, 59), (384, 82), (388, 112), (383, 140), (391, 172), (392, 206), (385, 236), (388, 264), (372, 288), (334, 295), (292, 293), (250, 298), (204, 294), (156, 298), (112, 294), (70, 297), (30, 288), (13, 262), (15, 232), (8, 202), (10, 170), (17, 142), (12, 118)]
    grown = lambda pts, gx, gy: [(200 + (x - 200) * (1 + gx / 190), 174 + (y - 174) * (1 + gy / 124)) for x, y in pts]
    s.fill(curve(grown(shore, 7, 6)), (186, 236, 230), 6, line=0, relief=0, solid=0.6, stroke=(34, 5))
    for g, press in ((10, 130), (5.4, 200)):
        s.trace(s.px(curve([(x + random.uniform(-1.4, 1.4), y + random.uniform(-1, 1)) for x, y in grown(shore, g, g * 0.8)])), 4, (252, 255, 255), closed=True, press=press)
    s.fill(curve(shore), SAND, 6, dark=(224, 184, 122), line=2.6, bulge=30, relief=0.7, stroke=(40, 5))
    lawn = [(x + random.uniform(-2.4, 2.4), y + random.uniform(-1.6, 1.6)) for x, y in grown(shore, -13, -11)]
    s.fill(curve(lawn), (160, 208, 108), 76, dark=(102, 168, 90), line=2.6, bulge=26, stroke=(26, 4), relief=0.9,
           wash=[(blob(x, y, rx, ry), (128, 188, 92), 9, 0.8) for x, y, rx, ry in ((80, 92, 60, 12), (300, 88, 70, 12), (44, 200, 18, 50), (356, 200, 20, 54), (170, 276, 60, 9), (200, 146, 16, 12))] +
                [(blob(x, y, rx, ry), (206, 226, 132), 9, 0.85) for x, y, rx, ry in ((150, 134, 40, 14), (260, 142, 40, 12), (120, 204, 30, 14), (262, 206, 40, 14), (60, 262, 40, 12), (320, 262, 40, 12))])

    # Winding paths along the feet of the houses, with a round square in the middle
    def road(pts, w):
        c = curve(pts, False, 12)
        left, right = [], []
        for i, (x, y) in enumerate(c):
            (ax, ay), (bx, by) = c[max(0, i - 1)], c[min(len(c) - 1, i + 1)]
            n = math.hypot(bx - ax, by - ay) or 1
            r = w / 2 * (1 + 0.08 * math.sin(i * 0.45)) * min(1, 0.45 + 0.25 * min(i, len(c) - 1 - i))
            left.append((x - (by - ay) / n * r, y + (bx - ax) / n * r))
            right.append((x + (by - ay) / n * r, y - (bx - ax) / n * r))
        return left + right[::-1]
    lines = [[(36, 106), (66, 104), (104, 110), (150, 103), (200, 110), (246, 103), (298, 110), (340, 104), (366, 108)],
             [(34, 168), (66, 165), (100, 173), (150, 165), (200, 178), (250, 165), (300, 173), (342, 166), (368, 170)],
             [(36, 230), (66, 227), (100, 236), (150, 227), (200, 236), (250, 227), (300, 236), (340, 228), (366, 232)],
             [(104, 110), (96, 124), (106, 142), (108, 158), (100, 173), (93, 188), (98, 206), (107, 220), (100, 236), (94, 252), (102, 268), (98, 288)],
             [(200, 110), (208, 124), (204, 142), (194, 158), (200, 178), (207, 200), (195, 216), (200, 236), (206, 254), (197, 270), (203, 288)],
             [(298, 110), (305, 124), (296, 142), (292, 158), (300, 173), (307, 190), (301, 208), (293, 222), (300, 236), (307, 252), (298, 270), (303, 288)]]
    joints = [(x, y, r) for x, y, r in ((104, 110, 9), (200, 110, 9.4), (298, 110, 9), (100, 173, 9.4), (300, 173, 9.4), (100, 236, 9), (200, 236, 9.4), (300, 236, 9))]
    roads = [road(p, 10) for p in lines] + [blob(x, y, r, r * 0.72, n=10, wob=0.06) for x, y, r in joints] + [blob(200, 181, 23, 14, n=16, wob=0.03)]
    for r in roads:
        s.trace(s.px(r), 6, (128, 150, 74), closed=True, press=200)
    for r in roads:
        s.fill(r, (244, 220, 166), 5, line=0, relief=0, dark=(222, 188, 128), stroke=(24, 4))
    for p in lines:
        c = curve(p, False, 5)
        for i in range(3, len(c) - 3, 4):
            s.oval(c[i][0] + random.uniform(-3, 3), c[i][1] + random.uniform(-2, 2), random.uniform(0.8, 1.6), random.uniform(0.5, 0.9), (220, 196, 152), line=1.6)
    for k in (0.62, 0.86):  # paving of the square
        n = 11 if k < 0.7 else 16
        for i in range(n):
            a = 2 * math.pi * i / n + k
            s.oval(200 + 23 * k * math.cos(a), 181 + 14 * k * math.sin(a), 2.7, 1.5, (228, 206, 176), line=1.6)

    for x, y, w in ((14, 41, 15), (72, 43, 14), (158, 40, 12), (232, 41, 12), (318, 42, 14), (384, 41, 12), (0, 150, 6), (394, 132, 6), (-1, 222, 7), (394, 252, 6)):
        s.ink([(x + w * t / 12, y + 0.9 * math.sin(t * 1.1)) for t in range(13)], 0.6, (250, 255, 255), 210)
    # A sailing boat far out
    s.fill([(310, 36), (318, 36), (316.4, 38.4), (311.6, 38.4)], WOOD, 5, line=2)
    s.fill([(313.6, 35.4), (313.6, 28), (309.4, 35.4)], WHITE, 80, line=2)
    s.fill([(314.6, 35.4), (314.6, 29.4), (318, 35.4)], CORAL, 80, line=2)

    # Trees only stand where nothing can come behind them: along the back, between the houses of the first row.
    # Pieces and walkers have their feet at 78 or lower. Pale and without a paper rim: they belong to the land.
    greens = tuple(mix(c, (214, 232, 200), 0.34) for c in (LEAF, PINE, (142, 190, 84)))
    for left in (86, 185, 283):
        for i, (dx, y, r) in enumerate(((0, 73, 6.4), (10, 70, 8.2), (21, 72, 7), (31, 74, 6))):
            x = left + dx
            s.oval(x + 2, y + 0.4, r * 0.9, r * 0.26, (120, 170, 96), line=0, solid=0.6)
            s.tree(x, y, r, greens[(i + left) % 3])
        for dx in (5, 26):
            s.clump(left + dx, 75, 2.8, greens[(dx + left) % 3])
    for x, y in ((9, 124), (391, 112), (393, 196), (7, 212), (389, 262), (12, 272)):
        s.palm(x, y, 0.85)
    # Wild flowers: dots in the grass, much smaller than anything she can place
    for i in range(70):
        x, y = random.uniform(30, 370), random.uniform(84, 284)
        if all(math.hypot(x - a, y - b) > 6 for r in roads for a, b in r[::3]) and math.hypot(x - 200, (y - 181) * 1.6) > 30:
            for dx, dy in ((0, 0), (2.4, 0.9), (0.8, 2)):
                s.oval(x + dx, y + dy, 0.62, 0.5, (WHITE, (252, 226, 130), (246, 186, 200))[i % 3], line=0)
    for _ in range(170):
        x, y = random.uniform(30, 370), random.uniform(80, 282)
        if all(math.hypot(x - a, y - b) > 5 for r in roads for a, b in r[::3]) and math.hypot(x - 200, (y - 181) * 1.6) > 28:
            s.tuft(x, y, 1.1)
    s.stones(((20, 180, 2.8), (25, 183, 1.8), (380, 226, 2.4), (140, 291, 2), (330, 290, 2.4), (336, 291, 1.5), (240, 292, 1.5)))
    return s.image().convert("RGB")


def palm(s, x, y, k):
    tx, ty = x + 2.6 * k, y - 17 * k
    s.oval(x + 3 * k, y + 0.3, 6 * k, 1.3 * k, (214, 178, 122), line=0, solid=0.7)
    s.fill(curve([(x - 1.8 * k, y), (x - 0.5 * k, y - 9 * k), (tx - 0.9 * k, ty), (tx + 0.9 * k, ty), (x + 1.4 * k, y - 9 * k), (x + 1.6 * k, y)], steps=5), (184, 132, 84), 0, line=3)
    for side, long, drop in ((-1, 9, 5.6), (1, 9.6, 5), (-1, 11.6, 1.4), (1, 11.6, 0.8), (-1, 8.6, -4.4), (1, 8.4, -5)):
        tip = (tx + side * long * k, ty + drop * k)
        top = (tx + side * long * 0.5 * k, ty + (drop * 0.3 - 4.2) * k)
        low = (tx + side * long * 0.52 * k, ty + (drop * 0.4 - 0.7) * k)
        s.fill(curve([(tx, ty - 0.8 * k), top, tip, low], steps=6), LEAF if drop > 1 else (136, 192, 88), 30 * side, line=3, dark=(56, 122, 84))
    s.oval(tx - 1, ty + 0.8 * k, 1.1 * k, colour=BARK, line=2)
    s.oval(tx + 1.1, ty + 1 * k, 1.1 * k, colour=BARK, line=2)


Town.palm = palm


# ---- places ----

def ask(s, x, y, k, colour=WHITE):
    """A question mark, about 14 k high, drawn with one thick pencil"""
    hook = curve([(x - 3.6 * k, y - 4 * k), (x - 2.6 * k, y - 7 * k), (x + 0.6 * k, y - 7.8 * k), (x + 3.6 * k, y - 5.4 * k), (x + 2.6 * k, y - 2.4 * k), (x + 0.3 * k, y - 0.4 * k), (x, y + 2 * k)], False)
    s.band(hook, 2.5 * k, colour)
    s.oval(x, y + 5.6 * k, 1.7 * k, colour=colour, line=4)


def soil(s, leaf=GRASS):
    s.grass(50, 88, 43, 8, leaf)
    s.fill(blob(50, 88, 29, 4.6, n=18, wob=0.04), (232, 196, 136), 10, dark=(186, 140, 88))


def plot_sun():
    s = Town(5)
    soil(s)
    s.fill([(47, 90), (47, 56), (53, 56), (53, 90)], WOOD, 88)
    for i in range(12):
        s.fill(blob(50 + 25 * math.cos(math.tau * i / 12), 38 + 25 * math.sin(math.tau * i / 12), 7, 5.4, n=10, rot=math.tau * i / 12, wob=0), ORANGE, i * 30, line=4)
    s.oval(50, 38, 23, colour=YELLOW)
    ask(s, 50, 39, 2.1, WHITE)
    for x, c in ((20, PINK), (30, WHITE), (70, CORAL), (80, PINK)):
        s.flower(x, 91 - (x % 3), 4.4, c, 11)
    return s.done()


def plot_crate():
    s = Town(6)
    soil(s, MOSS)
    s.ink([(76, 86), (76, 14)], 2.4, BARK, 250)
    s.fill(curve([(77, 14), (88, 18), (97, 23), (88, 27), (77, 32)], steps=5), PINK, 12)
    s.box(20, 50, 48, 38, (110, 186, 204), angle=4)
    for x, y, w, h in ((17, 46, 54, 7), (17, 83, 54, 7), (17, 46, 6, 44), (65, 46, 6, 44)):
        s.box(x, y, w, h, CREAM, angle=4 if w > h else 86)
    ask(s, 44, 69, 1.9, YELLOW)
    s.clump(14, 88, 7)
    s.clump(82, 89, 7, PINE)
    s.flower(90, 92, 3.6, YELLOW, 8)
    return s.done()


def plot_fence():
    s = Town(7)
    soil(s)
    s.tree(80, 86, 13, tall=1.1, fruit=CORAL)
    for x in (12, 24, 36, 64, 76, 88):
        s.fill([(x - 3, 93), (x - 3, 72), (x, 67), (x + 3, 72), (x + 3, 93)], WHITE, 88)
    for y in (76, 85):
        s.box(8, y, 32, 3, WHITE, angle=4)
        s.box(60, y, 32, 3, WHITE, angle=4)
    for x in (32, 56):
        s.box(x, 50, 4, 42, WOOD, angle=88)
    s.fill([(19, 58), (21, 20), (72, 17), (74, 56)], PURPLE, 6)
    s.fill([(23.5, 54), (25, 24), (68, 21.4), (69.6, 52.4)], CREAM, 6, line=4)
    ask(s, 47, 39, 1.9, PURPLE)
    for x, c in ((16, CORAL), (48, YELLOW), (86, PINK)):
        s.flower(x, 95, 3.6, c, 7)
    return s.done()


def plot_balloon():
    s = Town(8)
    soil(s, MOSS)
    s.ink(curve([(56, 58), (52, 68), (57, 76), (53, 84)], False), 0.9, BARK, 240)
    s.fill([(53, 61), (59, 61), (56, 56)], (72, 178, 190), 20, line=4)
    s.oval(56, 32, 21.5, 25.5, (92, 196, 204))
    s.ink(curve([(41, 27), (44, 18), (50, 13)], False), 2, (238, 252, 252), 220)
    ask(s, 57, 34, 2, WHITE)
    for x, y in ((18, 80), (32, 80), (46, 80), (25, 73), (39, 73), (32, 66)):  # bricks, ready to build with
        s.box(x, y, 13, 7, CORAL if (x + y) % 2 else ORANGE, angle=4)
    s.fill([(66, 90), (69, 88), (92, 72), (90, 69)], WOOD, 30)
    s.fill([(62, 92), (82, 92), (90, 81), (70, 81)], YELLOW, 6)
    s.flower(94, 93, 3.6, PINK, 8)
    return s.done()


def plots():
    """The empty plots, side by side in one picture"""
    sheet = Image.new("RGBA", (960, 240))
    for i, draw in enumerate((plot_sun, plot_crate, plot_fence, plot_balloon)):
        random.seed(40 + i)
        im = draw()
        im.thumbnail((236, 236))
        sheet.paste(im, (i * 240 + (240 - im.width) // 2, 240 - im.height))
    return sheet


def sea():
    """Sky and sea around the map, with the same strokes and the same horizon. The map covers 120 to 520."""
    s = Town(12, 640, 300, 2.5, opaque=True, thin=0.6)
    full = lambda y0, y1: [(-5, y0), (645, y0), (645, y1), (-5, y1)]
    s.fill(full(-5, 36), SKY, 28, line=0, relief=0, stroke=(40, 4), wash=[(full(18, 40), (226, 243, 242), 6, 0.95), (blob(560, -5, 110, 12), (118, 190, 232), 9, 0.7), (blob(80, -5, 110, 12), (118, 190, 232), 9, 0.7)])
    for x, y, r in ((70, 16, 0.9), (588, 13, 0.8)):
        bumps = [(x + dx * r, y + dy * r) for dx, dy in ((-21, 5), (-20, 0), (-13, -3), (-9, -9), (-1, -12), (6, -9), (10, -5), (17, -4), (21, 1), (20, 5), (0, 6))]
        s.fill(curve(bumps, steps=8), WHITE, 40, dark=(178, 210, 230), line=2, relief=0.9, bulge=12)
    s.fill(full(32, 305), SEA, 3, line=0, relief=0, stroke=(42, 4), wash=[(full(28, 44), (62, 160, 196), 5, 0.75), (blob(320, 176, 230, 150), (158, 228, 226), 14, 0.8)])
    s.ink([(-2, 32), (642, 32)], 0.4, (70, 140, 168), 150)
    for i in range(46):
        x, y, w = (random.uniform(0, 112) if i % 2 else random.uniform(526, 634)), 40 + i * 5.6, random.uniform(7, 14)
        s.ink([(x + w * t / 12, y + 0.9 * math.sin(t * 1.1)) for t in range(13)], 0.6, (250, 255, 255), 200)

    def boat(x, y, k, hull, sail):
        s.fill([(x - 12 * k, y - 4 * k), (x + 13 * k, y - 4 * k), (x + 9 * k, y + 3 * k), (x - 8 * k, y + 3 * k)], hull, 5)
        s.ink([(x, y - 4 * k), (x, y - 26 * k)], 0.9 * k, BARK, 245)
        s.fill([(x - 1.4 * k, y - 6 * k), (x - 1.4 * k, y - 24 * k), (x - 11 * k, y - 6 * k)], sail, 80)
        s.fill([(x + 1.4 * k, y - 6 * k), (x + 1.4 * k, y - 21 * k), (x + 10 * k, y - 6 * k)], WHITE, 80)
        s.ink([(x + 30 * k * t / 20 - 15 * k, y + 4 * k + 0.8 * math.sin(t * 1.2)) for t in range(21)], 0.8, (250, 255, 255), 220)

    def islet(x, y, k):
        s.fill(curve([(x - 25 * k, y), (x - 13 * k, y - 6 * k), (x + 6 * k, y - 7 * k), (x + 23 * k, y - 1 * k), (x + 12 * k, y + 5 * k), (x - 14 * k, y + 5 * k)]), (186, 236, 230), 6, line=0, relief=0)
        s.fill(curve([(x - 19 * k, y), (x - 9 * k, y - 5 * k), (x + 6 * k, y - 5.6 * k), (x + 18 * k, y - 1 * k), (x + 8 * k, y + 3 * k), (x - 10 * k, y + 3 * k)]), SAND, 6, dark=(224, 184, 122))
        s.palm(x + 3 * k, y - 2.6 * k, 1.15 * k)
        s.palm(x - 6 * k, y - 1.6 * k, 0.85 * k)
        s.oval(x + 11 * k, y - 1 * k, 1.8 * k, colour=CORAL, line=3)

    def fish(x, y, k, colour, way):
        s.fill(curve([(x - way * 9 * k, y + 1 * k), (x - way * 14 * k, y - 4 * k), (x - way * 14 * k, y + 6 * k)], steps=5), colour, 80)
        s.oval(x, y, 10 * k, 6 * k, colour)
        s.ink(curve([(x - way * 1 * k, y - 4.6 * k), (x + way * 1.6 * k, y), (x - way * 1 * k, y + 4.6 * k)], False), 1.6 * k, WHITE, 235)
        s.oval(x + way * 5 * k, y - 1.4 * k, 1.1 * k, colour=DARK, line=0)

    boat(84, 206, 1.15, CORAL, YELLOW)
    islet(78, 262, 1.25)
    fish(100, 288, 0.8, ORANGE, 1)
    boat(560, 92, 0.8, BLUE, CORAL)
    islet(562, 184, 1.35)
    fish(548, 226, 0.95, PINK, -1)
    fish(577, 246, 0.8, YELLOW, -1)
    boat(556, 286, 1.05, PURPLE, PINK)
    return s.image().convert("RGB")


def bakery(level):
    s = Town(20 + level)
    roof, wall = (238, 142, 84), CREAM
    if level == 1:
        s.zoom = (0.8, 50, 96)
        s.grass(50, 89, 44, 6.5)
        s.fill([(24, 60), (76, 60), (76, 40), (24, 40)], (222, 176, 120), 88, dark=(140, 90, 60))
        s.boards([(24, 60), (76, 60), (76, 40), (24, 40)], WOOD, 8, True)
        for x in (24, 76):
            s.fill([(x - 1.7, 88), (x + 1.7, 88), (x + 1.7, 38), (x - 1.7, 38)], WOOD, 88)
        for x, y, w, h in ((34, 58, 6.4, 4.2), (66, 58, 6.4, 4.2), (50, 57.4, 7.6, 5)):
            s.loaf(x, y, w, h)
        s.awning(24, 28, 52, 13, RED, WHITE, 7, 5)
        q = [(21, 88), (79, 88), (79, 62), (21, 62)]
        s.fill(q, (232, 176, 110), 86)
        s.boards(q, WOOD, 7, True)
        s.box(18, 60, 64, 4, mix(WOOD, WHITE, 0.3), angle=3)
        s.oval(50, 76, 8.6, 7.6, CREAM)
        s.loaf(50, 76, 6, 3.6)
        s.fill([(80, 92), (92, 92), (94, 82), (78, 82)], (222, 168, 100), 40)  # basket of rolls
        for x in (81.5, 86, 90.5):
            s.loaf(x, 81, 3, 2.4)
        return s.done()
    s.grass(50, 90, 47, 7)
    if level == 4:
        # Two floors, and a tower with a cake for a roof
        s.box(75, 27, 8, 22, (222, 132, 112), angle=86)
        s.bricks([(75, 49), (83, 49), (83, 27), (75, 27)], (222, 132, 112), 6, 2)
        s.box(74, 24, 10, 3.6, STONE, angle=3)
        front, flank = s.walls(34, 88, 42, 40, 14, wall)
        s.eaves(34, 48, 42, 10, 14, wall, roof, 3, 4)
        s.window(45.5, 53.5, 7.5, 8.5, glass=GLOW, box=(PINK, RED))
        s.window(61, 53.5, 7.5, 8.5, glass=GLOW, box=(PINK, RED))
        t = [(12, 88), (36, 88), (36, 36), (12, 36)]
        s.fill(t, (250, 206, 206), 86, relief=0.9)
        s.window(20, 43, 8, 11, glass=GLOW, round_top=True, box=(YELLOW, WHITE))
        s.window(19.5, 66, 9, 13, glass=GLOW, round_top=True)
        cake(s, 24, 36)
        s.awning(39, 69, 34, 7, RED, WHITE, 7)
        s.window(41, 77.5, 7.5, 7, glass=GLOW, bars=False)
        s.loaf(44.8, 82.6, 2.9, 2)
        s.window(65, 77.5, 7.5, 7, glass=GLOW, bars=False)
        s.loaf(68.8, 82.6, 2.9, 2)
        s.door(56.5, 88, 9, 12.5, (108, 164, 150))
        s.bunting(36, 41, 90, 45, 7, (PINK, YELLOW, SKY, WHITE), 9)
        for x, c in ((9, SKY), (87, PINK)):
            cafe(s, x, 92, c, 0.82)
        return s.done()
    big = level == 3
    x0, wide, tall = (15, 54, 35) if big else (27, 37, 30)
    s.box(70, 22, 8.5, 32, (222, 132, 112), angle=86)
    s.bricks([(70, 54), (78.5, 54), (78.5, 22), (70, 22)], (222, 132, 112), 8, 2)
    s.box(68.8, 19, 11, 3.8, STONE, angle=3)
    s.walls(x0, 88, wide, tall, 13, wall)
    s.eaves(x0, 88 - tall, wide, 18 if big else 15, 13, wall, roof, 3, 5)
    for m in (x0 + 16, x0 + 42) if big else (x0 + wide / 2 + 2,):  # attic windows
        s.fill([(m - 7, 86 - tall), (m + 7, 86 - tall), (m + 7, 78 - tall), (m, 70.5 - tall), (m - 7, 78 - tall)], wall, 86, relief=0.5)
        s.window(m - 3, 77.6 - tall, 6, 6.6, glass=GLOW)
        for a, b in (((m - 9.4, 80.6 - tall), (m, 69 - tall)), ((m + 9.4, 80.6 - tall), (m, 69 - tall))):
            s.fill([a, (a[0], a[1] + 2.4), (b[0], b[1] + 3), b], mix(roof, WHITE, 0.35), 40)
    s.awning(x0 + 1.5, 92 - tall, wide - 3, 8, RED, WHITE, 8 if big else 6)
    pane = 13 if big else 8
    for x in (x0 + 4, x0 + wide - 4 - pane):
        s.window(x, 70, pane, 9.6, glass=GLOW, bars=False, box=(PINK, RED, WHITE) if big else None)
        for i in range(2 if big else 1):
            s.loaf(x + 4 + i * 5.4, 77.6, 2.7, 2.1, ((224, 160, 86), (204, 132, 66))[i])
    s.door(x0 + wide / 2, 88, 10.5, 16, (108, 164, 150))
    if level == 3:
        for x, c in ((13, SKY), (85, PINK)):
            cafe(s, x, 93, c, 1.0)
        s.bunting(x0 - 2, 54, x0 + wide + 14, 50, 6, (YELLOW, PINK, SKY), 9)
    else:
        s.clump(19, 86, 5)
        s.fill([(82, 92), (91, 92), (92.5, 84), (80.5, 84)], (222, 168, 100), 40)
        for x in (83.6, 89):
            s.loaf(x, 83, 3, 2.4)
    return s.done()


def cake(s, x, y):
    """Two layers with icing and a cherry, as wide as the tower it sits on. y is the bottom."""
    for w, h, top, c in ((15.5, 12, y, PINK), (10.5, 10, y - 12, (252, 226, 176))):
        s.fill([(x - w, top), (x + w, top), (x + w * 0.97, top - h), (x - w * 0.97, top - h)], c, 86, relief=0.9)
        n = 6
        drip = []
        for i in range(n):
            a = x - w - 0.8 + (2 * w + 1.6) * i / n
            b = (2 * w + 1.6) / n
            deep = 6.4 if i % 2 else 4.2
            drip += [(a + b * 0.05, top - h + 1.4), (a + b * 0.25, top - h + deep), (a + b * 0.75, top - h + deep)]
        s.fill(curve([(x - w - 1, top - h - 1.6), *drip, (x + w + 1, top - h + 1), (x + w * 0.9, top - h - 2.6), (x - w * 0.9, top - h - 2.6)], steps=5), WHITE, 80, dark=(206, 184, 214))
        for i in range(5):
            s.oval(x - w * 0.8 + w * 0.4 * i, top - 2, 0.8, colour=(RED, YELLOW, SKY)[i % 3], line=2)
    s.oval(x, y - 26, 3.4, colour=RED, relief=1.3)
    s.ink([(x, y - 29), (x + 1.4, y - 31.6)], 0.6, darker(LEAF, 0.7), 240)


def cafe(s, x, y, cloth, k):
    """A round table under a parasol"""
    s.ink([(x, y), (x, y - 27 * k)], 1.1 * k, BARK, 245)
    for i in range(4):
        a, b = x + (-10 + 5 * i) * k, x + (-5 + 5 * i) * k
        s.fill([(x, y - 30 * k), (b, y - 19 * k), ((a + b) / 2, y - 17.8 * k), (a, y - 19 * k)], (cloth, WHITE)[i % 2], 80, line=4)
    s.oval(x, y - 8.4 * k, 7.6 * k, 2.4 * k, WHITE, dark=(190, 180, 206))
    s.fill([(x - 3.4 * k, y - 9 * k), (x - 0.6 * k, y - 9 * k), (x - 0.8 * k, y - 12.4 * k), (x - 3.2 * k, y - 12.4 * k)], PINK, 80, line=3)
    s.loaf(x + 3 * k, y - 10 * k, 2.4 * k, 1.7 * k)
    s.oval(x, y, 4 * k, 1.4 * k, STONE)


# ---- the four houses that were always there ----

def gear_wheel(s, x, y, r, colour, teeth=9):
    pts = []
    for i in range(teeth):
        for t, q in ((-0.3, 0.8), (-0.2, 1.0), (0.2, 1.0), (0.3, 0.8)):
            a = 2 * math.pi * (i + t) / teeth
            pts.append((x + r * q * math.cos(a), y + r * q * math.sin(a)))
    s.fill(pts, colour, pd.away_from(x * s.k, y * s.k, 90), dark=darker(colour, 0.7))
    s.oval(x, y, r * 0.42, colour=CREAM)


def factory():
    s = Town(40)
    s.grass(50, 90, 47, 7)
    brick, roof = (228, 134, 104), (94, 158, 172)
    for x, y in ((17, 14), (31, 22)):
        q = [(x, 56), (x + 9.6, 56), (x + 8.4, y), (x + 1.2, y)]
        s.fill(q, (214, 204, 196), 88)
        s.bricks(q, STONE, 8, 2)
        s.fill([(x + 0.8, y + 7), (x + 8.8, y + 7), (x + 8.6, y + 3), (x + 1, y + 3)], RED, 4)
        s.box(x - 0.2, y - 2.6, 10, 3.6, SLATE, angle=3)
    front, _ = s.walls(11, 88, 68, 34, 11, brick)
    s.bricks(front, brick, 8, 11, 0.8)
    # Saw-tooth roof with a row of skylights
    for i in range(3):
        x = 11 + i * 22.67
        s.fill([(x, 54), (x + 22.67, 54), (x + 22.67, 37)], CREAM, 86, relief=0.4)
        s.fill([(x + 22.67, 37), (x + 22.67, 54), (x + 33.67, 49.4), (x + 33.67, 32.4)], GLASS, 60)
        s.fill([(x - 1.6, 55.4), (x - 1.6, 52.4), (x + 22.67, 34.4), (x + 33.67, 29.8), (x + 33.67, 32.8), (x + 22.67, 38)], roof, -30)
        s.oval(x + 15.6, 48.4, 2.6, colour=GLOW, line=4)
    gear_wheel(s, 45, 67, 14, YELLOW)
    s.fill([(16, 88), (30, 88), (30, 68), (16, 68)], (126, 98, 88), 4)  # rolling door
    s.boards([(16, 88), (30, 88), (30, 68), (16, 68)], (126, 98, 88), 6)
    s.window(63, 62, 11, 9, glass=GLOW)
    s.window(63, 76, 11, 8, glass=GLOW)
    for x, y, w in ((83, 93, 11), (87, 84.6, 8)):  # crates ready to go
        s.box(x - w / 2, y - w * 0.8, w, w * 0.8, WOOD, angle=4)
        s.ink([(x - w / 2, y), (x + w / 2, y - w * 0.8)], 0.7, darker(WOOD, 0.66), 200)
    gear_wheel(s, 10, 90, 5.4, STONE, 8)
    return s.done()


# ---- residents ----

def face(s, x, y, gap, r, blush=PINK):
    """Two shiny eyes and pink cheeks"""
    for sx in (-1, 1):
        s.oval(x + sx * gap, y, r, r * 1.12, (66, 50, 52), line=3)
        s.oval(x + sx * gap - r * 0.3, y - r * 0.4, r * 0.34, colour=(255, 255, 255), line=0)
        s.oval(x + sx * gap * 1.62, y + r * 1.9, r * 1.1, r * 0.7, blush, line=0, solid=0.6)


def bilby():
    s = Town(60)
    fur, pale = (176, 172, 190), (248, 242, 236)
    s.fill(curve([(66, 86), (80, 88), (90, 78), (92, 62), (88, 62), (84, 74), (74, 78)], steps=8), (92, 84, 98), 70)
    s.fill(curve([(89, 68), (93, 58), (91, 50), (87, 58)], steps=6), pale, 86)
    for sx in (-1, 1):
        m = lambda pts: [(50 + sx * x, y) for x, y in pts]
        s.fill(curve(m([(5, 38), (8, 20), (17, 5), (25, 6), (25, 22), (17, 40)])), fur, 90 - sx * 20)
        s.fill(curve(m([(10, 36), (13, 20), (19, 9.6), (22, 14), (20, 26), (15, 37)])), (246, 176, 178), 90 - sx * 20, line=3)
    s.fill(curve([(32, 92), (29, 76), (35, 62), (50, 58), (65, 62), (71, 76), (68, 92), (50, 95)]), fur, 84)
    s.fill(curve([(40, 92), (37, 78), (43, 67), (57, 67), (63, 78), (60, 92), (50, 94)]), pale, 88, line=0)
    s.fill(curve([(50, 28), (66, 34), (71, 46), (64, 57), (56, 62), (50, 66), (44, 62), (36, 57), (29, 46), (34, 34)]), fur, pd.away_from(400, 200))
    s.fill(curve([(50, 46), (57, 52), (57, 61), (50, 66.4), (43, 61), (43, 52)]), pale, 88, line=0)
    face(s, 50, 46, 10.5, 3)
    s.oval(50, 62.6, 2.8, 2.1, (238, 128, 144), line=4)
    for sx in (-1, 1):
        s.ink([(50 + sx * 5, 58), (50 + sx * 17, 56)], 0.36, pd.GRAPHITE, 150)
        s.ink([(50 + sx * 5, 60), (50 + sx * 16, 61)], 0.36, pd.GRAPHITE, 150)
        s.fill(curve([(50 + sx * 17, 70), (50 + sx * 8, 77), (50 + sx * 4, 74.6), (50 + sx * 12, 67)], steps=6), fur, 40)
        s.oval(50 + sx * 10, 93, 7.4, 3.6, pale)
    # A rose to smell
    s.ink([(50, 80), (50, 70.6)], 0.8, darker(LEAF, 0.7), 240)
    s.fill(blob(53, 77, 2.6, 1.3, rot=-0.5), LEAF, 30, line=3)
    s.oval(50, 70, 4, colour=RED)
    s.ink([(48.4, 70.4), (49.6, 68.4), (51.6, 69.4), (50.6, 71.2)], 0.5, darker(RED, 0.6), 200, True)
    return s.done(240, 18)


# ---- decorations: (picture, how wide on the sheet, how high) ----

def flower_pot():
    s = Town(80)
    pot = (232, 134, 88)
    for x, y in ((36, 46), (64, 46), (50, 42), (28, 50), (72, 50)):
        s.clump(x, y, 11, LEAF)
    for x, y, r, c in ((30, 34, 11, YELLOW), (70, 34, 11, PINK), (50, 22, 14, RED), (43, 46, 8, WHITE), (62, 49, 7, PURPLE)):
        s.flower(x, y, r, c, 0, 7)
    s.fill(curve([(25, 62), (75, 62), (70, 82), (65, 95), (50, 96.6), (35, 95), (30, 82)], steps=8), pot, 84, relief=1.2)
    s.fill([(20, 55), (80, 55), (78, 67), (22, 67)], mix(pot, WHITE, 0.18), 4)
    s.ink([(32 + i * 4, 80 + (3 if i % 2 else -1)) for i in range(10)], 1.3, CREAM, 235)
    return s.done(200, 24)


def street_lamp():
    s = Town(81, 60, 128)
    iron = (84, 104, 122)
    s.fill([(27.4, 118), (32.6, 118), (31.8, 40), (28.2, 40)], iron, 88)
    s.fill(curve([(18, 125), (20, 118), (27, 115), (33, 115), (40, 118), (42, 125)], steps=6), iron, 6)
    s.oval(30, 84, 4, 2.2, iron)
    for sx, c in ((-1, PINK), (1, YELLOW)):  # hanging baskets
        s.ink([(30, 52), (30 + sx * 13, 50), (30 + sx * 16, 56)], 1.3, iron, 245, True)
        s.clump(30 + sx * 16, 62, 7.4, LEAF)
        for dx, dy in ((-3.4, 1), (3, 0), (0, 4), (0.4, -3)):
            s.oval(30 + sx * 16 + dx, 62 + dy, 1.9, colour=c, line=3)
    s.fill([(20, 14), (40, 14), (37, 38), (23, 38)], GLOW, 88, light=(255, 252, 214), dark=(244, 182, 78))
    s.ink([(27, 14), (28, 38)], 0.7, iron, 235)
    s.ink([(33, 14), (32, 38)], 0.7, iron, 235)
    s.fill([(21, 37), (39, 37), (37, 42), (23, 42)], iron, 4)
    s.fill(curve([(15, 15), (20, 10), (27, 5), (33, 5), (40, 10), (45, 15), (30, 17)], steps=6), iron, 20)
    s.oval(30, 4.6, 2.4, colour=YELLOW, line=4)
    return s.done(230, 18)


def tulip(s, x, y, colour, tall=7, r=2.6):
    s.ink([(x, y), (x + 0.3, y - tall)], 0.8, darker(LEAF, 0.72), 235)
    s.fill(blob(x + 1.8, y - tall * 0.35, 2.2, 0.9, rot=-0.9), LEAF, 40, line=3)
    s.fill([(x - r, y - tall - r), (x - r * 0.4, y - tall - r * 0.5), (x, y - tall - r * 1.3), (x + r * 0.4, y - tall - r * 0.5), (x + r, y - tall - r), (x + r * 0.8, y - tall + r * 0.6), (x, y - tall + r), (x - r * 0.8, y - tall + r * 0.6)], colour, 86, line=4)


def garden(level):
    s = Town(100 + level)
    if level == 1:
        s.zoom = (0.84, 50, 96)
    s.grass(50, 89, 47, 8)
    if level == 4:  # glasshouse
        frame = (246, 246, 238)
        s.fill([(20, 76), (82, 76), (82, 42), (20, 42)], (190, 228, 226), 60, relief=0.6)
        s.fill([(82, 76), (94, 71), (94, 37), (82, 42)], (150, 200, 206), 60)
        s.fill([(17, 43), (85, 43), (91, 14), (29, 14)], (206, 238, 236), 66, relief=0.8)
        s.fill([(85, 43), (91, 14), (97, 38.5)], (160, 208, 212), 60)
        for x, c in ((26, PINK), (33, YELLOW), (69, PINK), (76, PURPLE)):
            s.clump(x, 70, 4.6, LEAF)
            s.oval(x, 66.5, 2.2, colour=c, line=3)
        for i in range(7):
            u = i / 6
            s.ink([(20 + 62 * u, 76), (20 + 62 * u, 43), (29 + 62 * u, 14)], 1.1, frame, 250)
        for a, b in (((20, 59), (82, 59)), ((23, 28.5), (88, 28.5)), ((17, 43), (85, 43)), ((29, 14), (91, 14)), ((82, 59), (94, 54)), ((20, 76), (82, 76))):
            s.ink([a, b], 1.3, frame, 250)
        s.fill([(44, 78), (58, 78), (58, 52), (51, 46.5), (44, 52)], (214, 240, 236), 70)
        s.ink([(51, 78), (51, 47)], 1.0, frame, 250)
    if level >= 2:  # rose arch
        x = 26 if level > 2 else 50
        arch = curve([(x - 13, 90), (x - 13, 58), (x - 8, 44), (x, 39), (x + 8, 44), (x + 13, 58), (x + 13, 90)], False)
        s.ink(arch, 5.2, darker(LEAF, 0.72), 250)
        s.ink(arch, 3.4, LEAF, 235)
        for i in range(6):
            s.ink([(x - 13 + (i % 2) * 26, 88 - i * 5), (x - 15 + (i % 2) * 30, 86 - i * 5)], 0.6, darker(LEAF, 0.6))
        pts = arch[4:-4:5]
        for i, (a, b) in enumerate(pts):
            s.clump(a + (1.4 if i % 2 else -1.4), b, 3.4, LEAF)
        for i, (a, b) in enumerate(pts):
            s.oval(a, b, 3.1, colour=((236, 92, 132), PINK, WHITE)[i % 3], line=4)
            s.ink([(a - 1, b + 0.4), (a, b - 1), (a + 1.1, b - 0.1)], 0.5, darker(PINK, 0.6), 190, True)
    if level >= 3:  # fountain
        x, y = 71, 88
        s.oval(x, y - 3, 20, 6.4, STONE)
        s.oval(x, y - 4.4, 17, 4.4, (120, 204, 226))
        s.fill([(x - 3, y - 4), (x + 3, y - 4), (x + 2, y - 20), (x - 2, y - 20)], STONE, 88)
        s.oval(x, y - 21, 10.5, 3.4, STONE)
        s.oval(x, y - 22, 8.6, 2.2, (120, 204, 226))
        s.fill([(x - 1.4, y - 21), (x + 1.4, y - 21), (x + 1, y - 29), (x - 1, y - 29)], STONE, 88)
        for w, h in ((14, 6), (8, 11), (4, 14)):
            for sx in (-1, 1):
                s.ink([(x, y - 29), (x + sx * w * 0.35, y - 29 - h * 0.7), (x + sx * w * 0.85, y - 29 - h * 0.2), (x + sx * w, y - 12 if w > 9 else y - 23)], 1.3, (96, 184, 222), 235, True)
    beds = ((26, 92, 19), (74, 92.4, 19)) if level < 3 else ((23, 93, 17), (76, 94, 14))
    for i, (x, y, r) in enumerate(beds):
        s.oval(x, y, r, 3.7, (166, 112, 76))
        n, k = 5, 1.45 if level == 1 else 1.0
        for j in range(n):
            c = ((236, 92, 132), YELLOW, PURPLE, WHITE, PINK)[(j + i * 2) % 5]
            a = x - r * 0.76 + r * 1.52 * j / (n - 1)
            (s.flower(a, y, 3.3 * k, c, (7 + j % 2 * 3) * k, 6, False) if (i + j) % 2 else tulip(s, a, y, c, (8 + j % 2 * 2) * k, 2.7 * k))
        for j in range(6):
            s.oval(x - r + 2 * r * j / 5, y + 2.6 - abs(j - 2.5) * 0.5, 1.8, 1.3, STONE, line=3)
    return s.done()


def duck(s, x, y, k, colour=WHITE):
    s.fill(curve([(x - 7 * k, y - 4 * k), (x - 3 * k, y - 4.6 * k), (x + 1 * k, y - 4 * k), (x + 7 * k, y - 6.4 * k), (x + 6 * k, y - 1 * k), (x + 1 * k, y + 1 * k), (x - 5 * k, y + 0.4 * k)], steps=6), colour, 10)
    s.oval(x - 4.4 * k, y - 8 * k, 3 * k, colour=colour)
    s.fill([(x - 6.8 * k, y - 8.6 * k), (x - 10.4 * k, y - 7.2 * k), (x - 6.6 * k, y - 6.4 * k)], ORANGE, 10, line=3)
    s.oval(x - 5.2 * k, y - 8.7 * k, 0.6 * k, colour=DARK, line=2)
    s.ink([(x, y - 2.6 * k), (x + 3 * k, y - 1.6 * k), (x + 5 * k, y - 3.6 * k)], 0.5 * k, pd.GRAPHITE, 170, True)


def park(level):
    s = Town(110 + level)
    if level == 1:
        s.zoom = (0.86, 50, 96)
    s.grass(50, 87, 47, 9.6)
    roof = (72, 178, 166)
    if level == 4:  # pavilion
        s.oval(50, 70, 27, 5, STONE)
        for x in (28, 42, 58, 72):
            s.fill([(x - 1.7, 70), (x + 1.7, 70), (x + 1.7, 36), (x - 1.7, 36)], WHITE, 88)
        for x in (31, 61):
            s.fill([(x - 0.8, 69), (x + 8, 69), (x + 8, 60), (x - 0.8, 60)], WHITE, 88, solid=0.9, line=3)
            s.boards([(x - 0.8, 69), (x + 8, 69), (x + 8, 60), (x - 0.8, 60)], STONE, 4, True)
        for i in range(4):
            a, b = 21 + i * 14.5, 35.5 + i * 14.5
            s.fill([(50, 12), (b, 36), ((a + b) / 2, 38.6), (a, 36)], (roof, mix(roof, WHITE, 0.55))[i % 2], 80 - (i - 1.5) * 20, relief=0.7)
        s.fill([(46, 16), (54, 16), (52.6, 9), (47.4, 9)], WHITE, 80)
        s.fill([(44, 10), (56, 10), (50, 3)], roof, 80)
        s.oval(50, 3.6, 1.7, colour=YELLOW, line=3)
    if level >= 2:
        s.tree(18, 80, 13, LEAF, 1.05)
        s.tree(83, 79, 12.2, PINE, 1.05)
    s.oval(50, 85, 34 if level < 3 else 37, 8, (228, 212, 170))
    s.oval(50, 85, 31 if level < 3 else 34, 6.4, (112, 194, 224), dark=(56, 132, 188))
    for x, y in ((34, 84), (62, 88), (44, 89)):
        s.ink([(x - 4, y), (x - 1, y - 0.8), (x + 2, y + 0.2), (x + 5, y - 0.6)], 0.7, (255, 255, 255), 220, True)
    if level >= 3:  # bridge
        for g, c in ((0, WOOD), (-9, (240, 236, 224))):
            top = curve([(18, 86 + g), (34, 74 + g), (50, 70 + g), (66, 74 + g), (82, 86 + g)], False)
            low = [(x, y + (4.4 if not g else 2)) for x, y in top]
            if g:
                for x in (22, 32, 41, 50, 59, 68, 78):
                    y = min(top, key=lambda p: abs(p[0] - x))[1]
                    s.fill([(x - 1, y + 11), (x + 1, y + 11), (x + 1, y), (x - 1, y)], c, 88, line=4)
            s.fill(top + low[::-1], c, 10)
        duck(s, 45, 92, 0.86)
        duck(s, 66, 93, 0.62, (252, 220, 110))
    else:
        duck(s, 42, 86, 1.15)
        duck(s, 65, 89, 0.84, (252, 220, 110))
    for x in (12, 15, 18, 85, 88) if level == 1 else (13, 88):  # reeds
        s.ink([(x, 90), (x + 0.6, 76)], 0.8, darker(LEAF, 0.7), 240)
        s.oval(x + 0.6, 75, 1.2, 3.2, BARK, line=3)
    for x, c in ((24, PINK), (79, YELLOW)):
        s.flower(x, 95, 2.4, c, 4, 5, False)
    return s.done()


def envelope(s, x, y, w):
    h = w * 0.68
    s.box(x - w / 2, y - h / 2, w, h, WHITE, angle=20)
    s.ink([(x - w / 2, y - h / 2), (x, y + h * 0.12), (x + w / 2, y - h / 2)], 0.9, SLATE, 230)
    s.oval(x, y + h * 0.12, w * 0.11, colour=(236, 92, 132), line=3)


def parcel(s, x, y, w, h, colour=(226, 186, 128)):
    s.box(x, y - h, w, h, colour, angle=4)
    s.ink([(x + w / 2, y), (x + w / 2, y - h)], 1.0, (92, 148, 206), 225)
    s.ink([(x, y - h * 0.55), (x + w, y - h * 0.55)], 1.0, (92, 148, 206), 225)


def post(level):
    s = Town(120 + level)
    wall, roof = (188, 218, 240), (70, 98, 160)
    if level == 1:
        s.zoom = (0.86, 50, 96)
        s.grass(50, 89, 42, 7)
        s.walls(28, 88, 36, 34, 10, wall)
        s.gable(28, 54, 36, 20, 10, wall, roof)
        envelope(s, 46, 46, 13)
        s.window(33, 62, 15, 10, glass=GLOW, bars=False)
        s.box(31, 73.5, 19, 2.8, WHITE, angle=3)
        s.door(56, 88, 9, 19, (250, 208, 88), False)
        parcel(s, 13, 92, 11, 9)
        parcel(s, 15, 83, 7, 6, (240, 206, 150))
        return s.done()
    s.grass(50, 90, 47, 7)
    if level == 2:
        s.walls(58, 88, 26, 24, 9, (214, 232, 244))  # parcel room
        s.eaves(58, 64, 26, 9, 9, wall, roof, 2, 3)
        s.fill([(62, 88), (81, 88), (81, 70), (62, 70)], (112, 96, 104), 4)
        parcel(s, 63, 88, 9, 8)
        parcel(s, 72.6, 88, 8, 6.4, (240, 206, 150))
        parcel(s, 65, 80, 8, 6, (240, 206, 150))
        s.walls(12, 88, 42, 36, 8, wall)
        s.gable(12, 52, 42, 24, 8, wall, roof)
        envelope(s, 33, 43, 15)
        s.door(24, 88, 11, 21, YELLOW)
        s.window(36, 65, 13, 11, glass=GLOW, box=(WHITE, YELLOW))
    else:
        s.walls(50, 88, 36, 46, 9, (214, 232, 244))
        q = [(49, 43), (87, 43), (96, 39), (58, 39)]  # flat roof: where the balloon lands
        s.fill(q, SLATE, 4)
        for x in (50, 58, 66, 74, 82, 87):
            s.ink([(x, 43), (x, 36.6)], 0.9, WHITE, 250)
        s.ink([(49, 36.6), (88, 36.6)], 1.3, WHITE, 250)
        s.fill([(56, 88), (81, 88), (81, 68), (56, 68)], (112, 96, 104), 4)
        for x, y, w, h, c in ((57, 88, 10, 8, (226, 186, 128)), (68, 88, 11, 7, (240, 206, 150)), (60, 80, 9, 6, (240, 206, 150))):
            parcel(s, x, y, w, h, c)
        for x in (55, 72):
            s.window(x, 49.5, 9.6, 10, glass=GLOW, box=(WHITE, YELLOW))
        s.walls(8, 88, 38, 50, 8, wall)
        s.gable(8, 38, 38, 24, 8, wall, roof)
        envelope(s, 27, 29.6, 14)
        for x in (13, 30.5):
            s.window(x, 47, 10, 10, glass=GLOW, box=(WHITE, YELLOW))
        s.awning(12, 63, 30, 6, roof, WHITE, 6, 1.6)
        s.door(27, 88, 11, 17.5, YELLOW)
        s.ink([(48, 34), (48, 12)], 1.0, BARK, 245)  # wind sock
        s.fill([(48, 12), (48, 18.4), (62, 17), (62, 13.8)], YELLOW, 86)
        s.ink([(53, 12.6), (53, 17.8)], 1.8, WHITE, 230)
    x = 91 if level == 2 else 93  # letter box
    s.fill([(x - 4, 93), (x - 4, 80), (x - 2.6, 77), (x + 2.6, 77), (x + 4, 80), (x + 4, 93)], YELLOW, 88)
    s.ink([(x - 2.2, 82), (x + 2.2, 82)], 1.2, DARK, 240)
    return s.done()


def books(s, x, y, colours, k=1.0):
    """A row of book spines standing on y"""
    for i, c in enumerate(colours):
        h, w = (9 + (i * 5) % 4) * k, 3.4 * k
        s.box(x, y - h, w, h, c, angle=88, line=3)
        s.ink([(x + 0.4, y - h * 0.72), (x + w - 0.4, y - h * 0.72)], 0.6, CREAM, 220)
        x += w


SPINES = ((236, 92, 132), YELLOW, SKY, (112, 178, 130), PURPLE, PINK, (92, 148, 206), CREAM)


def open_book(s, x, y, w):
    for sx in (-1, 1):
        s.fill(curve([(x, y - w * 0.16), (x + sx * w * 0.25, y - w * 0.3), (x + sx * w * 0.5, y - w * 0.2)], False) + curve([(x + sx * w * 0.5, y + w * 0.2), (x + sx * w * 0.25, y + w * 0.1), (x, y + w * 0.24)], False), WHITE, 10 * sx)
        for t in (-0.06, 0.04):
            s.ink([(x + sx * w * 0.08, y + w * t), (x + sx * w * 0.25, y + w * (t - 0.09)), (x + sx * w * 0.42, y + w * (t - 0.04))], 0.5, SLATE, 190, True)


def bookshop(level):
    s = Town(130 + level)
    wall, roof = (188, 158, 220), (104, 82, 164)
    if level == 1:
        s.zoom = (0.84, 50, 96)
        s.grass(50, 90, 42, 6.6)
        for x in (24, 76):
            s.fill([(x - 1.3, 68), (x + 1.3, 68), (x + 1.3, 36), (x - 1.3, 36)], WOOD, 88)
        s.box(24, 40, 52, 25, (150, 120, 180), angle=88)
        books(s, 27, 52, SPINES + SPINES[:5], 1.0)
        s.box(24, 52, 52, 1.8, WOOD, angle=4, line=4)
        books(s, 27, 65, SPINES[3:] + SPINES[:8], 0.95)
        s.awning(24, 27, 52, 10, roof, WHITE, 7, 4)
        s.box(18, 65, 64, 14, wall, angle=4)
        open_book(s, 50, 72, 15)
        s.ink([(82, 68), (93, 62)], 1.8, BARK, 250)
        for x in (32, 68):
            s.oval(x, 84, 8.6, colour=WOOD)
            s.oval(x, 84, 5.8, colour=(250, 236, 206), line=4)
            for a in range(6):
                s.ink([(x, 84), (x + 6 * math.cos(a * 1.047), 84 + 6 * math.sin(a * 1.047))], 0.9, BARK, 240)
            s.oval(x, 84, 1.8, colour=YELLOW, line=3)
        return s.done()
    s.grass(50, 90, 47, 7)
    x0, wide = {2: (27, 40), 3: (15, 58), 4: (10, 47)}[level]
    if level == 4:  # story tower
        s.fill([(60, 88), (90, 88), (88, 32), (62, 32)], (206, 182, 232), 88, relief=1.2)
        s.fill([(56, 34), (94, 34), (75, 3)], roof, 78, relief=1.1)
        s.tiles([(57, 33.4), (93, 33.4), (77, 5), (73, 5)], roof, 6, 7)
        s.flag(75, 8, YELLOW, 7, 8)
        for y in (46, 64):
            s.oval(75, y, 6.8, colour=WHITE)
            s.oval(75, y, 5.2, colour=GLOW, line=4)
            s.ink([(70, y), (80, y)], 0.8, WHITE, 250)
            s.ink([(75, y - 5), (75, y + 5)], 0.8, WHITE, 250)
        s.flowerbox(68, 72.6, 14, (PINK, YELLOW))
    if level == 2:
        s.zoom = (0.9, 50, 90)
    s.walls(x0, 88, wide, 34, 11, wall)
    s.eaves(x0, 54, wide, 17, 11, wall, roof, 3, 5)
    m = x0 + wide / 2 + 2
    open_book(s, m, 44, 24 if level > 2 else 20)
    pane = 10.4 if level == 2 else 13.6 if level == 4 else 14
    for x in (x0 + 3.4, x0 + wide - 3.4 - pane):
        s.window(x, 62, pane, 13, glass=GLOW, bars=False, frame=WHITE)
        books(s, x + 0.5, 75, SPINES[int(x) % 3:][:3 if level == 2 else 4], 0.88)
    s.door(x0 + wide / 2, 88, 9.6, 21, (72, 158, 150))
    if level >= 3:  # porch
        for x in (x0 - 2, x0 + wide + 2):
            s.fill([(x - 1.5, 90), (x + 1.5, 90), (x + 1.5, 60), (x - 1.5, 60)], WHITE, 88)
        s.fill([(x0 - 6, 61), (x0 + wide + 6, 61), (x0 + wide + 1, 53), (x0 - 1, 53)], mix(roof, WHITE, 0.25), 80)
        s.tiles([(x0 - 6, 61), (x0 + wide + 6, 61), (x0 + wide + 1, 53), (x0 - 1, 53)], mix(roof, WHITE, 0.25), 2, 11)
        s.fill([(x0 - 6, 91), (x0 + wide + 6, 91), (x0 + wide + 4, 87), (x0 - 4, 87)], WOOD, 4)
        for x, c in ((x0 + 9, PINK), (x0 + wide - 9, YELLOW)):  # reading chairs
            s.fill(curve([(x - 6, 90), (x - 6.4, 80), (x - 3, 74), (x + 3, 74), (x + 6.4, 80), (x + 6, 90)], steps=6), c, 80)
            s.oval(x, 86, 4.8, 2.6, mix(c, WHITE, 0.4))
        for i in range(5):
            s.oval(x0 + 4 + (wide - 8) * i / 4, 63.4, 1.5, colour=GLOW, line=3)
    else:
        s.clump(14, 87, 5, LEAF)
        books(s, 80, 92, SPINES[:3], 0.7)
    return s.done()


def swing(s, x, y, k):
    for sx in (-1, 1):
        for d in (-7, 7):
            s.fill([(x + sx * 20 * k + (d - 1.4) * k, y), (x + sx * 20 * k + (d + 1.4) * k, y), (x + sx * 20 * k + 1.1 * k, y - 45 * k), (x + sx * 20 * k - 1.1 * k, y - 45 * k)], (92, 148, 206), 86)
    s.fill([(x - 24 * k, y - 43.4 * k), (x + 24 * k, y - 43.4 * k), (x + 24 * k, y - 47 * k), (x - 24 * k, y - 47 * k)], (92, 148, 206), 4)
    for a, c, lean in ((-8.6, YELLOW, 0), (8.6, (112, 190, 120), 5)):
        for b in (-3.6, 3.6):
            s.ink([(x + (a + b) * k, y - 43 * k), (x + (a + b + lean) * k, y - (13 + abs(lean) * 0.5) * k)], 0.8 * k, SLATE, 250)
        s.fill([(x + (a - 5.2 + lean) * k, y - (14.4 + abs(lean)) * k + 2 * k), (x + (a + 5.2 + lean) * k, y - (14.4 + abs(lean) * 0.2) * k), (x + (a + 5.2 + lean) * k, y - 11 * k), (x + (a - 5.2 + lean) * k, y - 11 * k)], c, 4)


def slide(s, x, y, k):
    """Tower with a roof on the left, the slide comes down to the right"""
    for a in (-9, 5):
        s.fill([(x + a * k, y), (x + (a + 3) * k, y), (x + (a + 3) * k, y - 44 * k), (x + a * k, y - 44 * k)], WOOD, 88)
    for i in range(5):
        s.box(x - 7 * k, y - (8 + i * 6) * k, 13 * k, 1.8 * k, WOOD, angle=3, line=4)
    s.box(x - 11 * k, y - 34 * k, 21 * k, 4 * k, (112, 190, 120), angle=3)
    s.fill([(x - 13 * k, y - 46 * k), (x + 12 * k, y - 46 * k), (x - 0.5 * k, y - 62 * k)], (72, 178, 190), 70)
    top = curve([(x + 7 * k, y - 38 * k), (x + 16 * k, y - 34 * k), (x + 26 * k, y - 18 * k), (x + 36 * k, y - 6 * k), (x + 47 * k, y - 4 * k)], False, 8)
    s.fill(top + [(a, b + 5.4 * k) for a, b in top][::-1], YELLOW, 40, dark=(214, 150, 40))


def net(s, x, y, w, h):
    rope = (92, 148, 206)
    s.ink([(x, y), (x, y - h)], 1.8, BARK, 250)
    for a in (-1, -0.5, 0.05, 0.55, 1):
        s.ink([(x + w * a, y + 3 * (1 - a * a)), (x, y - h)], 1.0, rope, 250)
    for t in (0.18, 0.38, 0.58, 0.78):
        s.ink([(x + w * a * (1 - t), y - h * t + 3 * (1 - a * a) * (1 - t)) for a in (-1, -0.5, 0.05, 0.55, 1)], 1.0, (236, 92, 132), 250)
    s.oval(x, y - h, 2.6, colour=YELLOW)


def carousel(s, x, y, k):
    s.oval(x, y, 27 * k, 6 * k, (236, 122, 160))
    s.oval(x, y - 2.4 * k, 25 * k, 5 * k, CREAM)
    s.fill([(x - 5 * k, y - 4 * k), (x + 5 * k, y - 4 * k), (x + 5 * k, y - 36 * k), (x - 5 * k, y - 36 * k)], (250, 206, 216), 88)
    for a, up, c in ((-17, 0, WHITE), (17, 3, (150, 208, 236)), (0, -3, YELLOW)):
        hx, hy = x + a * k, y - (13 + up) * k
        s.ink([(hx, y - 4 * k), (hx, y - 36 * k)], 1.2 * k, (232, 180, 70), 250)
        s.fill(curve([(hx - 6 * k, hy + 1 * k), (hx - 4 * k, hy - 3 * k), (hx + 2 * k, hy - 3 * k), (hx + 4.4 * k, hy - 9 * k), (hx + 9 * k, hy - 6 * k), (hx + 6 * k, hy - 4 * k), (hx + 5 * k, hy + 2 * k), (hx, hy + 3 * k)], steps=6), c, 40)
        for b in (-4, 3.4):
            s.ink([(hx + b * k, hy + 2 * k), (hx + (b - 1.4) * k, hy + 6.6 * k)], 1.3 * k, mix(c, DARK, 0.35), 250)
    n = 7
    for i in range(n):
        a, b = x + (-29 + 58 * i / n) * k, x + (-29 + 58 * (i + 1) / n) * k
        s.fill([(x, y - 58 * k), (b, y - 38 * k), ((a + b) / 2, y - 34 * k), (a, y - 38 * k)], ((236, 122, 160), WHITE)[i % 2], 80 - (i - 3) * 14, relief=0.7)
        s.oval((a + b) / 2, y - 37.6 * k, 1.5 * k, colour=YELLOW, line=3)
    s.flag(x, y - 57 * k, (72, 178, 190), 8 * k, 9 * k)


def playground(level):
    s = Town(140 + level)
    if level == 1:
        s.zoom = (0.92, 50, 96)
    s.grass(50, 90, 47, 7.4)
    s.oval(50, 90, 41, 5.4, SAND)
    if level == 1:
        swing(s, 50, 91, 1.12)
    elif level == 2:
        slide(s, 47, 90, 1.0)
        swing(s, 27, 92, 0.78)
    elif level == 3:
        net(s, 27, 84, 22, 62)
        slide(s, 54, 88, 0.88)
        swing(s, 26, 93, 0.7)
    else:
        net(s, 20, 80, 16, 60)
        carousel(s, 64, 82, 1.1)
        swing(s, 21, 93, 0.64)
        slide(s, 50, 94, 0.62)
    s.oval(88, 92, 3.4, colour=(236, 92, 132))
    s.ink([(85.4, 91), (88, 92.6), (91, 91)], 0.8, WHITE, 240, True)
    return s.done()


def big_tree(s, x, y, w, top, crown, leaf):
    """Trunk with roots; crown: (x, y, r) of each ball of leaves behind the hut"""
    s.fill(curve([(x - w * 1.5, y), (x - w * 0.6, y - 8), (x - w * 0.5, top), (x + w * 0.5, top), (x + w * 0.6, y - 8), (x + w * 1.6, y), (x + w * 0.4, y - 1.6), (x - w * 0.5, y - 1)]), BARK, 88)
    for cx, cy, r in crown:
        s.clump(cx, cy, r, leaf)


def hut(s, x, y, w, h, roof, straw=True):
    s.box(x - w / 2, y - h, w, h, WOOD, angle=88)
    s.boards([(x - w / 2, y), (x + w / 2, y), (x + w / 2, y - h), (x - w / 2, y - h)], WOOD, 6, True)
    q = [(x - w / 2 - 4, y - h + 2.4), (x + w / 2 + 4, y - h + 2.4), (x + w * 0.16, y - h - w * 0.52), (x - w * 0.16, y - h - w * 0.52)]
    s.fill(q, roof, 80, relief=1.1)
    for i in range(1, 9):
        s.ink([s.on(q, i / 9, 0.05), s.on(q, i / 9, 0.92)], 0.45, darker(roof, 0.66), 170)
    s.door(x - w * 0.2, y, w * 0.26, h * 0.74, (72, 158, 150), False)
    s.window(x + w * 0.12, y - h * 0.72, w * 0.22, h * 0.4, glass=GLOW)


def deck(s, x0, x1, y):
    s.fill([(x0, y + 4), (x1, y + 4), (x1, y), (x0, y)], WOOD, 4)
    n = max(3, round((x1 - x0) / 7))
    for i in range(n + 1):
        x = x0 + 1 + (x1 - x0 - 2) * i / n
        s.ink([(x, y), (x, y - 8)], 1.2, darker(WOOD, 0.8), 250)
    s.ink([(x0, y - 8), (x1, y - 8)], 1.6, darker(WOOD, 0.8), 250)


def ladder(s, x, y0, y1, w=6):
    for a in (-w / 2, w / 2):
        s.ink([(x + a, y0), (x + a, y1)], 1.3, darker(WOOD, 0.74), 250)
    y = y0 - 3
    while y > y1 + 1:
        s.ink([(x - w / 2, y), (x + w / 2, y)], 1.2, darker(WOOD, 0.74), 250)
        y -= 4.4


STRAW = (244, 212, 122)


def treehouse(level):
    s = Town(150 + level)
    if level == 1:
        s.zoom = (0.82, 50, 96)
        s.grass(50, 90, 40, 6.6)
        big_tree(s, 50, 91, 8, 50, ((28, 42, 15), (72, 42, 15), (50, 28, 18)), LEAF)
        deck(s, 28, 72, 58)
        ladder(s, 60, 91, 60)
        s.flag(50, 58, YELLOW, 18, 13)
        s.oval(36, 53, 3.4, colour=(236, 92, 132))
        return s.done()
    s.grass(50, 90, 47, 7)
    if level == 2:
        big_tree(s, 50, 91, 10, 50, ((22, 44, 16.4), (78, 44, 16.4), (32, 24, 17), (68, 24, 17), (50, 16, 13)), LEAF)
        deck(s, 22, 78, 62)
        hut(s, 50, 62, 32, 20, STRAW)
        deck(s, 22, 78, 62)
        ladder(s, 68, 91, 64)
        s.ink([(29, 66), (29, 80)], 0.9, WOOD, 250)
        s.oval(29, 83, 4.4, colour=SLATE)
        s.oval(29, 83, 2, colour=GRASS, line=4)
        return s.done()
    big_tree(s, 28, 91, 9, 50, ((15, 46, 11), (44, 44, 11), (17, 26, 13), (40, 24, 13), (27, 14, 11)), LEAF)
    if level == 3:
        big_tree(s, 78, 91, 6.4, 58, ((67, 54, 9), (87, 53, 9), (78, 42, 12)), MOSS)
        deck(s, 8, 49, 62)
        hut(s, 28, 62, 26, 18, STRAW)
        deck(s, 8, 49, 62)
        ladder(s, 42, 91, 64)
        deck(s, 65, 91, 72)
        ladder(s, 86, 91, 74, 5)
        return s.done()
    big_tree(s, 76, 91, 8.4, 46, ((62, 42, 10), (87, 42, 10), (65, 25, 12), (84, 24, 12), (76, 13, 11)), MOSS)
    rope = curve([(46, 64), (54, 70), (62, 64)], False)
    s.ink([(x, y - 9) for x, y in rope], 1.0, BARK, 250)
    s.ink(rope, 3.2, darker(WOOD, 0.8), 250)
    for x, y in rope[2::5]:
        s.ink([(x, y), (x, y - 9)], 0.8, BARK, 250)
    for x, c in ((26, STRAW), (77, (92, 188, 190))):
        deck(s, x - 19, x + 19, 62)
        hut(s, x, 62, 25, 18, c)
        deck(s, x - 19, x + 19, 62)
    ladder(s, 39, 91, 64)
    slide_pts = curve([(90, 64), (95, 76), (90, 86), (80, 92)], False)
    s.band(slide_pts, 4.4, YELLOW)
    s.bunting(8, 74, 60, 80, 6, (PINK, YELLOW, SKY), 7)
    for x, y in ((7, 38), (48, 30), (56, 52), (96, 34), (70, 30)):
        s.ink([(x, y - 5), (x, y)], 0.6, BARK, 240)
        s.oval(x, y + 2, 2.2, 2.8, (255, 190, 90), line=4)
    return s.done()


def bandstand(level):
    s = Town(160 + level)
    rose, lilac = (232, 112, 156), (190, 168, 226)
    if level == 1:
        s.zoom = (0.86, 50, 96)
    s.grass(50, 90, 47, 7)
    if level == 3:  # shell of light behind the stage
        for r, c in ((46, lilac), (40, WHITE), (36.5, (92, 84, 156))):
            s.fill([(50 - r, 86), *[(50 - r * math.cos(a), 52 - r * 1.05 * math.sin(a)) for a in [math.pi * i / 24 for i in range(25)]], (50 + r, 86)], c, pd.away_from(400, 420, 90))
        for i in range(11):
            a = math.pi * i / 10
            s.oval(50 - 43 * math.cos(a), 52 - 45 * math.sin(a), 2.1, colour=(GLOW, PINK)[i % 2], line=4)
        for x, y in ((20, 50), (80, 48), (30, 30), (72, 30)):
            s.fill(pd.star(x * 8, y * 8, 22) and [(a / 8, b / 8) for a, b in pd.star(x * 8, y * 8, 22)], YELLOW, 50, line=3)
    if level >= 2:
        posts = (24, 41, 59, 76)
        for x in posts:
            s.fill([(x - 1.7, 78), (x + 1.7, 78), (x + 1.7, 42), (x - 1.7, 42)], WHITE, 88)
        n = 6
        for i in range(n):
            f = lambda t: 50 + 36 * math.sin((t / n - 0.5) * math.pi)
            a, b = f(i), f(i + 1)
            s.fill(curve([(50, 17), ((50 + b) / 2 + (b - 50) * 0.22, 27), (b, 42)], False, 6) + [((a + b) / 2, 45)] + curve([(a, 42), ((50 + a) / 2 + (a - 50) * 0.22, 27), (50, 17)], False, 6), (rose, WHITE)[i % 2], 70 + (2.5 - i) * 16, relief=0.6)
        s.oval(50, 16, 3, colour=YELLOW)
    if level == 3:
        s.bunting(24, 47, 76, 47, 7, (YELLOW, SKY, PINK), 8)
    s.fill([(12, 90), (88, 90), (86, 79), (14, 79)], (150, 112, 170) if level > 1 else WOOD, 4)
    s.fill([(9, 80), (91, 80), (84, 73), (16, 73)], (240, 208, 154), 4)
    for i in range(1, 8):
        s.ink([(9 + 82 * i / 8, 80), (16 + 68 * i / 8, 73)], 0.45, darker(WOOD, 0.7), 180)
    s.box(41, 84, 18, 4, STONE, angle=3)
    s.box(38, 88, 24, 5, STONE, angle=3)
    # Drum, guitar, music stand
    s.fill([(60, 75), (78, 75), (77, 63), (61, 63)], (92, 148, 206), 88)
    s.oval(69, 63, 9, 2.8, CREAM)
    s.ink([(61, 65), (65, 74), (69, 65), (73, 74), (77, 65)], 0.8, YELLOW, 245)
    s.ink([(62, 57), (71, 62)], 1.1, BARK, 250)
    s.ink([(78, 56), (69, 62)], 1.1, BARK, 250)
    s.fill([(27.6, 64), (30.4, 64), (33.4, 45), (31, 44.6)], BARK, 84)
    s.fill(curve([(29, 77), (22, 74), (23, 68), (26, 65), (26, 61), (30, 59.6), (33.6, 62), (33, 66), (36, 70), (34, 76)], steps=6), (240, 176, 84), 40)
    s.oval(29, 69, 2.2, colour=DARK, line=3)
    if level == 3:
        for x in (16, 84):
            s.box(x - 5, 62, 10, 18, (84, 84, 110), angle=88)
            s.oval(x, 74, 3.6, colour=STONE, line=4)
            s.oval(x, 66, 2.2, colour=STONE, line=4)
    else:
        s.flower(9, 94, 2.8, PINK, 6, 5, False)
        s.flower(91, 94, 2.8, YELLOW, 6, 5, False)
    return s.done()


def dock(level):
    s = Town(170 + level)
    if level == 1:
        s.zoom = (0.74, 50, 96)
    water = [(3, 84), (12, 77), (32, 74), (56, 75), (80, 74), (96, 80), (97, 90), (84, 96), (54, 97), (22, 96), (5, 92)]
    s.fill(curve(water), (104, 194, 218), 4, dark=(52, 134, 186))
    navy, butter = (62, 88, 150), (252, 222, 130)
    if level == 4:  # sailing ship behind the pier
        s.ink([(66, 70), (66, 5)], 1.8, BARK, 250)
        s.fill(curve([(64, 9), (52, 26), (46, 52)], False) + [(64, 54)], WHITE, 70, relief=1.2)
        s.fill([(64, 9), (59.4, 16), (64, 18)], (72, 178, 190), 70, line=4)
        s.ink([(51, 34), (64, 37)], 2.6, (72, 178, 190), 240)
        s.ink([(48, 44), (64, 46)], 2.6, (72, 178, 190), 240)
        s.fill([(68, 11), *curve([(68, 11), (84, 30), (93, 54)], False), (68, 54)], (150, 212, 220), 110, relief=1.2)
        s.flag(66, 8, YELLOW, 5, 9)
        s.fill(curve([(36, 60), (50, 63), (74, 63), (97, 57)], False) + curve([(93, 70), (84, 81), (50, 81), (41, 74)], False), navy, 6, relief=1.1)
        s.ink(curve([(38, 65), (54, 68), (76, 68), (95, 62)], False), 1.8, WHITE, 245)
        for x in (56, 66, 76):
            s.oval(x, 73, 2, colour=GLOW, line=4)
    if level >= 3:  # hut on stilts
        x = 8 if level == 3 else 5
        for a in (4, 20, 32):
            s.fill([(x + a - 1.3, 88), (x + a + 1.3, 88), (x + a + 1.3, 66), (x + a - 1.3, 66)], BARK, 88)
        s.walls(x, 69, 32, 26, 8, butter)
        s.eaves(x, 43, 32, 14, 8, butter, navy, 3, 4)
        s.door(x + 9, 69, 8.6, 18, (72, 178, 190), False)
        s.window(x + 19, 51, 8.6, 8, glass=GLASS, box=(PINK, WHITE))
    pier = [(2, 78), (60, 78), (56, 70), (6, 70)]
    for x in (8, 24, 40, 55):
        s.fill([(x - 1.8, 93), (x + 1.8, 93), (x + 1.8, 72), (x - 1.8, 72)], BARK, 88)
    s.fill(pier, WOOD, 86)
    s.boards(pier, WOOD, 9, True)
    s.box(2, 77.6, 58, 2.8, darker(WOOD, 0.86), angle=3)
    for x in (6, 57):
        s.fill([(x - 2, 78), (x + 2, 78), (x + 2, 62), (x - 2, 62)], WOOD, 88)
        s.ink([(x - 2, 65.4), (x + 2, 65.4)], 1.6, WHITE, 245)
    if level == 1:
        s.fill([(24, 72), (36, 72), (38, 62), (22, 62)], (72, 178, 190), 86)  # bucket with fish
        s.ink(curve([(22, 62), (30, 52), (38, 62)], False), 0.9, SLATE, 250)
        s.fill(curve([(27, 62), (26, 56), (29, 53), (32, 57), (31, 62)], steps=6), SKY, 80, line=4)
    if level == 2:  # lamp and lifebuoy
        s.fill([(28.8, 78), (31.2, 78), (31.2, 46), (28.8, 46)], WHITE, 88)
        s.oval(30, 42, 4.4, colour=GLOW)
        s.fill([(24.6, 40), (35.4, 40), (30, 33)], navy, 80)
        s.oval(30, 62, 6.4, colour=(236, 92, 132))
        s.oval(30, 62, 2.8, colour=WHITE, line=4)
        s.box(10, 64, 9, 9, WOOD, angle=88)
    if level >= 2:  # rowing boat
        s.fill(curve([(52, 82), (66, 85), (82, 85), (96, 80)], False) + curve([(92, 90), (84, 94), (64, 94), (56, 90)], False), (112, 190, 130), 5, relief=1.1)
        s.fill(curve([(52, 82), (66, 85), (82, 85), (96, 80), (82, 82), (66, 82)]), WOOD, 4)
        s.ink([(62, 90), (84, 74)], 1.4, darker(WOOD, 0.7), 250)
        s.oval(60.6, 91.4, 3.2, 1.7, WOOD, line=4)
    for x, y in ((14, 92), (40, 95), (72, 96.4)):
        s.ink([(x - 6, y), (x - 2, y - 1), (x + 2, y + 0.2), (x + 6, y - 0.8)], 0.8, (255, 255, 255), 230, True)
    return s.done()


def clock_face(s, x, y, r):
    s.oval(x, y, r + 1.8, colour=(236, 184, 76))
    s.oval(x, y, r, colour=WHITE)
    for i in range(12):
        a = math.pi * i / 6
        s.ink([(x + r * 0.78 * math.cos(a), y + r * 0.78 * math.sin(a)), (x + r * 0.9 * math.cos(a), y + r * 0.9 * math.sin(a))], 0.8, DARK, 250)
    s.ink([(x, y), (x, y - r * 0.66)], 1.2, DARK, 250)
    s.ink([(x, y), (x + r * 0.46, y + r * 0.2)], 1.4, DARK, 250)
    s.oval(x, y, 1, colour=(236, 184, 76), line=3)


def clock(level):
    s = Town(180 + level)
    stone, green = (216, 212, 200), (96, 132, 122)
    s.grass(50, 90, 40 if level < 4 else 47, 7)
    if level == 1:
        s.box(20, 82, 60, 8, stone, angle=4)
        q = [(27, 82), (73, 82), (73, 58), (27, 58)]
        s.fill(q, stone, 86)
        s.bricks(q, stone, 4, 6)
        for x, w in ((27, 14), (55, 11)):
            s.box(x, 53, w, 5.4, stone, angle=4)
        s.fill([(43, 82), (57, 82), (57, 71), (54, 66), (50, 64.6), (46, 66), (43, 71)], (120, 104, 104), 88)
        s.ink([(78, 90), (78, 40)], 1.6, WOOD, 250)  # the crane that will lift the stones
        s.ink([(80, 41), (54, 41)], 1.6, WOOD, 250)
        s.ink([(58, 41), (58, 46)], 0.7, BARK, 245)
        s.box(53, 45.6, 10, 5.6, stone, angle=4)
        return s.done()
    if level == 4:
        for x in (17, 83):  # side turrets
            q = [(x - 9, 89), (x + 9, 89), (x + 9, 62), (x - 9, 62)]
            s.fill(q, stone, 88)
            s.bricks(q, stone, 5, 3)
            s.fill([(x - 11.6, 63), (x + 11.6, 63), (x, 42)], (250, 206, 84), 80)
            s.tiles([(x - 11, 62.6), (x + 11, 62.6), (x + 1, 44), (x - 1, 44)], (250, 206, 84), 4, 5)
            s.window(x - 3, 68, 6, 9, glass=GLOW, round_top=True)
            s.flag(x, 44, SKY, 8, 8)
    top = {2: 40, 3: 32, 4: 32}[level]
    s.box(28, 80, 44, 9.6, stone, angle=4)
    q = [(33, 81), (67, 81), (66, top), (34, top)]
    s.fill(q, (240, 236, 222), 88, relief=0.9)
    for x in (33, 62.4):
        for i in range(int((80 - top) / 6)):
            s.box(x, 75 - i * 6 - (0 if i % 2 else 0), 4.6 if i % 2 else 3.2, 4.6, stone, angle=4, line=3)
    s.door(50, 88.6, 10, 19, (92, 120, 170))
    face_y = top + (15 if level == 2 else 17)
    clock_face(s, 50, face_y, 11.4)
    if level == 2:
        s.fill([(28, 41), (72, 41), (60, 22), (40, 22)], green, 80)
        s.tiles([(28, 41), (72, 41), (60, 22), (40, 22)], green, 4, 8)
        s.oval(50, 21, 2.4, colour=YELLOW)
        return s.done()
    # Belfry
    base = 33
    s.box(30, base - 1, 40, 3.6, stone, angle=4)
    for x in (35, 61):
        s.box(x, base - 17, 4.6, 16, (240, 236, 222), angle=88)
    s.fill(curve([(43, base - 3), (45, base - 10), (47.4, base - 14), (52.6, base - 14), (55, base - 10), (57, base - 3)], False) + [(57, base - 2.4), (43, base - 2.4)], (246, 196, 72), 80, dark=(180, 116, 34))
    s.oval(50, base - 2, 1.8, colour=DARK, line=3)
    if level == 3:
        s.fill([(31, base - 16), (69, base - 16), (50, base - 28)], green, 74)
        s.tiles([(31, base - 16), (69, base - 16), (52, base - 28), (48, base - 28)], green, 3, 8)
    else:
        gold = (252, 206, 78)
        s.fill([(30, base - 16), (70, base - 16), (50, base - 31)], gold, 74, light=(255, 246, 190), dark=(206, 138, 38))
        s.tiles([(30, base - 16), (70, base - 16), (52, base - 31), (48, base - 31)], gold, 3, 8)
    return s.done()


def spark(s, x, y, r, colour=YELLOW):
    s.fill([(a / s.k, b / s.k) for a, b in pd.star(x * s.k, y * s.k, r * s.k)], colour, 50, line=3)


def telescope(s, x, y, k, a=-38):
    """A tube on (x, y) that looks up to the right"""
    ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
    at = lambda u, v: (x + (ux * u - uy * v) * k, y + (uy * u + ux * v) * k)
    for u0, u1, r0, r1, c in ((-16, -6, 3.4, 3.8, (246, 196, 72)), (-7, 10, 5, 5.6, (92, 148, 206)), (9, 24, 6.6, 7.4, (150, 208, 236)), (22, 26, 8.4, 8.6, (246, 196, 72))):
        s.fill([at(u0, -r0), at(u1, -r1), at(u1, r1), at(u0, r0)], c, a, relief=1.2)


def observatory(level):
    s = Town(190 + level)
    night, wall = (72, 84, 156), (226, 222, 244)
    if level == 1:
        s.zoom = (0.9, 50, 96)
        s.fill(curve([(5, 92), (14, 82), (30, 73), (50, 70), (70, 73), (86, 82), (95, 92), (70, 96), (30, 96)]), GRASS, 76, dark=(92, 156, 100))
        for a, b in ((38, 82), (62, 82), (50, 84)):
            s.ink([(50, 58), (a, b)], 2, BARK, 250)
        telescope(s, 50, 55, 1.15)
        s.oval(50, 58, 2.6, colour=YELLOW, line=4)
        for x, y in ((20, 88), (80, 87), (34, 91)):
            s.flower(x, y + 3, 2.6, (WHITE, PINK, YELLOW)[int(x) % 3], 5, 5, False)
        for x in (72, 77, 82):
            s.box(x - 14, 90 - (x - 72) * 0.9, 9, 2.4, STONE, angle=3, line=4)
        return s.done()
    s.fill(curve([(3, 92), (10, 84), (28, 78), (50, 76), (72, 78), (90, 84), (97, 92), (72, 97), (28, 97)]), GRASS, 76, dark=(92, 156, 100))

    def dome(x, y, r, h):
        pts = [(x - r * math.cos(a), y - h * math.sin(a)) for a in [math.pi * i / 24 for i in range(25)]]
        s.fill(pts, night, pd.away_from(x * 8, (y + 10) * 8, 90), dark=(38, 42, 96), light=(150, 164, 224), relief=1.2)
        s.fill(curve([(x + r * 0.02, y), (x + r * 0.06, y - h * 0.6), (x + r * 0.2, y - h * 0.95), (x + r * 0.42, y - h * 0.86), (x + r * 0.52, y - h * 0.5), (x + r * 0.5, y)], False), (40, 40, 78), 80)

    if level == 2:
        s.box(30, 56, 40, 30, wall, angle=88)
        s.box(27, 53, 46, 4.4, WHITE, angle=4)
        dome(50, 53, 21, 23)
        telescope(s, 58, 38, 0.62)
        s.door(50, 86, 11, 20, (246, 196, 72))
        for x in (36, 64):
            s.oval(x, 68, 3.4, colour=GLOW)
        return s.done()
    s.walls(10, 87, 22, 20, 4, wall)
    s.fill([(8, 68), (35, 68), (32, 62), (12, 62)], night, 6)
    s.window(16, 72, 9, 8, glass=GLOW)
    s.box(28, 48, 50, 39, wall, angle=88)
    s.box(24.6, 44.6, 57, 5, WHITE, angle=4)
    dome(53, 45, 27, 30)
    telescope(s, 68, 26, 0.98)
    for x in (34, 63.4):
        s.window(x, 57, 9.4, 13, glass=GLOW, round_top=True)
    s.door(53, 87, 12, 23, (246, 196, 72))
    for x, y in ((38, 33), (45, 24), (34, 40)):
        spark(s, x, y, 2.4)
    if level == 4:  # planets on sticks
        for x, y, r, c, foot in ((15, 50, 7.6, (240, 150, 170), 92), (89, 58, 7, (110, 196, 190), 92), (24, 84, 4.6, (250, 206, 96), 95), (81, 82, 5.4, (180, 150, 220), 95)):
            s.ink([(x, foot), (x, y)], 1.4, BARK, 250)
            s.oval(x, y, r, colour=c, relief=1.4)
            for t in (-0.3, 0.25):
                s.ink([(x - r * 0.9, y + r * t), (x, y + r * (t + 0.16)), (x + r * 0.9, y + r * t)], 0.8, mix(c, WHITE, 0.6), 225, True)
        s.band([(15 + 11.5 * math.cos(a), 50 + 3.4 * math.sin(a) - 2 * math.cos(a)) for a in [math.pi * i / 14 - 0.35 for i in range(18)]], 1.6, (246, 196, 72))
        s.oval(37, 93, 3, colour=SKY)
        s.oval(66, 93.6, 2.6, colour=(236, 92, 132))
    return s.done()


def tower(s, x, y, lamp, w0, w1, bands, teal=(62, 176, 182)):
    """White tower with coloured bands. lamp is the height of the light."""
    top = lamp + 8
    at = lambda t, sx: (x + sx * (w0 + (w1 - w0) * t), y + (top - y) * t)
    s.fill([at(0, -1), at(0, 1), at(1, 1), at(1, -1)], WHITE, 88, relief=1.3, dark=(168, 176, 206))
    n = bands * 2 + 1
    for i in range(1, n, 2):
        a, b = i / n, (i + 1) / n
        s.fill([at(a, -1), at(a, 1), at(b, 1), at(b, -1)], teal, 6, relief=1.2)
    s.box(x - w1 - 4, top - 1.6, 2 * w1 + 8, 3.6, SLATE, angle=3)
    for a in (-1, -0.5, 0, 0.5, 1):
        s.ink([(x + a * (w1 + 3.4), top - 1), (x + a * (w1 + 3.4), top - 6)], 0.8, SLATE, 250)
    s.box(x - w1 * 0.72, lamp - 5.4, w1 * 1.44, 12, (255, 224, 112), angle=88, light=(255, 252, 210), dark=(246, 178, 66))
    s.ink([(x, lamp - 5), (x, lamp + 6)], 0.8, SLATE, 245)
    s.ink([(x - w1 - 3.4, top - 6), (x + w1 + 3.4, top - 6)], 0.9, SLATE, 250)
    s.fill(curve([(x - w1 * 1.05, lamp - 4.4), (x - w1 * 0.7, lamp - 8.6), (x, lamp - 11), (x + w1 * 0.7, lamp - 8.6), (x + w1 * 1.05, lamp - 4.4)], False), teal, 20)
    s.oval(x, lamp - 11, 1.4, colour=YELLOW, line=3)


def lighthouse(level):
    s = Town(200 + level)
    if level < 3:
        s.zoom = ((0.82, 0.9)[level - 1], 50, 96)
    if level == 5:
        s.fill(curve([(3, 90), (20, 83), (50, 82), (80, 83), (97, 90), (80, 97), (20, 97)]), (104, 194, 218), 4, dark=(52, 134, 186))
    rock = (186, 180, 178)
    s.fill([(7, 93), (12, 84), (22, 78), (32, 80), (42, 74), (60, 73), (70, 78), (82, 78), (90, 85), (94, 93), (78, 96), (24, 96)], rock, 64, relief=1.3)
    for pts in (((22, 78), (26, 88), (22, 95)), ((42, 74), (39, 86), (46, 95)), ((70, 78), (66, 88), (72, 95)), ((82, 78), (84, 88))):
        s.ink(pts, 0.8, darker(rock, 0.62), 210)
    s.fill(curve([(30, 80), (42, 74), (60, 73), (72, 78), (56, 80), (40, 81)]), GRASS, 70)
    if level == 1:
        for a, b in (((36, 76), (62, 70)), ((38, 70), (64, 76))):
            s.ink([a, b], 4.6, darker(BARK, 0.8), 250)
            s.ink([a, b], 3, WOOD, 235)
        for k, c, d in ((1.0, (250, 150, 70), (222, 84, 52)), (0.66, (254, 206, 84), (246, 150, 60)), (0.34, (255, 248, 196), (254, 214, 110))):
            s.fill(curve([(50 - 13 * k, 70 - 4 * k), (50 - 12 * k, 70 - 17 * k), (50 - 5 * k, 70 - 25 * k), (50 - 3 * k, 70 - 42 * k), (50 + 6 * k, 70 - 28 * k), (50 + 10 * k, 70 - 30 * k), (50 + 13 * k, 70 - 12 * k), (50 + 8 * k, 70), (50 - 8 * k, 70)], steps=8), c, 88, dark=d, line=None if k == 1 else 0)
        for x in (31, 39, 47, 55, 63, 69):
            s.oval(x, 78 - (x % 3), 3.4, 2.6, STONE)
        return s.done()
    if level == 2:
        tower(s, 50, 78, 41, 13, 9.4, 1)
        s.door(50, 78, 8, 13, (92, 120, 170))
        return s.done()
    if level >= 4:  # keeper's house
        s.walls(61, 84, 26, 21, 7, (252, 236, 196))
        s.eaves(61, 63, 26, 12, 7, (252, 236, 196), (92, 120, 170), 2.6, 4)
        s.window(65, 67.6, 6.4, 7.6, glass=GLOW, box=(PINK, WHITE))
        s.door(80, 84, 7, 14, (236, 122, 160), False)
    if level == 5:  # a second, small harbour light and a jetty
        tower(s, 14, 86, 56, 6.4, 5, 1)
    tower(s, 50 if level < 5 else 47, 80, 13, 14 if level < 5 else 15, 8.6, 3 if level < 5 else 4)
    x = 50 if level < 5 else 47
    s.door(x, 80, 8.4, 14, (92, 120, 170))
    for y in (34, 50):
        s.window(x - 2.4, y, 4.8, 6, glass=GLOW, bars=False, round_top=True)
    if level == 5:
        s.bunting(16, 47, 40, 24, 7, (PINK, YELLOW, SKY), 5)
        s.bunting(55, 24, 92, 52, 8, (YELLOW, PINK, SKY), 7)
        q = [(4, 95), (40, 95), (36, 90), (8, 90)]
        for a in (8, 22, 36):
            s.fill([(a - 1.3, 98), (a + 1.3, 98), (a + 1.3, 92), (a - 1.3, 92)], BARK, 88)
        s.fill(q, WOOD, 86)
        s.boards(q, WOOD, 6, True)
        s.fill(curve([(58, 89), (70, 91.4), (84, 91.4), (95, 88)], False) + curve([(91, 95), (84, 97), (68, 97), (62, 95)], False), (240, 122, 150), 5)
        s.ink([(76, 91), (76, 76)], 1.1, BARK, 250)
        s.fill([(77, 77), (77, 89), (88, 89)], WHITE, 70)
    return s.done()


# ---- the other three old houses ----

def paw(s, x, y, r, colour):
    s.fill(curve([(x - r, y + r * 0.7), (x - r * 0.7, y - r * 0.1), (x, y - r * 0.5), (x + r * 0.7, y - r * 0.1), (x + r, y + r * 0.7), (x, y + r * 0.75)], steps=8), colour, 40)
    for dx, dy in ((-1.05, -0.5), (-0.4, -1.1), (0.4, -1.1), (1.05, -0.5)):
        s.oval(x + dx * r, y + dy * r, r * 0.32, r * 0.42, colour, line=4)


def pets_house():
    s = Town(41)
    roof, wall = (112, 186, 110), (252, 242, 214)
    s.grass(50, 90, 47, 7)
    s.walls(13, 88, 60, 34, 11, wall)
    s.gable(13, 54, 60, 34, 11, wall, roof, 4, 6)
    s.oval(43, 42, 12, colour=(250, 188, 200))
    paw(s, 43, 44, 6, WHITE)
    s.fill([(32, 88), *[(43 - 11 * math.cos(a), 72 - 11 * math.sin(a)) for a in [math.pi * i / 14 for i in range(15)]], (54, 88)], (128, 92, 78), 88)
    s.ink([(32, 88), *[(43 - 11 * math.cos(a), 72 - 11 * math.sin(a)) for a in [math.pi * i / 14 for i in range(15)]], (54, 88)], 2, WOOD, 245)
    s.oval(43, 88.6, 9, 2.4, (240, 150, 170))
    for x in (17.5, 58.6):
        s.window(x, 63, 9.6, 10.4, glass=GLOW, box=(PINK, YELLOW, WHITE))
    s.fill([(78, 93), (94, 93), (92.6, 86), (79.4, 86)], SKY, 5)  # bowl with a bone
    s.ink([(82, 84), (90, 84)], 2.6, WHITE, 250)
    for x in (81, 91):
        for y in (82.8, 85.2):
            s.oval(x, y, 1.7, colour=WHITE, line=3)
    s.oval(9, 91, 4, colour=(240, 122, 150))
    s.ink([(6, 90), (9, 92), (12.6, 90)], 0.8, WHITE, 240, True)
    return s.done()


def stocks_house():
    s = Town(42)
    marble, gold = (244, 242, 236), (248, 204, 88)
    s.grass(50, 90, 47, 7)
    s.box(17, 46, 66, 38, (206, 210, 224), angle=88)
    s.fill([(32, 27), *[(50 - 18 * math.cos(a), 26 - 18 * math.sin(a)) for a in [math.pi * i / 18 for i in range(19)]], (68, 27)], gold, pd.away_from(400, 260, 90), light=(255, 248, 200), dark=(200, 138, 44))
    for a in (-0.5, 0, 0.5):
        s.ink([(50 + a * 34, 26), (50 + a * 22, 12), (50, 8)], 0.6, darker(gold, 0.66), 190, True)
    s.oval(50, 7, 2.2, colour=gold, line=4)
    s.door(50, 84, 14, 30, (92, 120, 170))
    for x in (22, 36, 64, 78):
        s.box(x - 3.6, 49, 7.2, 32, marble, angle=88)
        for a in (-1.2, 1.2):
            s.ink([(x + a, 51), (x + a, 80)], 0.5, (176, 178, 194), 190)
        s.box(x - 5, 46.4, 10, 3.4, marble, angle=4)
        s.box(x - 5, 80, 10, 3.6, marble, angle=4)
    s.box(11, 42.6, 78, 5, marble, angle=4)
    s.fill([(9, 43), (91, 43), (50, 20)], marble, 6)
    s.fill([(20, 40.6), (80, 40.6), (50, 24)], (176, 206, 232), 6, line=4)
    s.oval(50, 34.4, 6, colour=gold, light=(255, 248, 200), dark=(200, 138, 44))
    spark(s, 50, 34.4, 3.6, (255, 244, 196))
    for i, w in enumerate((72, 80, 88)):
        s.box(50 - w / 2, 83.4 + i * 3.4, w, 3.6, STONE, angle=3)
    return s.done()


def contracts_house():
    s = Town(43)
    roof = (250, 208, 88)
    s.grass(50, 90, 47, 7)
    for x in (16, 84):
        s.fill([(x - 3, 92), (x + 3, 92), (x + 3, 34), (x - 3, 34)], WOOD, 88)
    q = [(18, 80), (82, 80), (82, 38), (18, 38)]
    s.fill(q, (222, 184, 132), 40)
    s.box(17, 78, 66, 4.6, WOOD, angle=3)
    for x, y, w, h, c, tilt in ((23, 43, 16, 20, WHITE, 0.6), (43, 42, 15, 14, (196, 230, 190), -0.6), (62, 43, 16, 19, (198, 222, 244), 0.5), (42, 60, 17, 15, (250, 200, 208), 0.5), (24, 66, 14, 10, (252, 232, 160), -0.5), (63, 65, 15, 11, WHITE, -0.4)):
        s.fill([(x + tilt, y + h), (x + w + tilt, y + h - tilt), (x + w - tilt, y - tilt), (x - tilt, y)], c, 30)
        for i in range(int((h - 4) / 3.4)):
            s.ink([(x + 2.4, y + 5 + i * 3.4), (x + w - (3 if i % 2 else 5), y + 5 + i * 3.4)], 0.7, SLATE, 215)
        s.oval(x + w / 2, y + 1.4, 1.5, colour=(236, 92, 132), line=3)
    f = [(6, 38), (94, 38), (82, 14), (18, 14)]
    s.fill(f, roof, 80, relief=0.8)
    s.tiles(f, roof, 5, 11)
    s.ink([(18, 14), (82, 14)], 1.6, darker(roof, 0.7), 245)
    s.oval(50, 26, 9.6, colour=WHITE)  # a tick: jobs done here
    s.ink([(45.4, 26), (49, 30), (55.4, 21.6)], 2.4, (96, 170, 96), 250)
    s.fill([(6, 95), (22, 95), (22, 87), (6, 87)], (92, 148, 206), 5)  # tool box
    s.ink(curve([(10, 87), (14, 82), (18, 87)], False), 1.4, SLATE, 250)
    s.flower(92, 95, 3, PINK, 7, 6)
    return s.done()


# ---- residents ----

def mirror(pts, sx):
    return [(50 + sx * x, y) for x, y in pts]


def body(s, fur, pale, arms=True, wide=1.0, feet=None):
    s.fill(curve([(50 - 18 * wide, 92), (50 - 21 * wide, 76), (50 - 15 * wide, 62), (50, 58), (50 + 15 * wide, 62), (50 + 21 * wide, 76), (50 + 18 * wide, 92), (50, 95)]), fur, 84)
    s.fill(curve([(50 - 10 * wide, 92), (50 - 13 * wide, 78), (50 - 7 * wide, 67), (50 + 7 * wide, 67), (50 + 13 * wide, 78), (50 + 10 * wide, 92), (50, 94)]), pale, 88, line=0)
    for sx in (-1, 1):
        if arms:
            s.fill(curve(mirror([(17 * wide, 69), (19 * wide, 78), (13 * wide, 82), (11 * wide, 76)], sx), steps=6), fur, 70)
        s.oval(50 + sx * 10 * wide, 93, 7.4, 3.6, feet or pale)


def head(s, fur, wide=21.0, top=28.0, chin=61.0):
    m = (top + chin) / 2
    s.fill(curve([(50, top), (50 + wide * 0.72, top + 5), (50 + wide, m + 2), (50 + wide * 0.72, chin - 3), (50, chin), (50 - wide * 0.72, chin - 3), (50 - wide, m + 2), (50 - wide * 0.72, top + 5)]), fur, pd.away_from(400, 200))


def smile(s, x, y, w=4.0):
    s.ink([(x - w, y - 1), (x - w * 0.5, y + 1), (x, y - 0.6), (x + w * 0.5, y + 1), (x + w, y - 1)], 0.8, pd.GRAPHITE, 240, True)


def ears(s, pts, fur, inner=(246, 186, 186)):
    for sx in (-1, 1):
        s.fill(curve(mirror(pts, sx), steps=7), fur, 90 - sx * 20)
        cx, cy = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        s.fill(curve(mirror([(cx + (x - cx) * 0.56, cy + (y - cy) * 0.6) for x, y in pts], sx), steps=7), inner, 90 - sx * 20, line=3)


def wallaby():
    s = Town(61)
    fur, pale = (206, 152, 104), (250, 228, 196)
    s.fill(curve([(64, 88), (80, 93), (92, 86), (96, 74), (92, 72), (86, 82), (70, 80)], steps=8), fur, 20)
    ears(s, [(5, 34), (6, 18), (12, 5), (19, 8), (18, 22), (13, 34)], fur)
    body(s, fur, pale)
    s.fill(curve([(39, 78), (50, 81), (61, 78), (60, 90), (50, 93), (40, 90)]), fur, 84)  # pouch with a leaf
    s.fill(blob(54, 75, 5, 2.4, rot=-1.1), LEAF, 40, line=4)
    s.fill(blob(48, 76, 4, 2, rot=-1.9), LEAF, 40, line=4)
    head(s, fur)
    s.fill(curve([(50, 45), (58, 50), (58, 59), (50, 63), (42, 59), (42, 50)]), pale, 88, line=0)
    face(s, 50, 43, 10.5, 3)
    s.oval(50, 51.5, 3.6, 2.6, (92, 66, 62), line=4)
    smile(s, 50, 57.4)
    return s.done(240, 18)


def possum():
    s = Town(62)
    fur, pale = (170, 160, 156), (248, 240, 230)
    tail = curve([(66, 88), (84, 90), (92, 78), (88, 64), (80, 66)], False)
    s.ink(tail, 6.4, (104, 94, 98), 250)
    s.ink(tail, 4, (140, 128, 130), 220)
    ears(s, [(10, 34), (11, 22), (18, 18), (24, 24), (22, 35)], fur)
    body(s, fur, pale)
    s.fill(curve([(38, 70), (62, 70), (65, 90), (50, 93), (35, 90)], steps=5), (250, 246, 238), 86)  # apron
    s.fill(curve([(44, 80), (47, 75), (50, 77), (53, 75), (56, 80), (50, 86)], steps=6), (240, 122, 150), 50, line=4)
    head(s, fur)
    face(s, 50, 45, 10.5, 3.2)
    s.fill(curve([(50, 48), (57, 53), (55, 60), (50, 62.6), (45, 60), (43, 53)]), pale, 88, line=0)
    s.oval(50, 53, 2.8, 2.1, (238, 128, 144), line=4)
    smile(s, 50, 58.4, 3.4)
    s.fill([(35, 31), (65, 31), (63.6, 22), (36.4, 22)], WHITE, 88)  # baker's hat
    s.fill(curve([(35, 24), (30, 15), (38, 9), (46, 10), (51, 5), (58, 9), (66, 9), (70, 16), (65, 24), (50, 25)], steps=7), WHITE, 60, dark=(196, 192, 214))
    return s.done(240, 18)


def bird(s, feather, pale, wing=None):
    """Round bird: body, belly, two wings, feet"""
    for sx in (-1, 1):
        s.fill(curve(mirror([(4, 92), (12, 92), (13, 96), (3, 96)], sx), steps=5), ORANGE, 10, line=4)
    s.fill(curve([(50, 24), (65, 30), (69, 46), (74, 66), (70, 86), (50, 93), (30, 86), (26, 66), (31, 46), (35, 30)]), feather, 86)
    s.fill(curve([(50, 56), (62, 62), (64, 76), (50, 90), (36, 76), (38, 62)]), pale, 88, line=0)
    for sx in (-1, 1):
        s.fill(curve(mirror([(20, 54), (27, 64), (27, 78), (20, 86), (16, 72)], sx), steps=7), wing or feather, 90 - sx * 14)


def pelican():
    s = Town(63)
    bird(s, WHITE, WHITE, (226, 230, 240))
    face(s, 50, 41, 9.4, 2.8)
    s.fill(curve([(41, 47), (59, 47), (60, 60), (56, 74), (50, 78), (44, 74), (40, 60)], steps=7), (250, 176, 92), 88)
    s.fill(curve([(42, 46), (58, 46), (55, 58), (50, 67), (45, 58)], steps=7), (250, 206, 110), 88)
    s.fill(curve([(33, 30), (36, 18), (50, 14), (64, 18), (67, 30), (50, 27)], steps=7), (70, 98, 160), 10)  # postman's cap
    s.fill(curve([(31, 32), (50, 26), (69, 32), (50, 33.4)], steps=6), (50, 68, 120), 6)
    s.oval(50, 21, 3, colour=YELLOW, line=4)
    s.ink(curve([(30, 58), (40, 74), (60, 84)], False), 1.8, BARK, 245)
    s.fill([(58, 80), (78, 80), (78, 94), (58, 94)], (92, 148, 206), 5)
    envelope(s, 68, 87, 11)
    return s.done(240, 18)


def echidna():
    s = Town(64)
    fur, pale, quill = (170, 126, 92), (240, 210, 170), (112, 84, 74)
    n = 34
    pts = []
    for i in range(n + 1):
        a = math.pi * (0.94 + 1.12 * i / n)
        r = 41 if i % 2 else 31
        pts.append((50 + r * math.cos(a), 59 + r * 1.12 * math.sin(a)))
    s.fill(pts + [(70, 88), (30, 88)], quill, pd.away_from(400, 480), relief=1.2)
    for i in range(1, n, 2):
        a = math.pi * (0.94 + 1.12 * i / n)
        s.ink([(50 + 27 * math.cos(a), 59 + 30 * math.sin(a)), (50 + 38 * math.cos(a), 59 + 43 * math.sin(a))], 1.5, (244, 220, 176), 230)
    body(s, fur, pale)
    head(s, fur, 19, 34, 63)
    face(s, 50, 47, 9.6, 2.8)
    s.fill(curve([(46, 53), (54, 53), (52.4, 64), (50, 66.4), (47.6, 64)], steps=6), (132, 98, 82), 88)
    s.oval(50, 64.6, 1.5, 1.1, DARK, line=2)
    open_book(s, 50, 80, 26)
    return s.done(240, 18)


def numbat():
    s = Town(65)
    fur, pale = (226, 140, 92), (252, 238, 218)
    s.fill(curve([(64, 88), (80, 88), (90, 72), (92, 52), (84, 48), (78, 62), (74, 78)], steps=8), (206, 126, 88), 90)
    for t in ((79, 84, 86, 76), (81, 72, 91, 66), (82, 60, 92, 56)):
        s.ink([(t[0], t[1]), (t[2], t[3])], 1, pale, 200)
    ears(s, [(9, 34), (9, 20), (14, 12), (20, 16), (20, 32)], fur)
    body(s, fur, pale)
    for sx in (-1, 1):
        for y in (70, 77, 84):
            s.ink(mirror([(12.6, y), (19.6, y + 1)], sx), 2, WHITE, 250)
    head(s, fur, 20, 28, 62)
    s.fill(curve([(50, 48), (56, 53), (55, 62), (50, 66), (45, 62), (44, 53)]), pale, 88, line=0)
    for sx in (-1, 1):
        s.ink(curve(mirror([(5, 55), (11, 45), (19, 39)], sx), False), 2.2, (110, 70, 62), 235)
        s.ink(curve(mirror([(7, 58), (13, 50), (20, 45)], sx), False), 1.5, WHITE, 240)
    face(s, 50, 45, 10.5, 2.9)
    s.oval(50, 62, 2.6, 2, (92, 66, 62), line=4)
    s.ink([(50, 64), (51, 69), (54, 71)], 1.3, (238, 110, 130), 245, True)
    return s.done(240, 18)


def cockatoo():
    s = Town(66)
    for a, h in ((-34, 17), (-14, 22), (8, 24), (30, 21), (54, 16)):  # crest
        r = math.radians(a - 90)
        tip = (50 + h * 1.02 * math.cos(r), 28 + h * math.sin(r))
        n = (-math.sin(r), math.cos(r))
        s.fill(curve([(47, 30), ((47 + tip[0]) / 2 + n[0] * 4, (30 + tip[1]) / 2 + n[1] * 4), tip, ((53 + tip[0]) / 2 - n[0] * 4, (30 + tip[1]) / 2 - n[1] * 4), (54, 31)], steps=6), (252, 214, 84), a - 90)
    bird(s, WHITE, (252, 248, 232), (236, 236, 244))
    face(s, 50, 42, 10, 3)
    s.fill(curve([(44, 47), (50, 44.6), (56, 47), (55, 54), (50, 59.6), (45, 54)], steps=7), (96, 92, 108), 88)
    s.ink([(45, 52), (50, 54), (55, 52)], 0.7, (190, 186, 200), 220, True)
    s.band(curve([(35, 60), (50, 66), (65, 60)], False), 3.8, (72, 178, 190))  # scarf of the look-out
    s.fill([(56, 64), (62, 63), (64, 74), (58, 75)], (72, 178, 190), 80)
    return s.done(240, 18)


def lyrebird():
    s = Town(67)
    brown, pale = (166, 122, 90), (226, 194, 156)
    for sx in (-1, 1):  # the tail that looks like a lyre
        plume = curve(mirror([(10, 78), (30, 60), (36, 38), (30, 20), (38, 8), (45, 14)], sx), False)
        s.ink(plume, 7, (120, 84, 66), 250)
        s.ink(plume, 4.6, (222, 160, 108), 240)
        for i in range(8, len(plume) - 6, 9):
            s.ink([plume[i], plume[i + 3]], 4.6, (142, 96, 72), 230)
    for i in range(9):  # fine feathers between the two plumes
        a = -28 + i * 7
        s.ink([(50 + a * 0.3, 70), (50 + a * 0.75, 30), (50 + a * 0.9, 7 + abs(a) * 0.35)], 2.6, (232, 204, 170), 250, True)
        s.ink([(50 + a * 0.3, 70), (50 + a * 0.75, 30), (50 + a * 0.9, 7 + abs(a) * 0.35)], 0.7, (150, 110, 84), 230, True)
    bird(s, brown, pale, (142, 100, 78))
    face(s, 50, 42, 9.6, 2.9)
    s.fill([(45, 47), (55, 47), (50, 57)], (96, 80, 80), 88)
    for x, y in ((87, 52), (14, 60)):  # it sings
        s.ink([(x, y), (x, y - 11), (x + 6, y - 9)], 1.2, (142, 96, 190), 245)
        s.oval(x - 1.8, y, 2.6, 2, (142, 96, 190), line=3)
    return s.done(240, 18)


def penguin():
    s = Town(68)
    blue = (104, 142, 196)
    bird(s, blue, WHITE, (84, 118, 176))
    s.fill(curve([(50, 38), (58, 33), (65, 40), (62, 52), (56, 60), (44, 60), (38, 52), (35, 40), (42, 33)]), WHITE, 88, line=0)
    face(s, 50, 43, 8.6, 3)
    s.fill([(45, 48), (55, 48), (50, 55)], (250, 176, 72), 80)
    s.band(curve([(33, 62), (50, 68), (67, 62)], False), 4.4, (240, 122, 150))
    s.fill([(36, 64), (43, 66), (41, 80), (34, 78)], (240, 122, 150), 84)
    s.fill(curve([(66, 76), (74, 70), (84, 73), (90, 68), (90, 82), (84, 78), (74, 82)], steps=6), (150, 208, 236), 10)  # fish
    s.oval(71.4, 75, 0.9, colour=DARK, line=2)
    return s.done(240, 18)


def gecko():
    s = Town(69)
    skin, pale = (156, 200, 104), (236, 242, 190)
    s.fill(curve([(62, 90), (80, 94), (93, 84), (92, 68), (83, 64), (80, 71), (86, 76), (80, 84), (68, 80)], steps=8), skin, 20)
    body(s, skin, pale, feet=skin)
    for sx in (-1, 1):
        s.oval(50 + sx * 12, 31, 9.6, colour=skin)
    s.fill(curve([(50, 32), (68, 36), (75, 48), (66, 59), (50, 62), (34, 59), (25, 48), (32, 36)]), skin, 10)
    for sx in (-1, 1):
        s.oval(50 + sx * 12, 31, 6.4, colour=(252, 236, 150))
        s.oval(50 + sx * 12, 31, 2.4, 5, (58, 50, 58), line=3)
        s.oval(50 + sx * 12 - 1.2, 28.6, 1.1, colour=WHITE, line=0)
        s.oval(50 + sx * 19, 51, 3, 2, PINK, line=0, solid=0.6)
        s.oval(50 + sx * 2.4, 46, 0.7, colour=DARK, line=0)
    s.ink(curve([(36, 51), (43, 55.6), (50, 57), (57, 55.6), (64, 51)], False), 1.0, pd.GRAPHITE, 240)
    for x, y, r in ((40, 39, 1.8), (61, 41, 2), (50, 37.4, 1.6), (85, 88, 1.8), (90, 77, 1.5)):
        s.oval(x, y, r, colour=(112, 160, 84), line=0)
    return s.done(240, 18)


def glider():
    s = Town(70)
    fur, pale = (166, 172, 190), (248, 244, 238)
    s.fill(curve([(62, 90), (82, 92), (94, 78), (92, 58), (84, 58), (82, 74), (70, 80)], steps=8), (120, 124, 146), 60)
    for sx in (-1, 1):  # the skin it glides with
        s.fill(curve(mirror([(12, 62), (34, 56), (42, 60), (36, 74), (22, 88), (12, 88)], sx), steps=6), (200, 202, 216), 90 - sx * 40)
        s.oval(50 + sx * 41, 59, 3.4, 2.8, PINK, line=4)
    ears(s, [(10, 34), (12, 20), (19, 16), (25, 23), (21, 35)], fur)
    body(s, fur, pale, False)
    head(s, fur)
    s.fill(curve([(50, 47), (58, 52), (56, 59), (50, 61.6), (44, 59), (42, 52)]), pale, 88, line=0)
    s.ink([(50, 29), (50, 46)], 3.4, (84, 84, 104), 235)
    face(s, 50, 45, 10.8, 3.9)
    s.oval(50, 53, 2.6, 2, (238, 128, 144), line=4)
    smile(s, 50, 58, 3)
    spark(s, 50, 76, 6.6)
    return s.done(240, 18)


def turtle():
    s = Town(71)
    skin, shell, pale = (150, 200, 160), (134, 160, 92), (248, 232, 180)
    for sx in (-1, 1):
        s.fill(curve(mirror([(20, 62), (36, 62), (44, 74), (38, 78), (24, 74)], sx), steps=7), skin, 90 - sx * 50)
        s.fill(curve(mirror([(14, 86), (26, 88), (28, 95), (14, 96)], sx), steps=6), skin, 10)
    s.oval(50, 72, 32, 24, shell, relief=1.3)
    for sx in (-1, 1):
        s.ink(mirror([(16, 54), (22, 64), (31, 67)], sx), 1.0, darker(shell, 0.62), 220)
        s.ink(mirror([(22, 64), (21, 78), (26, 87)], sx), 1.0, darker(shell, 0.62), 220)
        s.ink(mirror([(21, 78), (31, 76)], sx), 1.0, darker(shell, 0.62), 220)
    s.oval(50, 76, 17.4, 17, pale)
    for y in (70, 78, 86):
        s.ink([(35, y), (50, y + 1.6), (65, y)], 0.8, (206, 176, 112), 210, True)
    head(s, skin, 20, 24, 59)
    face(s, 50, 41, 10.4, 3.2)
    s.ink(curve([(42, 50), (50, 54.4), (58, 50)], False), 1.0, pd.GRAPHITE, 240)
    for x in (47.6, 52.4):
        s.oval(x, 46, 0.6, colour=DARK, line=0)
    s.flower(66, 28, 5.4, (240, 122, 150), 0, 5)
    return s.done(240, 18)


# ---- decorations ----

def bird_bath():
    s = Town(82)
    s.oval(50, 93, 22, 5, STONE)
    s.fill(curve([(42, 92), (45, 72), (42, 54), (58, 54), (55, 72), (58, 92)], False), STONE, 88)
    s.fill(curve([(10, 42), (90, 42), (76, 56), (50, 61), (24, 56)], steps=8), STONE, 10)
    s.oval(50, 42, 41, 9, STONE)
    s.oval(50, 42, 34, 6, (120, 204, 226), dark=(60, 144, 196))
    for sx, c in ((1, (92, 158, 220)), (-1, (250, 206, 96))):
        x, y = 50 + sx * 17, 36
        s.fill(curve([(x - sx * 10, y - 4), (x, y - 13), (x + sx * 9, y - 10), (x + sx * 11, y - 2), (x, y + 3)], steps=7), c, 30)
        s.oval(x - sx * 5, y - 14, 7, colour=c)
        s.fill([(x - sx * 11, y - 15.4), (x - sx * 16.6, y - 13), (x - sx * 11, y - 11.4)], ORANGE, 10, line=3)
        s.oval(x - sx * 7, y - 15.6, 1.3, colour=DARK, line=0)
    return s.done(200, 24)


def slab(s, pts, colour, angle=4):
    s.fill(pts, colour, angle)


def park_bench():
    s = Town(83, 100, 82)
    iron = (84, 104, 122)
    for x in (16, 84):
        s.fill([(x - 2.4, 77), (x + 2.4, 77), (x + 2.4, 12), (x - 2.4, 12)], iron, 88)
        s.ink([(x - 7, 78), (x + 7, 78)], 2.6, iron, 250)
    for y in (10, 23, 36):
        s.fill([(5, y + 9.4), (95, y + 9.4), (95, y), (5, y)], (222, 160, 96), 3)
    s.fill([(3, 60), (97, 60), (91, 50), (9, 50)], (236, 178, 112), 3)
    s.ink([(6, 55), (94, 55)], 0.7, darker(WOOD, 0.62), 200)
    for x in (28, 72):
        for y in (14.6, 27.6, 40.6):
            s.oval(x, y, 1.3, colour=SLATE, line=2)
    s.fill(curve([(60, 50), (62, 36), (78, 36), (80, 50)], steps=5), (240, 122, 150), 40)  # cushion
    return s.done(210, 24)


def tea_table():
    s = Town(84, 100, 90)
    for sx in (-1, 1):
        for a, y0, y1 in ((42, 82, 28), (27, 82, 52)):
            s.fill([(50 + sx * a - 1.8, y0), (50 + sx * a + 1.8, y0), (50 + sx * a + 1.8, y1), (50 + sx * a - 1.8, y1)], WHITE, 88)
        s.oval(50 + sx * 34.6, 54, 9.6, 4, (150, 208, 236))
    s.fill(curve([(20, 42), (80, 42), (84, 62), (72, 58), (61, 64), (50, 59), (39, 64), (28, 58), (16, 62)], steps=6), PINK, 88, dark=(206, 100, 140))
    s.fill([(47, 84), (53, 84), (53, 62), (47, 62)], WHITE, 88)
    s.oval(50, 85, 13, 3.4, WHITE)
    s.oval(50, 41, 32, 7.4, mix(PINK, WHITE, 0.4))
    s.fill(curve([(40, 38), (38, 28), (44, 21), (56, 21), (62, 28), (60, 38), (50, 40)], steps=7), WHITE, 80, dark=(176, 184, 214))
    s.ink(curve([(62, 26), (69, 27), (61, 35)], False), 2, (150, 160, 200), 250)
    s.ink(curve([(39, 32), (33, 28), (31, 23)], False), 2.8, (150, 160, 200), 250)
    s.oval(50, 19, 2.6, colour=(240, 122, 150), line=4)
    for x in (30, 70):
        s.fill([(x - 4, 40), (x + 4, 40), (x + 5.4, 32), (x - 5.4, 32)], (150, 208, 236), 86)
    return s.done(210, 24)


def two_poles(s, w, h):
    for x in (8, w - 8):
        s.fill([(x - 2.6, h - 4), (x + 2.6, h - 4), (x + 2.2, 8), (x - 2.2, 8)], WOOD, 88)
        s.oval(x, 7, 3.8, colour=YELLOW)
        s.oval(x, h - 4, 7, 2.4, LEAF)


def party_flags():
    s = Town(85, 160, 74, 7)
    two_poles(s, 160, 74)
    rope = [(8 + 144 * t / 30, 12 + 20 * math.sin(math.pi * t / 30)) for t in range(31)]
    s.ink(rope, 1.4, BARK, 250)
    for i in range(7):
        x, y = rope[2 + i * 4 + (1 if i > 2 else 0)]
        c = ((240, 110, 140), YELLOW, SKY, (130, 196, 120), PURPLE)[i % 5]
        s.fill([(x - 8, y), (x + 8, y + 0.4), (x, y + 23)], c, 84)
        s.oval(x, y + 7, 2.4, colour=WHITE, line=0)
    return s.done(280, 18)


def lanterns():
    s = Town(86, 160, 80, 7)
    two_poles(s, 160, 80)
    rope = [(8 + 144 * t / 30, 11 + 14 * math.sin(math.pi * t / 30)) for t in range(31)]
    s.ink(rope, 1.4, BARK, 250)
    for i, c in ((5, (250, 150, 110)), (11, (252, 210, 100)), (18, (240, 140, 180)), (25, (150, 196, 230))):
        x, y = rope[i]
        s.ink([(x, y), (x, y + 6)], 1.0, BARK, 250)
        s.oval(x, y + 20, 13, 14.4, c, light=(255, 250, 210))
        for a in (-0.5, 0.5):
            s.ink(curve([(x + a * 6, y + 6.6), (x + a * 15, y + 20), (x + a * 6, y + 33.4)], False), 0.7, darker(c, 0.7), 190)
        for dy in (6, 34):
            s.box(x - 5, y + dy - 1.4, 10, 3.2, (128, 92, 78), angle=4)
        s.ink([(x, y + 36), (x, y + 43)], 1.4, YELLOW, 250)
    return s.done(280, 18)


def letter_box():
    s = Town(87)
    blue = (92, 148, 206)
    s.box(20, 88, 60, 8, SLATE, angle=4)
    s.fill([(24, 89), (24, 34), *[(50 - 26 * math.cos(a), 34 - 24 * math.sin(a)) for a in [math.pi * i / 16 for i in range(17)]], (76, 34), (76, 89)], blue, 88, relief=1.2)
    s.box(20, 32, 60, 6, mix(blue, WHITE, 0.4), angle=4)
    s.box(34, 44, 32, 6.4, (66, 62, 84), angle=4)
    s.fill([(38, 47), (60, 47), (57, 38), (41, 38)], WHITE, 20)
    s.box(33, 58, 34, 22, WHITE, angle=30)
    s.ink([(33, 58), (50, 71), (67, 58)], 1.2, SLATE, 240)
    s.oval(50, 70, 3.4, colour=(240, 122, 150), line=4)
    return s.done(200, 24)


def book_box():
    s = Town(88)
    s.fill([(46, 96), (54, 96), (54, 62), (46, 62)], WOOD, 88)
    s.tuft(40, 96, 2)
    s.tuft(60, 96, 2)
    s.box(14, 30, 72, 37, PURPLE, angle=88)
    s.box(20, 36, 60, 26, (112, 84, 110), angle=88)
    books(s, 22, 62, SPINES[:5] + SPINES[5:7], 1.75)
    s.fill([(8, 33), (92, 33), (50, 6)], (104, 82, 164), 80)
    s.tiles([(10, 32.4), (90, 32.4), (54, 8), (46, 8)], (104, 82, 164), 4, 8)
    s.fill(curve([(50, 28), (44.6, 23), (46, 19), (50, 21), (54, 19), (55.4, 23)], steps=6), PINK, 40, line=4)
    return s.done(200, 24)


def picnic_rug():
    s = Town(89, 136, 68, 7)
    q = [(4, 62), (132, 62), (114, 10), (22, 10)]
    s.fill(q, WHITE, 4)
    pink = (240, 130, 160)
    for i in range(5):
        a = (i + 0.24) / 5
        s.fill([s.on(q, a, 0), s.on(q, a + 0.1, 0), s.on(q, a + 0.1, 1), s.on(q, a, 1)], pink, 80, line=0, solid=0.72)
    for i in range(3):
        a = (i + 0.24) / 3
        s.fill([s.on(q, 0, a), s.on(q, 1, a), s.on(q, 1, a + 0.17), s.on(q, 0, a + 0.17)], pink, 4, line=0, solid=0.72)
    s.fill([(48, 44), (84, 44), (87, 24), (45, 24)], WOOD, 40)
    s.boards([(48, 44), (84, 44), (87, 24), (45, 24)], WOOD, 4)
    s.fill([(43, 26), (89, 26), (85, 18), (47, 18)], (236, 190, 126), 4)
    s.ink(curve([(49, 22), (66, 6), (83, 22)], False), 2.8, BARK, 250)
    s.oval(104, 36, 9, 5, WHITE)
    s.oval(102, 33, 4.4, colour=(236, 92, 110))
    s.oval(107.6, 34, 3.4, colour=(150, 204, 100))
    s.oval(28, 44, 7, 4, SKY)
    s.loaf(28, 41, 5.6, 3.4)
    return s.done(250, 18)


def sandcastle():
    s = Town(90, 110, 80)
    c = (244, 212, 142)
    s.oval(55, 74, 51, 5, SAND)

    def keep(x, y, w, h):
        s.fill([(x, y), (x + w, y), (x + w - 1, y - h), (x + 1, y - h)], c, 70, dark=(196, 146, 84))
        for i in range(3):
            s.box(x + 0.6 + i * (w - 1.2) / 3 + w * 0.05, y - h - 4.4, w * 0.22, 5, c, angle=70, line=4)

    keep(37, 74, 36, 48)
    keep(10, 75, 26, 34)
    keep(74, 75, 26, 34)
    s.fill([(46, 74), *[(55 - 9 * math.cos(a), 60 - 9 * math.sin(a)) for a in [math.pi * i / 12 for i in range(13)]], (64, 74)], (150, 104, 70), 88)
    for x in (23, 87):
        s.oval(x, 56, 3, 4, (150, 104, 70), line=4)
    s.flag(55, 23, (72, 178, 190), 17, 15)
    s.fill(curve([(48, 42), (55, 34), (62, 42), (59, 46), (51, 46)], steps=6), PINK, pd.away_from(440, 370), line=4)
    for a in (-3, 0, 3):
        s.ink([(55, 46), (55 + a, 37)], 0.6, darker(PINK, 0.66), 210)
    spark(s, 98, 72, 5, (250, 170, 110))
    return s.done(220, 24)


def pinwheel():
    s = Town(91, 100, 120)
    s.fill([(47.6, 116), (52.4, 116), (51.6, 44), (48.4, 44)], WHITE, 88)
    cols = ((240, 110, 140), YELLOW, (72, 178, 190), PURPLE)
    for i, c in enumerate(cols):
        a = math.pi / 2 * i + 0.2
        p = lambda r, d: (50 + r * math.cos(a + d), 46 + r * math.sin(a + d))
        s.fill([(50, 46), p(24, -0.62), p(43, -0.2), p(40, 0.36)], c, math.degrees(a), relief=1.2)
        s.fill([(50, 46), p(43, -0.2), p(40, 0.36), p(22, 0.32)], mix(c, WHITE, 0.45), math.degrees(a) + 30)
    s.oval(50, 46, 5.4, colour=WHITE)
    s.oval(50, 46, 2, colour=YELLOW, line=3)
    s.clump(41, 111, 6, LEAF)
    s.clump(59, 112, 5, LEAF)
    return s.done(220, 24)


def bird_house():
    s = Town(92, 100, 120)
    s.fill([(46.4, 117), (53.6, 117), (53, 72), (47, 72)], WOOD, 88)
    s.fill([(24, 76), (76, 76), (76, 40), (50, 16), (24, 40)], (150, 210, 214), 88)
    s.box(18, 74, 64, 6, WOOD, angle=4)
    for a, b in (((14, 46), (50, 8)), ((86, 46), (50, 8))):
        s.fill([a, (a[0] + (3 if a[0] < 50 else -3), a[1] + 7), (50, 19), b], (240, 122, 150), 40)
    s.oval(50, 50, 11, colour=(96, 76, 90))
    s.oval(50, 53, 7.6, colour=YELLOW)  # the bird looks out
    for sx in (-1, 1):
        s.oval(50 + sx * 3, 51, 1.3, colour=DARK, line=0)
    s.fill([(48, 53.6), (52, 53.6), (50, 57.4)], ORANGE, 80, line=3)
    s.fill([(48.8, 72), (51.2, 72), (51.2, 66), (48.8, 66)], WOOD, 88, line=4)
    s.flower(24, 114, 6.4, WHITE, 10, 6)
    return s.done(220, 24)


def toadstool():
    s = Town(93, 100, 92)
    s.grass(50, 86, 34, 5)
    s.fill(curve([(35, 86), (38, 66), (34, 48), (66, 48), (62, 66), (66, 86), (50, 89)], steps=6), CREAM, 88)
    cap = curve([(4, 50), (10, 28), (28, 10), (50, 5), (72, 10), (90, 28), (96, 50), (76, 56), (50, 58), (24, 56)])
    s.fill(cap, (238, 116, 150), pd.away_from(400, 560, 0), relief=1.3)
    for x, y, r in ((30, 26, 7.4), (56, 17, 6), (75, 33, 7), (48, 40, 6.6), (18, 43, 4.6), (87, 47, 3.6)):
        s.oval(x, y, r, r * 0.86, WHITE, line=4)
    for sx in (-1, 1):
        s.ink([(50 + sx * 4, 57), (50 + sx * 8, 50)], 0.1, CREAM, 10)
    s.door(50, 86, 12, 19, (150, 210, 214), False)
    return s.done(200, 24)


def anchor():
    s = Town(94)
    steel = (128, 150, 180)
    s.fill([(46, 88), (54, 88), (53.4, 22), (46.6, 22)], steel, 88)
    s.fill([(26, 40), (74, 40), (74, 32), (26, 32)], steel, 4)
    for x in (26, 74):
        s.oval(x, 36, 5, colour=steel)
    arc = lambda r, dy: [(50 + r * math.cos(a), 52 + dy + r * 1.02 * math.sin(a)) for a in [math.pi * (0.1 + 0.8 * i / 20) for i in range(21)]]
    s.fill(arc(43, 0) + arc(33, -1)[::-1], steel, 10)
    for sx in (-1, 1):
        s.fill([(50 + sx * 46, 56), (50 + sx * 42, 76), (50 + sx * 28, 66)], steel, 60)
    ring = lambda r: blob(50, 13, r, n=16, wob=0)
    s.fill(ring(9.6), steel, 40, holes=[s.px(ring(5.2))])
    rope = curve([(50, 20), (62, 30), (56, 44), (42, 52), (46, 66), (60, 70), (64, 82)], False)
    s.ink(rope, 4.4, darker(SAND, 0.7), 250)
    s.ink(rope, 2.8, SAND, 245)
    return s.done(200, 24)


def beach_chair():
    s = Town(95, 100, 84)
    for a, b in (((20, 8), (34, 78)), ((74, 8), (88, 78)), ((12, 78), (26, 46)), ((66, 80), (82, 46))):
        s.band([a, b], 3, WOOD)
    back, seat = [(28, 48), (78, 48), (72, 8), (20, 8)], [(16, 66), (70, 66), (79, 48), (28, 48)]
    for q, k in ((seat, 80), (back, 88)):
        for i in range(6):
            s.fill([s.on(q, i / 6, 0), s.on(q, (i + 1) / 6, 0), s.on(q, (i + 1) / 6, 1), s.on(q, i / 6, 1)], ((92, 176, 224), WHITE)[i % 2], k, line=3, relief=0.6)
    s.band([(17, 8), (75, 8)], 3, WOOD)
    s.band([(14, 66), (72, 66)], 3, WOOD)
    s.fill(curve([(26, 11), (68, 11), (71, 22), (30, 23)], steps=5), YELLOW, 6)
    return s.done(210, 24)


def sundial():
    s = Town(96, 100, 96)
    s.oval(50, 90, 26, 5, STONE)
    s.fill(curve([(36, 89), (42, 74), (40, 56), (60, 56), (58, 74), (64, 89)], False), STONE, 88)
    s.fill([(10, 48), (90, 48), (84, 58), (16, 58)], STONE, 4)
    s.oval(50, 47, 42, 12, (250, 236, 200))
    s.oval(50, 47, 34, 8.6, (255, 246, 216), line=3)
    for i in range(12):
        a = math.pi * i / 6
        s.ink([(50 + 29 * math.cos(a), 47 + 7.4 * math.sin(a)), (50 + 34 * math.cos(a), 47 + 8.8 * math.sin(a))], 1.5, (92, 120, 170), 245)
    s.fill([(50, 48), (72, 52), (56, 51)], (150, 140, 130), 10, line=0, solid=0.6)
    s.fill([(46, 49), (54, 49), (50, 14)], (246, 196, 72), 84)
    s.fill([(54, 49), (74, 46), (50, 14)], (250, 212, 110), 60)
    return s.done(200, 24)


def weather_vane():
    s = Town(97, 100, 116)
    iron = (92, 120, 170)
    s.fill([(47.8, 111), (52.2, 111), (51.4, 32), (48.6, 32)], iron, 88)
    s.oval(50, 111, 14, 3.6, STONE)
    for x, c in ((22, PINK), (78, SKY)):
        s.ink([(50, 72), (x, 72)], 2.8, iron, 250)
        s.oval(x, 72, 7.4, colour=c)
    s.oval(50, 72, 4.4, colour=YELLOW)
    s.fill([(8, 52), (74, 52), (74, 44), (92, 55), (74, 66), (74, 58), (8, 58), (15, 55)], YELLOW, 4)
    gold = (250, 200, 84)  # a whale swims on top
    s.fill(curve([(22, 34), (26, 18), (46, 10), (66, 16), (76, 26), (84, 16), (92, 18), (86, 30), (76, 40), (50, 44), (28, 42)]), gold, 20, dark=(196, 126, 40))
    s.oval(34, 27, 2, colour=DARK, line=0)
    s.ink(curve([(26, 34), (38, 38), (52, 36)], False), 0.9, darker(gold, 0.6), 230)
    return s.done(220, 24)


def star_globe():
    s = Town(98)
    s.fill([(28, 96), (72, 96), (64, 80), (36, 80)], WOOD, 6)
    s.oval(50, 46, 37, colour=(88, 102, 176), dark=(44, 48, 110), light=(168, 180, 236), relief=1.3)
    for x, y, r in ((34, 32, 5.6), (62, 26, 4.4), (68, 48, 6), (42, 60, 4.8), (54, 43, 3.6), (28, 50, 3.2)):
        spark(s, x, y, r)
    s.ink([(34, 32), (54, 43), (68, 48), (42, 60), (34, 32)], 0.8, (232, 228, 250), 200)
    s.band(curve([(22, 15), (50, 5), (82, 18), (92, 48), (80, 76), (52, 86)], False), 2.8, (246, 196, 72))
    return s.done(200, 24)


def moon_lamp():
    s = Town(99, 100, 102)
    s.fill(curve([(28, 98), (34, 90), (50, 87), (66, 90), (72, 98)], False), (150, 130, 200), 6)
    s.fill([(47.4, 92), (52.6, 92), (52.6, 70), (47.4, 70)], (150, 130, 200), 88)
    s.fill(curve([(60, 6), (34, 10), (18, 30), (20, 56), (40, 76), (66, 76), (86, 58), (66, 58), (50, 46), (46, 26)]), (252, 214, 104), 60, light=(255, 252, 214), dark=(226, 160, 62), relief=1.2)
    s.ink(curve([(30, 42), (34, 45), (38, 42)], False), 1.3, DARK, 245)
    s.ink(curve([(36, 56), (42, 59), (47, 55)], False), 1.2, DARK, 245)
    s.oval(28, 51, 3.4, 2.2, PINK, line=0, solid=0.7)
    s.ink([(74, 10), (74, 24)], 0.9, SLATE, 245)
    spark(s, 74, 32, 9.4)
    return s.done(200, 24)


def buoy():
    s = Town(101, 100, 94)
    c = (240, 110, 140)
    s.fill([(33, 72), (67, 72), (59, 30), (41, 30)], c, 88)
    s.fill([(36, 58), (64, 58), (61, 44), (39, 44)], WHITE, 6)
    s.fill([(39, 32), (61, 32), (61, 27), (39, 27)], SLATE, 4)
    s.oval(50, 19, 9, colour=(255, 224, 112), light=(255, 252, 214))
    s.ink([(50, 10), (50, 6)], 1.8, SLATE, 250)
    s.fill(curve([(12, 72), (50, 68), (88, 72), (82, 86), (50, 91), (18, 86)]), (92, 148, 206), 4)
    s.ink(curve([(16, 80), (50, 84), (84, 80)], False), 3, WHITE, 245)
    return s.done(200, 24)


def crab_pot():
    s = Town(102, 110, 92)
    s.fill([(8, 72), *[(55 - 46 * math.cos(a), 62 - 48 * math.sin(a)) for a in [math.pi * i / 20 for i in range(21)]], (102, 72)], (240, 214, 160), 40)
    net_c = darker(WOOD, 0.62)
    for i in range(-4, 13):
        x = i * 11
        for sx in (-1, 1):
            seg = [(x + sx * t * 4.4, 72 - t * 4.8) for t in range(13)]
            seg = [(a, b) for a, b in seg if ((a - 55) / 45) ** 2 + ((b - 62) / 47) ** 2 < 1 or (b > 62 and 9 < a < 101)]
            if len(seg) > 1:
                s.ink(seg, 0.8, net_c, 200)
    s.ink([(8, 72), *[(55 - 46 * math.cos(a), 62 - 48 * math.sin(a)) for a in [math.pi * i / 20 for i in range(21)]], (102, 72)], 3.6, WOOD, 250)
    s.box(5, 70, 100, 6.6, WOOD, angle=3)
    s.oval(66, 52, 14, colour=(110, 84, 80))
    c = (240, 116, 110)  # the crab sits in front, free
    for sx in (-1, 1):
        s.ink(curve([(34 + sx * 13, 78), (34 + sx * 22, 70), (34 + sx * 21, 62)], False), 2.8, c, 250)
        s.fill(curve([(34 + sx * 17, 62), (34 + sx * 18, 52), (34 + sx * 22, 57), (34 + sx * 26, 52), (34 + sx * 26, 62)], steps=5), c, 60)
        for a in (0, 5):
            s.ink([(34 + sx * 14, 82 + a * 0.6), (34 + sx * (23 - a * 0.6), 87 + a * 0.4)], 1.8, c, 250)
        s.ink([(34 + sx * 5, 72), (34 + sx * 6, 65)], 1.4, c, 250)
    s.oval(34, 79, 17, 9.4, c)
    for sx in (-1, 1):
        s.oval(34 + sx * 6, 64, 3.2, colour=WHITE, line=4)
        s.oval(34 + sx * 6, 64, 1.4, colour=DARK, line=0)
    s.ink(curve([(29, 80), (34, 83.4), (39, 80)], False), 1.2, DARK, 245)
    return s.done(220, 24)


# ---- small moving things and the surprise of the day ----

def raw(s, size):
    return pd.fit(s.image(), size)


def butterflies():
    s = Town(300, 100, 44)
    for x, y, c, k in ((17, 26, (250, 176, 92), 1.0), (52, 14, (240, 122, 160), 0.95), (83, 29, (110, 160, 226), 1.05)):
        for sx in (-1, 1):
            s.fill(curve([(x, y), (x + sx * 5 * k, y - 10 * k), (x + sx * 13 * k, y - 9 * k), (x + sx * 12 * k, y - 1 * k), (x + sx * 4 * k, y + 1 * k)], steps=6), c, 50 * sx)
            s.fill(curve([(x, y + 1), (x + sx * 9 * k, y + 1 * k), (x + sx * 9 * k, y + 8 * k), (x + sx * 3 * k, y + 8 * k)], steps=6), mix(c, WHITE, 0.4), -50 * sx)
            s.oval(x + sx * 9 * k, y - 5.4 * k, 1.6 * k, colour=WHITE, line=0)
        s.ink([(x, y - 5 * k), (x, y + 7 * k)], 1.8, DARK, 250)
    return s.done(220, 18)


def smoke():
    s = Town(301, 50, 60)
    for x, y, r in ((23, 48, 8), (32, 32, 11), (22, 15, 9.4)):
        puff = [(x + r * g * math.cos((i + d) * 2 * math.pi / 7), y + r * 0.9 * g * math.sin((i + d) * 2 * math.pi / 7)) for i in range(7) for d, g in ((0, 0.84), (0.3, 1.02), (0.7, 1.02))]
        s.fill(curve(puff, steps=4), WHITE, 50, dark=(190, 196, 214), line=3, solid=0.92)
    return raw(s, 130)


def balloon():
    s = Town(302, 100, 106)
    for a, b in ((-15, -8), (15, 8)):
        s.ink([(50 + a, 70), (50 + b, 88)], 1.3, BARK, 250)
    s.fill([(40, 102), (60, 102), (62, 87), (38, 87)], WOOD, 40)
    s.boards([(40, 102), (60, 102), (62, 87), (38, 87)], WOOD, 3)
    cols = (YELLOW, WHITE, (92, 148, 206), WHITE, YELLOW)
    edge = lambda t, u: (50 + t * 38 * math.sin(math.pi * (0.06 + 0.72 * u)) * (1.0 if u < 0.62 else 1 - (u - 0.62) * 0.5), 5 + 68 * u)
    for i, c in enumerate(cols):
        a, b = -1 + 0.4 * i, -0.6 + 0.4 * i
        us = [j / 14 for j in range(15)]
        s.fill([edge(a, u) for u in us] + [edge(b, u) for u in us[::-1]], c, 88 - a * 20)
    envelope(s, 50, 36, 24)
    return s.done(220, 24)


def twinkle():
    s = Town(303, 100, 58)
    for x, y, r in ((13, 28, 9), (50, 13, 9.6), (86, 30, 8.6), (32, 46, 6.6), (69, 46, 7)):
        p = [(x + r * (1 if i % 2 == 0 else 0.34) * math.cos(i * math.pi / 4), y + r * (1 if i % 2 == 0 else 0.34) * math.sin(i * math.pi / 4)) for i in range(8)]
        s.fill(p, (255, 220, 104), 50, light=(255, 253, 220))
    return s.done(220, 16)


def notes():
    s = Town(304, 96, 54)
    c = (142, 96, 190)
    for x in (22, 43):
        s.ink([(x, 42 - (x - 22) * 0.24), (x, 12 - (x - 22) * 0.24)], 2.4, c, 250)
        s.oval(x - 4.4, 42 - (x - 22) * 0.24, 6, 4.4, c)
    s.fill([(20.8, 16), (44.2, 11), (44.2, 4), (20.8, 9)], c, 10)
    d = (236, 92, 140)
    s.ink([(76, 44), (76, 14)], 2.4, d, 250)
    s.ink(curve([(76, 15), (83, 20), (85, 29)], False), 2.8, d, 250)
    s.oval(71.6, 44, 6, 4.4, d)
    return s.done(200, 16)


def ripple():
    s = Town(305, 100, 16)
    for x, y in ((6, 9), (56, 7)):
        s.ink(curve([(x, y), (x + 9, y - 4), (x + 19, y + 1), (x + 28, y - 3), (x + 37, y + 1)], False), 1.8, (255, 255, 255), 245)
        s.ink(curve([(x + 6, y + 5), (x + 14, y + 2), (x + 24, y + 5.4)], False), 1.2, (255, 255, 255), 215)
    return raw(s, 200)


def beam():
    s = Town(306, 100, 42)
    for sx in (-1, 1):
        s.fill([(50 + sx * 7, 18), (50 + sx * 49, 4), (50 + sx * 49, 38), (50 + sx * 7, 24)], (255, 240, 150), 8 * -sx, line=0, relief=0.1, light=(255, 253, 220), dark=(255, 226, 120))
    far = np.abs(np.linspace(-1, 1, s.w))[None, :]
    up = np.abs(np.linspace(-1, 1, s.h))[:, None] / (0.12 + 0.72 * far)  # 1 at the rim of the light
    s.alpha *= np.clip(1.15 - far, 0, 1) * np.clip((1 - up) * 2.6, 0, 1) * 0.95
    return raw(s, 220)


def rainbow():
    s = Town(307, 200, 98, 5)
    cols = ((240, 110, 120), (250, 172, 92), (252, 220, 104), (140, 202, 116), (112, 180, 228), (170, 136, 208))
    arc = lambda r: [(100 + r * math.cos(a), 92 - r * 0.96 * math.sin(a)) for a in [math.pi * i / 48 for i in range(49)]]
    for i, c in enumerate(cols):
        s.fill(arc(92 - i * 7.6) + arc(84 - i * 7.6)[::-1], c, pd.away_from(500, 460, 90), line=0, relief=0.3, solid=0.9, stroke=(34, 5))
    s.alpha *= np.clip((0.78 - np.linspace(0, 1, s.h)) / 0.26, 0, 1)[:, None]  # melts into the sea
    return raw(s, 560)


def whale():
    s = Town(308, 116, 68)
    c = (104, 158, 214)
    s.fill(curve([(5, 44), (10, 26), (30, 17), (56, 18), (78, 32), (90, 34), (98, 24), (94, 12), (104, 16), (110, 8), (113, 20), (106, 32), (96, 46), (78, 58), (46, 63), (16, 58)]), c, 14, relief=1.2)
    s.fill(curve([(6, 48), (24, 50), (52, 50), (70, 56), (46, 62.4), (16, 58)]), (236, 244, 248), 6, line=0)
    for y in (53, 57):
        s.ink(curve([(12, y), (30, y + 1.4), (54, y)], False), 0.8, (150, 180, 206), 210)
    s.oval(24, 38, 3, colour=DARK, line=0)
    s.oval(23, 37, 1, colour=WHITE, line=0)
    s.ink(curve([(8, 47), (18, 49), (28, 45)], False), 1.2, DARK, 240)
    s.oval(33, 44, 3.6, 2.2, PINK, line=0, solid=0.7)
    s.fill(curve([(46, 50), (60, 52), (62, 62), (52, 60)], steps=6), darker(c, 0.9), 40)
    for sx in (-1, 1):
        s.ink(curve([(40, 15), (40 + sx * 3, 6), (40 + sx * 11, 4), (40 + sx * 13, 10)], False), 2.4, (120, 204, 236), 250)
    return s.done(240, 22)


def sunflower():
    s = Town(309, 100, 150, 7)
    s.fill([(47, 146), (53, 146), (52, 48), (48, 48)], LEAF, 88)
    for sx, y in ((-1, 112), (1, 96)):
        s.fill(curve([(50, y), (50 + sx * 14, y - 20), (50 + sx * 36, y - 24), (50 + sx * 30, y - 4)], steps=8), LEAF, 90 - sx * 40)
        s.ink([(50, y), (50 + sx * 30, y - 19)], 0.8, darker(LEAF, 0.6), 200)
    for n, r, c in ((14, 38, (250, 186, 60)), (14, 33, (254, 216, 90))):
        for i in range(n):
            a = 2 * math.pi * (i + (0.5 if r < 35 else 0)) / n
            s.fill(blob(50 + r * 0.72 * math.cos(a), 44 + r * 0.72 * math.sin(a), r * 0.36, r * 0.17, n=10, rot=a, wob=0), c, math.degrees(a), line=4)
    s.oval(50, 44, 17, colour=(156, 104, 66))
    face(s, 50, 42, 6.4, 2.3)
    smile(s, 50, 50, 4)
    s.clump(38, 140, 6)
    s.clump(62, 141, 5)
    return s.done(300, 20)


def kite():
    s = Town(310, 100, 140, 7)
    c = ((240, 110, 140), YELLOW, (72, 178, 190), PURPLE)
    p = ((50, 5), (84, 40), (50, 86), (16, 40))
    for i in range(4):
        s.fill([(50, 40), p[i], p[(i + 1) % 4]], c[i], (130, 50, 130, 50)[i], relief=0.7)
    s.oval(42, 34, 2.4, colour=DARK, line=0)
    s.oval(58, 34, 2.4, colour=DARK, line=0)
    s.ink(curve([(42, 45), (50, 51), (58, 45)], False), 1.5, DARK, 245)
    tail = curve([(50, 86), (38, 98), (52, 110), (44, 124), (54, 136)], False)
    s.ink(tail, 1.6, BARK, 250)
    for x, y, d in ((42, 102, PINK), (49, 116, SKY), (48, 129, YELLOW)):
        for sx in (-1, 1):
            s.fill([(x, y), (x + sx * 9, y - 5), (x + sx * 9, y + 5)], d, 40, line=4)
    return s.done(280, 20)


def traveller():
    s = Town(311)
    fur, pale = (178, 146, 120), (236, 210, 178)
    s.fill(curve([(62, 58), (84, 58), (88, 84), (66, 88)], steps=5), (72, 158, 170), 88)
    s.fill([(64, 50), (86, 50), (86, 59), (64, 59)], (240, 130, 160), 4)
    s.oval(86, 54.6, 1, 4.5, WHITE, line=3)
    ears(s, [(10, 34), (12, 24), (19, 22), (22, 32)], fur)
    body(s, fur, pale, wide=1.08)
    for sx in (-1, 1):
        s.ink(curve(mirror([(12, 63), (15, 74), (13, 86)], sx), False), 2.6, (52, 120, 134), 250)
    head(s, fur, 23, 27, 62)
    face(s, 50, 44, 12, 2.9)
    s.oval(50, 52, 7, 5, (110, 84, 80))
    smile(s, 50, 59, 3.4)
    s.fill(curve([(23, 32), (50, 25), (77, 32), (50, 36)], steps=8), (246, 220, 150), 6)
    s.fill(curve([(33, 30), (37, 15), (50, 11), (63, 15), (67, 30), (50, 32)], steps=7), (246, 220, 150), 20)
    s.ink(curve([(34, 27), (50, 30), (66, 27)], False), 3, (72, 158, 170), 250)
    return s.done(260, 18)


def fish_cloud():
    s = Town(312, 112, 66)
    s.fill(curve([(5, 36), (12, 22), (24, 18), (32, 9), (46, 12), (56, 8), (68, 14), (80, 25), (90, 15), (102, 9), (104, 20), (100, 32), (106, 44), (102, 55), (90, 50), (80, 41), (70, 52), (58, 52), (48, 59), (36, 53), (22, 53), (12, 46)], steps=8), WHITE, 40, dark=(172, 204, 228), light=(255, 255, 255))
    s.oval(24, 32, 2.8, colour=(92, 104, 132), line=0)
    s.ink(curve([(12, 42), (18, 45), (25, 42)], False), 1.2, (112, 130, 160), 240)
    s.ink(curve([(40, 22), (47, 32), (40, 44)], False), 1.2, (140, 170, 200), 230)
    for x, y in ((56, 26), (64, 34), (56, 42)):
        s.ink(curve([(x, y - 4), (x + 4, y), (x, y + 4)], False), 1, (150, 180, 208), 220)
    return s.done(260, 18)


LEVELS = {garden: 4, park: 4, bakery: 4, post: 3, bookshop: 4, playground: 4, treehouse: 4, bandstand: 3, dock: 4, clock: 4, observatory: 4, lighthouse: 5}
RESIDENTS = (bilby, wallaby, possum, pelican, echidna, numbat, cockatoo, lyrebird, penguin, gecko, glider, turtle)
DECOR = (flower_pot, bird_bath, park_bench, tea_table, party_flags, letter_box, book_box, picnic_rug, street_lamp, sandcastle, pinwheel, bird_house, toadstool, lanterns, anchor, beach_chair, sundial, weather_vane, star_globe, moon_lamp, buoy, crab_pot)
JOBS = {
    "map": town_map, "sea": sea, "plots": plots,
    "house-factory": factory, "house-pets": pets_house, "house-stocks": stocks_house, "house-contracts": contracts_house,
    **{f"{f.__name__}-{n}": partial(f, n) for f, top in LEVELS.items() for n in range(1, top + 1)},
    **{f"resident-{f.__name__}": f for f in RESIDENTS},
    **{f"decor-{f.__name__}": f for f in DECOR},
    **{f"fx-{f.__name__}": f for f in (butterflies, smoke, balloon, twinkle, notes, ripple, beam)},
    **{f"treat-{f.__name__}": f for f in (rainbow, whale, sunflower, kite, traveller)}, "treat-cloud": fish_cloud,
}


def run(name):
    pd.save(JOBS[name](), f"town/{name}", 78 if name in ("map", "sea") else 84)


if __name__ == "__main__":
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, sys.argv[1:] or list(JOBS)))

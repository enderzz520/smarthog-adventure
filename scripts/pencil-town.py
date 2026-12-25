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
        return pd.drop_shadow(pd.fit(self.cut_out(border), size))


# ---- the island ----

def town_map():
    s = Town(3, 400, 300, 4, opaque=True, thin=0.5)
    full = lambda y0, y1: [(-5, y0), (405, y0), (405, y1), (-5, y1)]
    s.fill(full(-5, 36), SKY, 28, line=0, relief=0, stroke=(60, 5), wash=[(full(18, 40), (226, 243, 242), 6, 0.95), (blob(330, -5, 100, 12), (118, 190, 232), 9, 0.7), (blob(60, -5, 100, 12), (118, 190, 232), 9, 0.7)])
    for x, y, r in ((36, 21, 1.0), (366, 19, 1.0), (176, 14, 0.7), (262, 18, 0.62)):
        bumps = [(x + dx * r, y + dy * r) for dx, dy in ((-21, 5), (-20, 0), (-13, -3), (-9, -9), (-1, -12), (6, -9), (10, -5), (17, -4), (21, 1), (20, 5), (0, 6))]
        s.fill(curve(bumps, steps=8), WHITE, 40, dark=(178, 210, 230), line=2, relief=0.9, bulge=22)
    s.fill(full(32, 305), SEA, 3, line=0, relief=0, stroke=(64, 5), wash=[(full(28, 44), (62, 160, 196), 5, 0.75), (blob(200, 176, 200, 134), (158, 228, 226), 8, 0.95)])
    s.ink([(-2, 32), (402, 32)], 0.4, (70, 140, 168), 150)
    for ridge, c in ((((94, 33), (106, 27), (118, 22), (130, 26), (138, 25), (152, 33)), (138, 190, 180)), (((276, 33), (288, 27), (298, 24), (312, 28), (322, 33)), (156, 200, 196))):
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
    s.fill([(243, 38), (257, 38), (254, 41.4), (246, 41.4)], WOOD, 5, line=2)
    s.fill([(249.6, 37), (249.6, 25), (242.6, 37)], WHITE, 80, line=2)
    s.fill([(251, 37), (251, 27), (256.6, 37)], CORAL, 80, line=2)

    # Trees and flowers stand where no house does: behind the first row, and beside the lanes
    greens = (LEAF, PINE, (142, 190, 84))
    trees = ((76, 76, 8), (91, 73, 9.5), (108, 75, 8.4), (123, 77, 7), (178, 76, 7.4), (191, 73, 9.4), (207, 74, 8.6), (222, 77, 7.4), (278, 77, 7.4), (292, 73, 9.4), (308, 75, 8.6), (323, 77, 7),
             (84, 156, 6.6), (116, 150, 6), (184, 150, 6), (217, 153, 6.6), (281, 152, 6), (315, 156, 6.6), (82, 217, 6), (117, 214, 6.6), (282, 214, 6.6), (317, 216, 6), (82, 278, 6.6), (117, 280, 6), (184, 280, 6), (217, 280, 6.6), (282, 280, 6.2), (318, 279, 6.6))
    for i, (x, y, r) in enumerate(trees):
        s.oval(x + 2, y + 0.4, r * 0.9, r * 0.26, (104, 156, 84), line=0, solid=0.6)
        s.tree(x, y, r, greens[(i * 2 + i // 3) % 3], fruit=(CORAL, None, None, YELLOW, None)[i % 5])
    for x, y, r in ((68, 77, 3.6), (115, 78, 3.4), (185, 78, 3.2), (229, 79, 3), (301, 78, 3.4), (90, 158, 3), (222, 155, 3), (310, 158, 3), (123, 216, 3), (276, 216, 3), (88, 280, 3), (223, 282, 3), (312, 281, 3)):
        s.clump(x, y, r, greens[int(x) % 3])
    for x, y in ((15, 122), (386, 98), (387, 192), (12, 214), (386, 262), (17, 276), (384, 150)):
        s.palm(x, y, 1.05)
    for i, (x, y) in enumerate(((121, 154), (125, 156), (178, 153), (173, 155), (274, 154), (270, 156), (321, 158), (180, 198), (176, 195), (221, 196), (225, 193), (180, 168), (222, 169), (77, 218), (322, 218), (111, 283), (178, 282), (276, 283), (288, 282), (33, 140), (366, 140), (32, 196), (368, 256))):
        s.ink([(x, y), (x + 0.2, y - 3)], 0.5, darker(LEAF, 0.7), 220)
        for a in range(5):
            s.oval(x + 1.25 * math.cos(a * 1.257), y - 4 + 1.25 * math.sin(a * 1.257), 1.05, colour=(PINK, YELLOW, WHITE, CORAL, PURPLE)[i % 5], line=0.9)
        s.oval(x, y - 4, 0.8, colour=YELLOW if i % 5 != 1 else ORANGE, line=0)
    for _ in range(130):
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

def plot():
    s = Town(5)
    s.fill(curve([(8, 88), (22, 81), (50, 79), (78, 81), (92, 88), (78, 95), (50, 97), (22, 95)]), (232, 196, 136), 10, dark=(186, 140, 88))
    for x, y in ((20, 90), (38, 93), (62, 84), (78, 91), (33, 84)):
        s.tuft(x, y, 1.3)
    s.stones(((70, 92, 2.6), (29, 88, 2), (57, 93, 1.8)))
    for x in (12, 88):  # pegs with a string between them
        s.fill([(x - 1.6, 91), (x - 1.6, 77), (x, 75), (x + 1.6, 77), (x + 1.6, 91)], WOOD, 88)
    s.ink([(12 + 76 * t / 14, 80 + 5 * math.sin(math.pi * t / 14)) for t in range(15)], 0.7, (240, 128, 100), 245)
    s.fill([(47, 90), (47, 50), (53, 50), (53, 90)], WOOD, 88)
    q = [(22, 68), (78, 66), (79, 42), (21, 44)]
    s.fill(q, (238, 200, 140), 4)
    s.boards(q, WOOD, 3)
    # Hammer on the sign
    s.fill([(40.5, 63), (43.5, 65), (55.5, 51), (52.5, 49)], BARK, 50)
    s.fill([(47, 47.6), (51, 43.4), (61.5, 52), (58, 56)], STONE, 40, dark=(110, 116, 140))
    s.oval(26, 48, 0.9, colour=SLATE, line=3)
    s.oval(74, 47, 0.9, colour=SLATE, line=3)
    return s.done()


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


JOBS = {
    "plot": plot,
    **{f"bakery-{n}": partial(bakery, n) for n in (1, 2, 3, 4)},
    "house-factory": factory,
    "resident-bilby": bilby,
    "decor-flower_pot": flower_pot, "decor-street_lamp": street_lamp,
    "map": town_map,
}


def run(name):
    pd.save(JOBS[name](), f"town/{name}", 78 if name == "map" else 84)


if __name__ == "__main__":
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, sys.argv[1:] or list(JOBS)))

#!/usr/bin/env python3
"""
Roadside things, the running buddy and the picnic food in fine pencil. The pencil and its helpers (houses, trees,
flowers, faces) come from pencil-town.py, the brushes under them from pencil-draw.py.
Positions are in units: things stand on y = 96 of a sheet 100 high. Look: docs/ART-STYLE.md.

Run: uv run --with pillow --with numpy python3 scripts/pencil-road.py [name ...]
"""
import importlib.util, math, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

spec = importlib.util.spec_from_file_location("pencil_town", Path(__file__).with_name("pencil-town.py"))
pt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pt)
pd, Town, curve, blob, mix, darker = pt.pd, pt.Town, pt.curve, pt.blob, pt.mix, pt.darker
from_town = "GRASS LEAF PINE MOSS SAND EARTH WOOD BARK CREAM WHITE STONE SLATE RED CORAL ORANGE YELLOW PINK PURPLE BLUE SKY SEA GLASS GLOW DARK"
globals().update({n: getattr(pt, n) for n in from_town.split()})


class Page(Town):
    """A sheet with room around the drawing, so the scissors never meet the edge of the paper"""

    def __init__(self, seed, w=100, h=100):
        super().__init__(seed, w, h)
        self.zoom = (0.93, w / 2, h / 2)


def thing(s, size=320):
    """size: the longest side in pixels, and also how big the thing stands beside the road (src/game/pencilWorld.ts)"""
    return s.done(size, 17)


def small(s):
    return s.done(200, 24)


def fern(s, x, y, r, leaf=LEAF, blades=(-160, -128, -98, -66, -34)):
    for a in blades:
        k = math.radians(a)
        ex, ey = x + r * math.cos(k), y + r * math.sin(k)
        nx, ny = -math.sin(k) * r * 0.13, math.cos(k) * r * 0.13
        mx, my = (x + ex) / 2, (y + ey) / 2 - r * 0.12
        s.fill(curve([(x - 0.6, y), (mx + nx, my + ny), (ex, ey), (mx - nx, my - ny), (x + 0.6, y)], steps=6), leaf, a, line=4)
        s.ink([(x, y), (mx, my), (ex, ey)], 0.35, darker(leaf, 0.62), 170, True)


def branches(s, x, y, a, tree, colour, **kw):
    """A forked thing. tree: (length, width, [(turn, tree), ...]). All outlines first, then the colour, so the joints are clean."""
    arms = []

    def grow(x, y, a, tree):
        long, wide, kids = tree
        ex, ey = x + long * math.cos(math.radians(a)), y + long * math.sin(math.radians(a))
        arms.append((x, y, ex, ey, wide / 2, kids[0][1][1] / 2 * 1.08 if kids else wide * 0.54, a))
        for turn, kid in kids:
            grow(ex, ey, a + turn, kid)
    grow(x, y, a, tree)
    for g in (0.36, 0):
        for x, y, ex, ey, r0, r1, a in arms:
            arc = lambda cx, cy, r, start: [(cx + (r + g) * math.cos(math.radians(a + start + d)), cy + (r + g) * math.sin(math.radians(a + start + d))) for d in range(0, 181, 20)]
            pts = arc(ex, ey, r1, -90) + arc(x, y, r0, 90)
            if g:
                s.ink([*pts, pts[0]], 0.8, press=235)
            else:
                s.fill(pts, colour, a, line=0, **kw)


# ---- grove: a cool forest ----

def pine():
    s = Page(401, 84, 100)
    s.fill([(37, 96), (39.6, 76), (45, 76), (48, 96)], BARK, 86)
    for i, (top, low, w) in enumerate(((44, 86, 36), (25, 65, 29), (5, 43, 21))):
        edge = []
        n = 7 - i
        for j in range(n + 1):
            t = 1 - 2 * j / n
            edge.append((42 + w * t, low - 5.6 * abs(t) ** 1.6))
            if j < n:
                m = t - 1 / n
                edge.append((42 + w * m, low - 5.4 - 5 * abs(m) ** 1.6))
        s.fill([(42, top), (42 + w * 0.32, top + (low - top) * 0.42), *edge, (42 - w * 0.32, top + (low - top) * 0.42)], (82, 154, 112), lambda x, y: 90 + (330 - x) * 0.12,
               dark=(34, 90, 92), light=(176, 214, 140), relief=1.3)
        for j in range(n * 2):
            t = -0.8 + 1.6 * j / (n * 2 - 1)
            y = top + (low - top) * (0.52 + 0.2 * (j % 2))
            if abs(t) < (y - top) / (low - top) * 0.8:
                s.ink([(42 + w * t * 0.86, y), (42 + w * t, y + 4.4)], 0.42, (36, 92, 88), 170)
    for x, y in ((28, 73), (55, 77), (50, 54), (34, 50)):
        s.oval(x, y, 2, 3, EARTH, line=3)
    fern(s, 20, 96, 13)
    s.oval(62, 94, 6, 3.6, STONE)
    return thing(s)


def owl_tree():
    s = Page(402, 100, 100)
    s.fill(curve([(33, 96), (40, 86), (41, 60), (36, 48), (64, 48), (60, 60), (61, 86), (70, 96), (58, 93), (50, 96), (43, 93)], steps=8), BARK, 87, relief=1.2)
    for x0, x1 in ((45, 44), (56, 57)):
        s.ink([(x0, 90), (x1, 84), (x0, 78)], 0.5, darker(BARK, 0.6), 190, True)
    for x, y, r, c in ((24, 40, 18, LEAF), (76, 40, 18, (92, 164, 84)), (34, 22, 18, (92, 164, 84)), (66, 21, 18, LEAF), (50, 33, 21, (126, 190, 88))):
        s.clump(x, y, r, c)
    s.oval(50.5, 65, 8.2, 9.6, (84, 58, 50))
    s.fill(curve([(44.4, 73), (44, 63), (45.4, 57.6), (50.5, 60), (55.6, 57.6), (57, 63), (56.6, 73)], steps=6), (214, 162, 112), 88)
    for sx in (-1, 1):
        s.oval(50.5 + sx * 3, 63.6, 2.9, colour=WHITE, line=3)
        s.oval(50.5 + sx * 2.8, 63.8, 1.4, colour=DARK, line=0)
        s.oval(50.5 + sx * 2.8 - 0.4, 63.2, 0.5, colour=WHITE, line=0)
    s.fill([(49.4, 65.6), (51.6, 65.6), (50.5, 68.2)], ORANGE, 90, line=3)
    s.ink(curve([(44, 73.8), (50.5, 75.6), (57, 73.8)], False), 1.2, darker(BARK, 0.7), 240)
    fern(s, 28, 96, 12)
    s.flower(76, 96, 3.4, (190, 160, 226), 8)
    return thing(s)


def toadstool(s, x, y, w, h, cap, spots, lean=0.0):
    """x, y is the foot, w and h the size of the whole mushroom"""
    r = w / 2
    top, rim = y - h, y - h * 0.42
    s.fill(curve([(x - r * 0.42, y), (x - r * 0.3, y - h * 0.24), (x - r * 0.26 + lean, rim), (x + r * 0.26 + lean, rim), (x + r * 0.3, y - h * 0.24), (x + r * 0.44, y), (x, y + h * 0.02)], steps=7), (252, 238, 212), 88, relief=1.2)
    x += lean
    s.oval(x, rim, r * 0.84, h * 0.085, (240, 214, 184), line=4)
    for i in range(-5, 6):
        s.ink([(x + i * r * 0.07, rim - h * 0.03), (x + i * r * 0.145, rim + h * 0.06)], 0.36, (176, 134, 104), 170)
    s.fill(curve([(x - r, rim - h * 0.02), (x - r * 0.86, rim - h * 0.3), (x - r * 0.42, top + h * 0.04), (x, top), (x + r * 0.42, top + h * 0.04), (x + r * 0.86, rim - h * 0.3), (x + r, rim - h * 0.02), (x + r * 0.5, rim + h * 0.015), (x, rim + h * 0.03), (x - r * 0.5, rim + h * 0.015)]), cap, pd.away_from(x * 8, (y + h * 0.4) * 8, 90), relief=1.3)
    for u, v, q in spots:
        s.oval(x + r * u, rim - h * v, r * q, r * q * 0.84, WHITE, wob=0.05, line=4)


def toadstools():
    s = Page(403, 100, 96)
    s.stones(((14, 90, 5),))
    toadstool(s, 76, 92, 36, 42, CORAL, ((-0.4, 0.24, 0.15), (0.2, 0.4, 0.17), (0.55, 0.14, 0.13), (0.02, 0.12, 0.11)), 1.5)
    toadstool(s, 41, 92, 68, 84, RED, ((-0.62, 0.15, 0.13), (-0.3, 0.38, 0.15), (0.16, 0.24, 0.17), (0.34, 0.45, 0.11), (0.68, 0.14, 0.12), (-0.14, 0.09, 0.09)))
    toadstool(s, 17, 93, 20, 25, ORANGE, ((-0.3, 0.26, 0.17), (0.3, 0.2, 0.19)), -1)
    for x in (31, 50):
        s.tuft(x, 94, 1.8)
    return thing(s, 210)


def stump():
    s = Page(404, 102, 88)
    fern(s, 78, 77, 20)
    s.fill(curve([(24, 30), (76, 30), (75, 54), (80, 68), (94, 79), (76, 78), (64, 82), (50, 77), (36, 83), (24, 78), (6, 80), (20, 68), (25, 54)], steps=8), BARK, 86, relief=1.3)
    for pts in (((34, 42), (33, 56), (28, 72)), ((45, 43), (46, 58), (43, 74)), ((57, 43), (56, 60), (60, 74)), ((67, 41), (67, 56), (72, 70))):
        s.ink(pts, 0.6, darker(BARK, 0.6), 190, True)
    s.oval(50, 30, 27, 10.4, (240, 202, 146), relief=0.5)
    for k in (0.76, 0.52, 0.28):
        s.ink([*blob(50.5, 30.4, 27 * k, 10.4 * k, wob=0.03)], 0.5, (184, 128, 78), 200)
    s.ink([(50, 30), (60, 24)], 0.5, (184, 128, 78), 200)
    s.fill(curve([(22, 32), (28, 37), (36, 40), (37, 47), (32, 45), (29, 51), (25, 46), (22, 48)], steps=6), MOSS, 70)
    s.ink([(66, 29), (65, 17)], 0.9, darker(LEAF, 0.74), 235)  # a new shoot
    for sx in (-1, 1):
        s.fill(blob(65 + sx * 4.6, 15, 5, 2.4, rot=sx * -0.5), LEAF, 30, line=4)
    for x, y, r in ((19, 79, 13), (30, 81, 9)):
        toadstool(s, x, y, r, r * 1.2, (244, 178, 92), ((0, 0.26, 0.18),))
    return thing(s, 220)


# ---- reef: under the sea ----

def weed(s, x, y, h, colour, lean=1.0, w=3.4):
    left, right = [], []
    for i in range(9):
        t = i / 8
        cx = x + lean * (3.4 * math.sin(t * 7) + 5 * t)
        r = w * (1 - t) ** 0.6 * (0.72 + 0.28 * math.cos(i * 2.4)) + 0.2
        left.append((cx - r, y - h * t))
        right.append((cx + r, y - h * t))
    s.fill(curve(left + right[::-1], steps=5), colour, 84, line=4)
    s.ink([((a[0] + b[0]) / 2, a[1]) for a, b in zip(left, right)], 0.4, darker(colour, 0.64), 170, True)


def coral():
    s = Page(411, 100, 100)
    weed(s, 86, 94, 52, (120, 190, 130))
    weed(s, 77, 94, 36, (92, 170, 140), -1)
    arm = lambda k, *kids: (15 * k, 8.4 * k, list(kids))
    pink = (16, 14, [(-52, arm(1.15, (-24, arm(0.75)), (30, arm(1.0, (-22, arm(0.72)), (26, arm(0.8)))))), (0, arm(1.35, (-26, arm(1.0, (-20, arm(0.8)), (24, arm(0.7)))), (28, arm(1.1, (-20, arm(0.75)), (28, arm(0.7)))))), (52, arm(1.1, (-34, arm(0.95, (-18, arm(0.7)), (26, arm(0.66)))), (22, arm(0.7))))])
    branches(s, 42, 86, -90, pink, (242, 122, 146), relief=1.1, dark=(190, 74, 122), light=(255, 206, 204))
    for x, y in ((42, 82), (39, 75), (45, 66), (42, 56), (33, 63), (52, 63), (37, 44), (48, 43)):
        s.oval(x, y, 1.1, colour=(255, 226, 222), line=0)
    for x, y, r, h in ((67, 92, 5, 22), (57.6, 93, 4.4, 15), (75, 93, 4, 13)):  # yellow tubes
        s.fill(curve([(x - r * 0.8, y), (x - r, y - h), (x + r, y - h), (x + r * 0.8, y), (x, y + 1)], steps=6), (250, 190, 92), 88, dark=(212, 122, 70))
        s.oval(x, y - h, r * 1.06, r * 0.5, (150, 88, 72), line=4)
    s.fill(curve([(8, 93), (20, 88), (44, 87), (70, 88), (92, 92), (84, 97), (50, 98), (18, 97)]), (222, 200, 172), 8)
    s.fill(pt.curve(pd.star(21, 90, 8.6, -80, 0.5), steps=4), (250, 152, 84), 40)
    for i in range(5):
        a = math.radians(-80 + i * 72)
        s.oval(21 + 3.6 * math.cos(a), 90 + 3.6 * math.sin(a), 0.7, colour=CREAM, line=0)
    return thing(s, 270)


def clam():
    s = Page(412, 104, 97)
    weed(s, 9, 86, 48, (92, 170, 140), 0.8)
    weed(s, 18, 86, 32, (120, 190, 130), -0.8)
    weed(s, 95, 86, 40, (120, 190, 130), -0.9)
    shell, deep = (196, 164, 222), (118, 88, 172)

    def fan(cx, cy, w, h, n, up):
        pts = []
        for i in range(n * 6 + 1):
            t = i / (n * 6)
            a = math.pi * t
            k = 0.94 + 0.09 * abs(math.sin(math.pi * n * t))
            pts.append((cx - w * k * math.cos(a), cy - up * h * k * math.sin(a)))
        return pts
    top = fan(53, 58, 41, 50, 7, 1)
    s.fill(top, shell, pd.away_from(53 * 8, 62 * 8), dark=deep, light=(246, 226, 250), relief=1.2)
    s.fill([(53 + (x - 53) * 0.84, 58 + (y - 58) * 0.84) for x, y in top], (252, 214, 220), pd.away_from(53 * 8, 62 * 8), dark=(214, 136, 178), line=4)
    for i in range(1, 7):
        a = math.pi * i / 7
        s.ink([(53 - 9 * math.cos(a), 57 - 11 * math.sin(a)), (53 - 33 * math.cos(a), 58 - 40 * math.sin(a))], 0.6, (206, 130, 170), 190)
    s.fill(curve([(13, 58), (22, 51), (32, 55), (42, 50), (53, 54), (64, 50), (74, 55), (84, 51), (93, 58), (74, 68), (53, 71), (32, 68)], steps=7), (240, 126, 160), 6, dark=(176, 70, 130))
    s.oval(53, 50, 11, colour=(250, 246, 250), dark=(176, 172, 214), light=(255, 255, 255), relief=1.5)
    s.oval(49, 46, 2.8, 2, WHITE, line=0)
    low = fan(53, 60, 42, 27, 7, -1)
    s.fill([(11, 60), (30, 65), (53, 67), (76, 65), (95, 60), *low[::-1][1:-1]], shell, pd.away_from(53 * 8, 20 * 8), dark=deep, light=(246, 226, 250), relief=1.3)
    for i in range(1, 7):
        a = math.pi * i / 7
        s.ink([(53 - 36 * math.cos(a), 66 + 1.5 * math.sin(a)), (53 - 38 * math.cos(a), 60 + 24 * math.sin(a))], 0.7, deep, 190)
    s.stones(((20, 86, 5), (86, 87, 4.4), (78, 89, 3)), (222, 200, 172))
    for x, y, r in ((82, 14, 3.4), (90, 24, 2.2), (88, 6, 1.8)):
        s.oval(x, y, r, colour=(206, 238, 246), light=WHITE, line=4)
    return thing(s, 220)


def shell():
    s = Page(413, 100, 88)
    c, deep = (250, 200, 156), (204, 116, 104)
    weed(s, 90, 82, 40, (92, 170, 140), -1)
    for x, y, rx, ry in ((16, 25, 7, 8), (24, 31, 11, 13), (36, 39, 16, 19), (53, 52, 25, 27)):
        s.fill(blob(x, y, rx, ry, rot=0.6, wob=0), c, 130, dark=deep, light=(255, 240, 214), relief=1.3)
        for k in (0.35, -0.3):
            s.ink([(x - ry * 0.62 + k * rx, y + ry * 0.5 + k * rx * 0.7), (x + k * rx * 1.1, y + k * rx * 0.9), (x + ry * 0.62 + k * rx * 0.8, y - ry * 0.55 + k * rx * 0.6)], 1.1, (232, 128, 116), 170, True)
    s.fill(curve([(52, 48), (68, 44), (80, 54), (78, 70), (64, 81), (50, 80), (56, 68)]), (252, 190, 196), 60, dark=(196, 90, 122), light=(255, 232, 226), relief=1.2)
    s.fill(curve([(60, 56), (69, 54), (73, 62), (66, 72), (58, 74), (62, 65)]), (170, 78, 104), 60, line=0)
    s.fill(curve(pd.star(24, 74, 11, -70, 0.5), steps=4), (250, 152, 84), 40)
    s.oval(38, 80, 4.4, 2.6, STONE)
    return thing(s, 210)


def fish(s, x, y, k, colour, turn=1):
    m = lambda pts: [(x + turn * a * k, y + b * k) for a, b in pts]
    s.fill(curve(m([(-8, 0), (-15, -7), (-17, 0), (-15, 7)]), steps=6), colour, 10)
    s.fill(curve(m([(-4, -6), (2, -11), (6, -6)]), steps=6), colour, 60, line=4)
    s.fill(curve(m([(-10, 0), (-2, -7), (8, -6), (13, 0), (8, 6), (-2, 7)])), colour, 8, relief=1.3)
    for a in (-4.4, 5):
        s.fill(curve(m([(a, -6.2), (a + 2.6, -6), (a + 3, 0), (a + 2.6, 6), (a, 6.2), (a - 0.4, 0)]), steps=5), WHITE, 88, line=3)
    s.oval(x + turn * 9.6 * k, y - 1.4 * k, 1.4 * k, colour=DARK, line=0)


def seaweed():
    s = Page(414, 92, 100)
    weed(s, 26, 90, 80, (92, 170, 140), 1.2, 5)
    weed(s, 68, 90, 68, (92, 170, 140), -1.2, 4.6)
    weed(s, 40, 90, 58, (142, 200, 120), -1, 4.4)
    weed(s, 55, 90, 84, (120, 190, 130), 1, 5)
    weed(s, 78, 90, 38, (142, 200, 120), 0.8, 3.8)
    s.stones(((22, 90, 11), (44, 91, 13), (66, 90, 12), (82, 92, 6)), (196, 186, 196))
    fish(s, 42, 36, 1.25, (250, 146, 66))
    fish(s, 64, 60, 0.9, (250, 206, 84), -1)
    return thing(s, 290)


# ---- volcano: warm rock and fire ----

ROCK, LAVA, FIRE = (142, 112, 118), (246, 122, 58), (255, 206, 92)


def volcano():
    s = Page(421, 104, 100)
    for x, y, r in ((60, 12, 9), (47, 11, 8), (53, 19, 8)):
        s.oval(x, y, r, r * 0.86, (232, 226, 230), wob=0.05, dark=(164, 152, 172), relief=1.3)
    s.fill(curve([(3, 94), (18, 76), (32, 44), (38, 30), (52, 33), (66, 30), (72, 46), (84, 74), (101, 94), (70, 97), (30, 97)], steps=7), ROCK, 74, relief=1.4, dark=(80, 54, 78))
    s.oval(52, 31, 14.4, 4.6, (255, 190, 84), line=4)
    s.fill(curve([(38, 31), (66, 31), (68, 44), (63, 58), (59, 48), (55, 56), (52, 78), (47, 62), (44, 50), (40, 56), (36, 44)], steps=6), LAVA, 86, light=FIRE, dark=(204, 58, 50))
    s.ink([(52, 36), (50, 48), (52, 62)], 2, FIRE, 190, True)
    for x, y, r in ((22, 88, 6), (78, 87, 7), (88, 92, 4)):
        s.oval(x, y, r, r * 0.7, (164, 134, 136), wob=0.07)
    return thing(s)


def flame(s, x, y, h):
    for k, c, d in ((1.0, LAVA, (214, 70, 52)), (0.58, FIRE, (250, 160, 70))):
        q = h * k
        s.fill(curve([(x - q * 0.3, y - q * 0.12), (x - q * 0.26, y - q * 0.46), (x - q * 0.08, y - q * 0.62), (x + q * 0.02, y - q), (x + q * 0.2, y - q * 0.56), (x + q * 0.32, y - q * 0.26), (x + q * 0.16, y), (x - q * 0.14, y)], steps=7), c, 88, dark=d, line=None if k == 1 else 0)


def lava_rock():
    s = Page(422, 100, 82)
    flame(s, 30, 34, 26)
    flame(s, 62, 24, 22)
    s.fill([(5, 74), (10, 50), (24, 30), (44, 22), (66, 20), (84, 36), (95, 58), (94, 74), (60, 78), (26, 78)], ROCK, 56, relief=1.5, dark=(76, 52, 76))
    for pts in (((24, 30), (34, 44), (28, 58), (36, 76)), ((34, 44), (52, 50), (66, 40), (84, 38)), ((52, 50), (60, 62), (56, 76)), ((66, 40), (78, 56), (76, 74))):
        s.ink(pts, 4.4, darker(LAVA, 0.72), 250)
        s.ink(pts, 3, LAVA, 250)
        s.ink(pts, 1.1, FIRE, 240)
    return thing(s, 210)


def fire_flower():
    s = Page(423, 92, 100)
    s.ink([(46, 50), (44, 72), (47, 95)], 4, darker(LEAF, 0.6), 250, True)
    s.ink([(46, 50), (44, 72), (47, 95)], 2.8, LEAF, 250, True)
    for sx in (-1, 1):
        s.fill(curve([(46, 93), (46 + sx * 14, 74), (46 + sx * 32, 66), (46 + sx * 24, 84)], steps=8), LEAF, 40 * sx, relief=1.2)
    for a, h, c in ((-62, 40, LAVA), (62, 40, LAVA), (-34, 48, (238, 88, 66)), (34, 48, (238, 88, 66)), (0, 52, (250, 150, 64))):
        k = math.radians(a - 90)
        u, n = (math.cos(k), math.sin(k)), (-math.sin(k), math.cos(k))
        at = lambda d, w: (46 + u[0] * d + n[0] * w, 56 + u[1] * d + n[1] * w)
        s.fill(curve([at(0, -3), at(h * 0.45, -9), at(h * 0.8, -4), at(h, 2), at(h * 0.7, 7), at(h * 0.4, 9), at(0, 3)], steps=7), c, a - 90, light=FIRE, dark=(196, 48, 56), relief=1.3)
        s.ink([at(6, 0), at(h * 0.6, 0.6)], 0.7, darker(c, 0.7), 190)
    s.oval(46, 55, 8, 7, FIRE)
    return thing(s, 260)


def ember_tree():
    s = Page(424, 100, 100)
    arm = lambda k, w, *kids: (13 * k, w, list(kids))
    branches(s, 50, 90, -90, (26, 15, [(-42, arm(1.6, 9, (-24, arm(1.2, 5.4, (-20, arm(0.8, 3)), (34, arm(0.9, 3)))), (32, arm(1.2, 5, (24, arm(0.7, 3)))))), (4, arm(2.0, 8.6, (-20, arm(1.2, 5, (-20, arm(0.7, 3)))), (26, arm(1.2, 4.8)))), (46, arm(1.6, 8.4, (-30, arm(1.2, 5, (16, arm(0.7, 3)))), (24, arm(1.2, 4.8, (-30, arm(0.7, 3))))))]), (128, 98, 100), relief=1.1)
    for x0, x1 in ((46, 45), (53, 55)):
        s.ink([(x0, 70), (x1, 80), (x0 - 1, 88)], 0.7, LAVA, 230, True)
    for i, (x, y) in enumerate(((12, 48), (20, 33), (30, 24), (36, 40), (43, 16), (56, 12), (64, 26), (72, 20), (82, 34), (90, 46), (76, 46), (24, 52), (50, 32), (62, 42))):
        c = (LAVA, FIRE, (232, 84, 64))[i % 3]
        s.fill(curve([(x - 4, y), (x - 1, y - 4.6), (x + 4, y - 3.6), (x + 2, y + 2.6)], steps=5), c, 40, line=4)
    s.fill(curve([(28, 92), (42, 86), (60, 86), (74, 92), (58, 97), (40, 97)]), ROCK, 8)
    return thing(s, 300)


# ---- crystal: ice and gems ----

def gem(s, x, y, w, h, colour, lean=0.0):
    """A standing crystal with three faces; x, y is the middle of its foot"""
    at = lambda u, v: (x + w * u + lean * h * v, y - h * v)
    pale, deep = mix(colour, WHITE, 0.45), darker(colour, 0.72)
    s.fill([at(-0.5, 0), at(-0.5, 0.74), at(-0.06, 1), at(-0.14, 0.66), at(-0.14, 0)], pale, 84, relief=0.8)
    s.fill([at(-0.14, 0), at(-0.14, 0.66), at(-0.06, 1), at(0.24, 0.7), at(0.24, 0)], colour, 88, relief=0.9)
    s.fill([at(0.24, 0), at(0.24, 0.7), at(-0.06, 1), at(0.5, 0.76), at(0.5, 0)], deep, 80, relief=0.8)
    s.ink([at(-0.36, 0.2), at(-0.36, 0.62)], 1.1, (255, 255, 255), 190)


def ice_gems():
    s = Page(431, 100, 100)
    c = (118, 190, 232)
    gem(s, 50, 90, 25, 84, c)
    gem(s, 29, 91, 18, 50, (138, 214, 226), -0.34)
    gem(s, 71, 91, 19, 56, (112, 164, 226), 0.3)
    gem(s, 41, 94, 13, 30, (160, 222, 238), -0.12)
    gem(s, 62, 94, 12, 26, c, 0.14)
    s.fill(curve([(12, 92), (28, 87), (48, 90), (70, 87), (90, 92), (74, 97), (28, 97)]), (246, 250, 252), 8, dark=(176, 200, 226))
    pt.spark(s, 78, 18, 5, WHITE)
    return thing(s, 300)


def geode():
    s = Page(432, 100, 84)
    s.fill([(4, 74), (6, 50), (20, 28), (42, 16), (66, 17), (86, 32), (96, 54), (94, 74), (70, 80), (28, 80)], (152, 150, 176), 60, relief=1.4)
    s.fill([(16, 66), (20, 46), (38, 30), (62, 29), (80, 44), (85, 64), (66, 72), (34, 72)], (244, 234, 248), 60, line=4)
    s.fill([(22, 64), (26, 48), (41, 36), (60, 35), (74, 47), (79, 62), (64, 69), (36, 69)], (104, 70, 154), 60, line=4)
    for x, w, h, c, lean in ((33, 11, 24, (178, 132, 218), -0.2), (68, 11, 24, (178, 132, 218), 0.2), (50, 13, 36, (196, 150, 230), 0), (42, 10, 20, (222, 164, 226), -0.12), (59, 10, 19, (222, 164, 226), 0.12)):
        gem(s, x, 69, w, h, c, lean)
    pt.spark(s, 72, 34, 5, (255, 246, 206))
    gem(s, 10, 82, 9, 18, (178, 132, 218), -0.1)
    return thing(s, 220)


def snow_pine():
    s = Page(433, 84, 100)
    s.fill([(37.6, 94), (39.6, 80), (45, 80), (47, 94)], BARK, 86)
    for i, (top, low, w) in enumerate(((44, 86, 34), (25, 65, 27), (5, 43, 20))):
        edge = [(42 + w * (1 - 2 * j / 10), low - 5 * abs(1 - 2 * j / 10) ** 1.6 - (5 if j % 2 else 0)) for j in range(11)]
        s.fill([(42, top), *edge], (96, 168, 172), 84, dark=(44, 98, 134), light=(186, 226, 220), relief=1.2)
        h = low - top
        drip = [(42 + w * u, top + h * v) for u, v in ((0.62, 0.62), (0.46, 0.72), (0.36, 0.54), (0.18, 0.7), (0.04, 0.52), (-0.14, 0.72), (-0.28, 0.55), (-0.46, 0.74), (-0.62, 0.62))]
        s.fill(curve([(42, top - 1), *drip], steps=5), (250, 252, 254), 60, dark=(176, 204, 232), relief=1.1)
    s.fill(curve([(16, 94), (30, 88), (52, 89), (68, 94), (52, 98), (30, 98)]), (250, 252, 254), 8, dark=(176, 204, 232))
    return thing(s)


def snow_rock():
    """A boulder under snow, with icicles"""
    s = Page(434, 100, 80)
    c = (150, 164, 200)
    gem(s, 87, 72, 12, 34, (138, 214, 226), 0.16)
    s.fill([(6, 72), (10, 44), (26, 24), (52, 14), (74, 28), (86, 50), (88, 72), (60, 76), (24, 76)], c, 58, relief=1.4)
    for x, h in ((22, 15), (32, 11), (44, 18), (56, 12), (67, 16), (76, 11)):
        s.fill([(x - 3, 40), (x + 3, 40), (x, 42 + h)], (186, 226, 244), 88, line=4)
    s.fill(curve([(8, 42), (22, 22), (50, 8), (74, 20), (88, 44), (78, 46), (70, 41), (60, 47), (50, 41), (38, 47), (28, 41), (18, 47)], steps=7), (250, 252, 254), 30, dark=(176, 204, 232), relief=1.2)
    s.fill(curve([(2, 74), (20, 69), (50, 72), (80, 69), (97, 74), (70, 79), (30, 79)]), (250, 252, 254), 8, dark=(176, 204, 232))
    return thing(s, 210)


# ---- circuit: friendly machines ----

STEEL, TEAL = (148, 164, 192), (72, 178, 186)


def bulb_lamp():
    s = Page(441, 60, 100)
    s.fill([(27, 92), (28, 46), (33, 46), (34, 92)], STEEL, 88, relief=1.3)
    for y in (58, 72):
        s.box(25.6, y, 9.8, 3, TEAL, angle=4, line=4)
    s.fill(curve([(16, 96), (18, 90), (30, 87), (43, 90), (45, 96)], steps=6), SLATE, 6)
    s.fill(curve([(30, 4), (43, 9), (48, 21), (42, 32), (36, 40), (24, 40), (18, 32), (12, 21), (17, 9)]), (255, 230, 130), pd.away_from(240, 160), light=(255, 252, 214), dark=(244, 178, 66), relief=1.2)
    s.ink([(26, 40), (24, 24), (28, 28), (30, 22), (32, 28), (36, 24), (34, 40)], 1.1, (214, 116, 48), 240)
    for y in (40, 44):
        s.box(23, y, 14, 4, (190, 198, 214), angle=6, line=4)
    s.ink(curve([(33, 88), (50, 80), (46, 66), (54, 60)], False), 1.6, (226, 92, 92), 250)
    s.oval(54, 58, 2.6, colour=(226, 92, 92), line=4)
    return thing(s, 300)


def cog(s, x, y, r, n, colour, turn=0.0):
    pts = []
    for i in range(n):
        for da, k in ((-0.30, 0.78), (-0.2, 1), (0.2, 1), (0.30, 0.78)):
            a = turn + 2 * math.pi * (i + da) / n
            pts.append((x + r * k * math.cos(a), y + r * k * math.sin(a)))
    s.fill(pts, colour, 50, relief=1.3)
    s.oval(x, y, r * 0.54, colour=mix(colour, WHITE, 0.4))
    s.oval(x, y, r * 0.24, colour=SLATE)
    for i in range(5):
        a = turn + 2 * math.pi * i / 5
        s.oval(x + r * 0.4 * math.cos(a), y + r * 0.4 * math.sin(a), r * 0.055, colour=SLATE, line=0)


def cogs():
    s = Page(442, 100, 92)
    s.fill([(26, 84), (36, 46), (46, 46), (54, 84)], WOOD, 86)
    cog(s, 40, 38, 33, 10, (248, 170, 84))
    cog(s, 78, 60, 18, 8, TEAL, 0.2)
    cog(s, 73, 23, 13, 7, (238, 130, 150), 0.3)
    s.fill([(8, 88), (12, 80), (90, 80), (94, 88)], STEEL, 5)
    for x in (18, 50, 84):
        s.oval(x, 84, 1.4, colour=SLATE, line=0)
    return thing(s, 230)


def wind_wheel():
    s = Page(443, 100, 104)
    s.fill([(43, 98), (47.4, 42), (52.6, 42), (57, 98)], WHITE, 88, dark=(160, 176, 206), relief=1.4)
    for i, c in enumerate(((240, 128, 108), (250, 208, 88), TEAL)):
        k = math.radians(-78 + i * 120)
        u, n = (math.cos(k), math.sin(k)), (-math.sin(k), math.cos(k))
        at = lambda d, w: (50 + u[0] * d + n[0] * w, 42 + u[1] * d + n[1] * w)
        s.fill(curve([at(4, -2.6), at(14, -7), at(30, -5), at(40, 0), at(30, 2.6), at(14, 3.4), at(4, 2.6)], steps=7), c, math.degrees(k), relief=1.3)
        s.ink([at(6, 0), at(34, -0.6)], 0.6, darker(c, 0.66), 190)
    s.oval(50, 42, 5.4, colour=STEEL)
    s.oval(50, 42, 2, colour=WHITE, line=3)
    s.box(45.8, 78, 8.4, 11, SLATE, angle=88, line=4)
    s.fill([(50.6, 79.4), (47.4, 84.4), (49.8, 84.4), (49, 88), (52.6, 82.8), (50.2, 82.8)], YELLOW, 80, line=3)
    s.fill(curve([(26, 98), (38, 93), (62, 93), (74, 98), (60, 102), (40, 102)]), GRASS, 78)
    return thing(s)


def robot():
    s = Page(444, 92, 100)
    blue = (118, 178, 222)
    s.ink([(46, 14), (46, 5)], 1.6, SLATE, 250)
    s.oval(46, 5.4, 3.6, colour=RED)
    for x in (33, 53):
        s.box(x, 78, 7, 12, STEEL, angle=88)
        s.fill(curve([(x - 4, 96), (x - 2, 89), (x + 8, 89), (x + 11, 96)], steps=5), SLATE, 6)
    for sx in (-1, 1):
        arm = curve([(46 + sx * 22, 54), (46 + sx * 33, 50 if sx > 0 else 60), (46 + sx * 36, 38 if sx > 0 else 72)], False)
        s.ink(arm, 6.4, press=245)
        s.ink(arm, 5, STEEL, 255)
        s.oval(*arm[-1], 5, colour=TEAL)
    s.fill(curve([(24, 50), (28, 45), (64, 45), (68, 50), (67, 76), (62, 81), (30, 81), (25, 76)], steps=5), blue, 60, relief=1.4)
    s.fill(curve([(20, 20), (26, 14), (66, 14), (72, 20), (72, 38), (66, 44), (26, 44), (20, 38)], steps=5), blue, 60, relief=1.3)
    s.fill(curve([(26, 22), (31, 19), (61, 19), (66, 22), (66, 35), (61, 39), (31, 39), (26, 35)], steps=5), (238, 248, 250), 40, line=4)
    for x in (36, 56):
        s.oval(x, 27.6, 4.2, 4.8, (66, 50, 52), line=3)
        s.oval(x - 1.3, 25.8, 1.5, colour=WHITE, line=0)
    s.ink(curve([(41, 34), (46, 36.4), (51, 34)], False), 1.0, pd.GRAPHITE, 240)
    for x in (30, 62):
        s.oval(x, 33.4, 3, 1.8, PINK, line=0, solid=0.6)
    s.fill([(46 + 9 * math.cos(math.radians(a)) * k, 62 + 9 * math.sin(math.radians(a)) * k) for a, k in ((-90 + i * 36, 1 if i % 2 == 0 else 0.5) for i in range(10))], YELLOW, 40)
    for x, c in ((34, RED), (40, (142, 200, 130)), (52, SKY), (58, ORANGE)):
        s.oval(x, 75.6, 1.6, colour=c, line=3)
    return thing(s, 270)


# ---- meadow: flowers and bees ----

def big_leaf(s, x, y, ex, ey, wide, c=LEAF):
    mx, my, dx, dy = (x + ex) / 2, (y + ey) / 2, ex - x, ey - y
    s.fill(curve([(x, y), (mx - dy * wide, my + dx * wide), (ex, ey), (mx + dy * wide, my - dx * wide)], steps=8), c, math.degrees(math.atan2(dy, dx)) + 30, relief=1.2)
    s.ink([(x, y), (ex - dx * 0.12, ey - dy * 0.12)], 0.6, darker(c, 0.62), 190)


def sunflower():
    s = Page(451, 84, 104)
    stem = [(42, 36), (43, 64), (41, 100)]
    s.ink(stem, 4.4, darker(LEAF, 0.6), 250, True)
    s.ink(stem, 3.2, LEAF, 250, True)
    big_leaf(s, 42, 84, 14, 70, 0.3)
    big_leaf(s, 43, 76, 70, 60, 0.3, (126, 190, 88))
    for ring, r, w, c in ((0.0, 32, 6.4, (246, 178, 58)), (0.5, 28, 6, (252, 210, 84))):
        for i in range(14):
            k = 2 * math.pi * (i + ring) / 14
            u, n = (math.cos(k), math.sin(k)), (-math.sin(k), math.cos(k))
            at = lambda d, q: (42 + u[0] * d + n[0] * q, 36 + u[1] * d + n[1] * q)
            s.fill(curve([at(8, -2), at(r * 0.66, -w * 0.7), at(r, 0), at(r * 0.66, w * 0.7), at(8, 2)], steps=5), c, math.degrees(k), line=4)
    s.oval(42, 36, 13.4, colour=(156, 104, 66), relief=1.4)
    for i in range(46):
        a, r = i * 2.4, 1.75 * i ** 0.5
        s.oval(42 + r * math.cos(a), 36 + r * math.sin(a), 0.7, colour=(104, 66, 50), line=0)
    s.oval(57, 44, 4, 3, YELLOW)  # a bee
    s.ink([(56, 41.6), (56, 46.4)], 1, DARK, 240)
    s.oval(56, 40, 3, 2, (226, 242, 250), line=3)
    return thing(s, 300)


def daisies():
    s = Page(452, 100, 92)
    for x, y, w in ((14, 88, -10), (34, 89, 6), (58, 89, -7), (80, 88, 9), (90, 88, 4)):
        big_leaf(s, x, y, x + w, y - 24, 0.2, (126, 190, 88))
    for x, y, r, c in ((26, 90, 15, WHITE), (76, 90, 14, (250, 160, 120)), (50, 90, 18, (244, 156, 186)), (90, 90, 8, (250, 214, 96)), (10, 90, 8, (176, 150, 222))):
        tall = {15: 48, 14: 42, 18: 70, 8: 24}[r]
        s.ink([(x, y), (x + 1, y - tall)], 2, darker(LEAF, 0.7), 245)
        s.flower(x, y, r, c, tall, 9 if r > 10 else 6, False)
    return thing(s, 230)


def apple_tree():
    s = Page(453, 100, 100)
    s.fill(curve([(38, 96), (43, 82), (43, 52), (57, 52), (57, 82), (63, 96), (50, 94)], steps=7), BARK, 87, relief=1.2)
    for x, y, r, c in ((25, 44, 19, (126, 190, 88)), (75, 44, 19, LEAF), (36, 24, 19, LEAF), (65, 23, 19, (126, 190, 88)), (50, 38, 22, (142, 200, 92))):
        s.clump(x, y, r, c)
    for x, y in ((22, 40), (36, 24), (58, 18), (48, 40), (74, 36), (64, 50), (32, 52), (84, 48)):
        s.oval(x, y, 4.2, colour=(230, 74, 72), light=(255, 190, 170), line=4)
        s.ink([(x, y - 3.6), (x + 1, y - 6)], 0.8, BARK, 240)
    for x in (76, 85):
        s.oval(x, 92, 4, colour=(230, 74, 72), light=(255, 190, 170), line=4)
    return thing(s)


def beehive():
    s = Page(454, 92, 92)
    straw = (246, 200, 96)
    for x in (24, 62):
        s.box(x, 74, 6, 16, BARK, angle=88)
    s.box(12, 70, 68, 6, WOOD, angle=4)
    for y, w, h in ((60, 29, 11), (46, 27, 11), (32, 22, 11), (20, 14, 9)):
        s.fill(curve([(46 - w, y), (46 - w * 0.9, y - h * 0.6), (46, y - h * 0.8), (46 + w * 0.9, y - h * 0.6), (46 + w, y), (46 + w * 0.9, y + h * 0.7), (46, y + h * 0.9), (46 - w * 0.9, y + h * 0.7)], steps=6), straw, 8, dark=(206, 134, 58), relief=1.3)
        for i in range(-3, 4):
            s.ink([(46 + w * i * 0.24 - 1, y - h * 0.44), (46 + w * i * 0.24 + 1, y + h * 0.5)], 0.5, (196, 130, 62), 180)
    s.oval(46, 60, 7, 6.4, (92, 62, 54))
    for x, y, t in ((80, 28, 1), (13, 34, -1), (72, 52, -1)):
        s.oval(x - t, y - 5, 3.4, 2.6, (226, 242, 250), line=3)
        s.oval(x + t * 2, y - 4.6, 3, 2.4, (226, 242, 250), line=3)
        s.oval(x, y, 6, 4.2, YELLOW)
        for d in (-1.6, 1.6):
            s.ink([(x + d, y - 3.4), (x + d, y + 3.4)], 1.4, DARK, 240)
        s.oval(x + t * 4, y - 1, 0.8, colour=DARK, line=0)
    s.flower(86, 90, 4, PINK, 9)
    return thing(s, 230)


# ---- ruins: old sandstone, ivy, a sleeping guard ----

OLD, OLD_DEEP = (236, 212, 168), (166, 128, 98)


def ivy(s, pts, n):
    line = curve(pts, False)
    s.ink(line, 1.2, darker(LEAF, 0.62), 245)
    for i in range(n):
        x, y = line[int((i + 0.5) / n * (len(line) - 1))]
        t = -1 if i % 2 else 1
        s.fill(curve([(x, y), (x + t * 2.4, y - 3.6), (x + t * 7, y - 1), (x + t * 3, y + 3)], steps=5), (LEAF, (126, 190, 88))[i % 2], 30, line=4)


def column():
    s = Page(461, 74, 100)
    s.fill([(22, 86), (22, 22), (28, 14), (33, 21), (39, 11), (46, 17), (52, 26), (52, 86)], OLD, 88, dark=OLD_DEEP, relief=1.4)
    for x in (30, 37, 44):
        s.ink([(x, 28), (x + 0.6, 56), (x, 84)], 1.2, (198, 160, 120), 210)
    s.ink([(22, 48), (30, 51), (36, 47), (44, 52), (52, 49)], 0.8, OLD_DEEP, 220)
    s.box(16, 84, 42, 6, OLD, angle=4, dark=OLD_DEEP)
    s.box(11, 90, 52, 7, mix(OLD, STONE, 0.3), angle=4, dark=OLD_DEEP)
    ivy(s, [(14, 92), (24, 74), (48, 66), (50, 50), (28, 40), (26, 28)], 12)
    s.fill([(60, 97), (58, 86), (66, 80), (72, 88), (71, 97)], OLD, 50, dark=OLD_DEEP)
    return thing(s, 290)


def arch():
    s = Page(462, 100, 100)
    for x in (10, 70):
        for i, y in enumerate((78, 62, 46)):
            s.box(x + (i % 2), y, 20, 16, mix(OLD, STONE, 0.2 * (i % 2)), angle=80, dark=OLD_DEEP, relief=0.9)
        s.box(x - 3, 92, 26, 5, OLD, angle=4, dark=OLD_DEEP)
    for i in range(7):
        if i == 5:
            continue  # one stone fell out long ago
        a, b = math.pi * i / 7, math.pi * (i + 1) / 7
        ring = lambda r, t: (50 - r * math.cos(t), 46 - r * math.sin(t))
        s.fill([ring(20, a), ring(40, a), ring(41, (a + b) / 2), ring(40, b), ring(20, b)], mix(OLD, STONE, 0.24 * (i % 2)), math.degrees(a), dark=OLD_DEEP, relief=0.9)
    s.fill([(40, 96), (38, 86), (48, 82), (56, 88), (55, 96)], mix(OLD, STONE, 0.24), 50, dark=OLD_DEEP)
    s.oval(50, 13, 4.6, colour=(250, 208, 96), line=4)
    ivy(s, [(12, 92), (24, 70), (14, 52), (20, 30), (34, 14)], 11)
    return thing(s)


def pot():
    s = Page(463, 84, 92)
    clay = (232, 142, 92)
    for sx in (-1, 1):
        handle = curve([(42 + sx * 13, 20), (42 + sx * 27, 22), (42 + sx * 24, 38)], False)
        s.ink(handle, 5.4, press=245)
        s.ink(handle, 4, clay, 255)
    shape = [(30, 14), (54, 14), (52, 26), (68, 42), (70, 58), (58, 80), (52, 88), (32, 88), (26, 80), (14, 58), (16, 42), (32, 26)]
    s.fill(curve(shape), clay, 70, dark=(164, 74, 62), relief=1.4)
    s.fill(curve([(14.6, 46), (42, 52), (69.4, 46), (70, 56), (42, 63), (14, 56)], steps=7), TEAL, 8, line=4)
    zig = [(17 + i * 5, 51.6 + 2.6 * math.sin(math.pi * i / 10) + (2.6 if i % 2 else -1)) for i in range(11)]
    s.ink(zig, 1.2, CREAM, 245)
    for i in range(7):
        s.oval(25 + i * 5.7, 70 + 2 * math.sin(math.pi * i / 6), 1.8, colour=YELLOW, line=3)
    s.oval(42, 14, 14.6, 4, mix(clay, WHITE, 0.2))
    s.oval(42, 14, 10, 2.2, (122, 62, 56), line=3)
    s.ink([(54, 28), (57, 36), (53, 41)], 0.8, (142, 66, 56), 220)
    s.stones(((72, 88, 5), (12, 89, 4)), OLD)
    return thing(s, 210)


def guard():
    """A stone cat that has slept here for a very long time"""
    s = Page(464, 92, 96)
    c, deep = mix(OLD, STONE, 0.45), (142, 126, 122)
    s.fill(curve([(20, 84), (18, 66), (28, 52), (64, 52), (74, 66), (72, 84)], steps=6), c, 80, dark=deep, relief=1.3)
    for sx in (-1, 1):
        s.fill([(46 + sx * 10, 24), (46 + sx * 22, 8), (46 + sx * 26, 32)], c, 70, dark=deep)
        s.fill([(46 + sx * 15, 24), (46 + sx * 20.6, 15), (46 + sx * 22.6, 28)], mix(CORAL, STONE, 0.5), 70, line=0)
    s.fill(curve([(46, 18), (64, 22), (74, 38), (66, 54), (46, 60), (26, 54), (18, 38), (28, 22)]), c, 60, dark=deep, relief=1.3)
    for sx in (-1, 1):
        s.ink(curve([(46 + sx * 7, 38), (46 + sx * 13, 42), (46 + sx * 19, 38)], False), 1.5, (92, 78, 82), 245)
        for y in (47, 51):
            s.ink([(46 + sx * 16, y), (46 + sx * 26, y - 1 + (y - 47))], 0.6, deep, 220)
        s.fill(curve([(46 + sx * 5, 84), (46 + sx * 5, 72), (46 + sx * 13, 68), (46 + sx * 19, 74), (46 + sx * 19, 84)], steps=6), c, 86, dark=deep)
    s.fill([(43, 45), (49, 45), (46, 48.6)], (206, 132, 124), 80, line=4)
    pt.smile(s, 46, 51, 4)
    s.fill([(46, 23), (51, 29), (46, 35), (41, 29)], TEAL, 60, line=4)
    s.box(12, 84, 68, 9, OLD, angle=4, dark=OLD_DEEP)
    for x in (22, 36, 50, 64):
        s.ink([(x, 87), (x + 3, 90), (x + 6, 87)], 0.9, OLD_DEEP, 220)
    s.fill(curve([(20, 26), (28, 19), (37, 22), (33, 29), (26, 32), (24, 40), (19, 36)], steps=6), MOSS, 60, line=4)
    fern(s, 82, 94, 15, blades=(-150, -112, -74))
    return thing(s, 240)


# ---- market ----

def stall():
    s = Page(471, 104, 100)
    for x in (13, 87):
        s.box(x - 2, 30, 4.6, 64, BARK, angle=88)
    s.fill([(16, 34), (88, 34), (88, 58), (16, 58)], (250, 226, 184), 86, line=4, dark=(210, 160, 116))
    s.bunting(18, 38, 86, 38, 5, (TEAL, YELLOW, PINK, SKY), 7)
    for i, (x, c) in enumerate(((22, RED), (30, RED), (26, RED), (43, ORANGE), (52, ORANGE), (47.5, ORANGE), (65, (142, 200, 92)), (74, (142, 200, 92)), (69.5, (142, 200, 92)), (84, PURPLE))):
        s.oval(x, 54.6 if i % 3 != 2 else 48.6, 5, colour=c, line=4, light=mix(c, WHITE, 0.6))
    s.fill([(8, 60), (96, 60), (92, 92), (12, 92)], WOOD, 88, relief=0.9)
    s.boards([(12, 92), (92, 92), (96, 60), (8, 60)], WOOD, 4)
    s.box(5, 57, 94, 6, mix(WOOD, WHITE, 0.2), angle=4)
    s.fill([(38, 68), (66, 68), (66, 84), (38, 84)], CREAM, 6, line=4)
    s.oval(52, 76.4, 5, colour=RED, line=4)
    s.ink([(52, 71.6), (54, 69.6)], 1, darker(LEAF, 0.7), 240)
    s.awning(12, 8, 80, 22, RED, WHITE, 8, 6)
    s.box(10, 5.6, 84, 4, BARK, angle=4)
    return thing(s)


def barrel():
    s = Page(472, 84, 92)
    for x, y, c in ((26, 24, RED), (42, 20, (142, 200, 92)), (58, 24, RED), (34, 28, (250, 208, 88)), (50, 28, RED)):
        s.oval(x, y, 9, colour=c, light=mix(c, WHITE, 0.6), relief=1.3)
        s.ink([(x, y - 7), (x + 2, y - 12)], 1.1, BARK, 245)
    s.fill(blob(48, 9.4, 4.4, 2.2, rot=-0.3), LEAF, 20, line=4)
    s.fill(curve([(16, 32), (42, 36), (68, 32), (74, 58), (67, 86), (42, 90), (17, 86), (10, 58)], steps=7), (196, 138, 86), 88, relief=1.4, dark=(112, 66, 54))
    for u in (-0.6, -0.22, 0.2, 0.58):
        s.ink([(42 + u * 26, 35), (42 + u * 33, 58), (42 + u * 25, 88)], 0.7, (112, 70, 54), 220, True)
    for y, w in ((44, 31), (74, 30.4)):
        s.fill([*curve([(42 - w, y - 2.6), (42, y + 1.6), (42 + w, y - 2.6)], False), *curve([(42 + w, y + 3.4), (42, y + 7.6), (42 - w, y + 3.4)], False)], STEEL, 6)
        for x in (-20, 0, 20):
            s.oval(42 + x, y + 3.6 - abs(x) * 0.12, 1.1, colour=SLATE, line=0)
    return thing(s, 220)


def crate():
    s = Page(473, 104, 80)
    for x, y in ((22, 30), (40, 27), (59, 27), (79, 30), (31, 17), (50, 14), (69, 17)):
        s.oval(x, y, 11, colour=(250, 160, 66), light=(255, 224, 150), dark=(218, 100, 44), relief=1.3)
        s.oval(x - 2, y - 5, 1.2, 0.8, (150, 104, 58), line=0)
    s.fill(blob(59, 5.6, 6, 2.8, rot=-0.4), LEAF, 20, line=4)
    s.fill([(6, 34), (98, 34), (92, 74), (12, 74)], darker(WOOD, 0.6), 6)
    for i, y in enumerate((34, 48, 62)):
        k = i * 2
        s.fill([(5 + k, y), (99 - k, y), (97.4 - k, y + 11.4), (6.6 + k, y + 11.4)], (WOOD, mix(WOOD, WHITE, 0.16), WOOD)[i], 4, relief=0.9)
    for x, l in ((14, 1), (84, -1)):
        s.fill([(x - 3, 34), (x + 7, 34), (x + 7 + l * 2, 74), (x - 3 + l * 4, 74)], mix(WOOD, BARK, 0.25), 88)
        for y in (39, 53, 67):
            s.oval(x + 2 + l * (y - 34) * 0.07, y, 1.1, colour=SLATE, line=0)
    s.fill(curve([(52, 61), (43, 54), (45, 47), (52, 50), (59, 47), (61, 54)], steps=6), (240, 122, 110), 50, line=4)
    return thing(s, 220)


def lantern_post():
    s = Page(474, 84, 100)
    s.fill([(15, 95), (17, 8), (23, 8), (25, 95)], BARK, 88, relief=1.3)
    s.fill([(12, 12), (76, 9), (76, 14.4), (12, 18)], BARK, 4)
    s.ink([(23, 34), (40, 16)], 3, darker(BARK, 0.7), 250)
    s.ink([(23, 34), (40, 16)], 1.8, BARK, 250)
    for x, y, c, d in ((62, 36, (238, 98, 84), (188, 46, 62)), (42, 52, (252, 196, 84), (226, 128, 54))):
        s.ink([(x, 14), (x, y - 13)], 0.8, DARK, 245)
        s.fill(curve([(x - 6, y - 12), (x + 6, y - 12), (x + 13, y), (x + 6, y + 12), (x - 6, y + 12), (x - 13, y)]), c, 88, dark=d, light=(255, 238, 170), relief=1.3)
        for k in (-0.62, 0, 0.62):
            s.ink([(x + 6 * k, y - 11.6), (x + 13 * k, y), (x + 6 * k, y + 11.6)], 0.6, d, 200, True)
        for yy in (y - 14, y + 11):
            s.box(x - 6, yy, 12, 3, YELLOW, angle=4, line=4)
        for q in (-3, 0, 3):
            s.ink([(x + q, y + 14), (x + q, y + 21)], 0.9, d, 240)
    s.stones(((13, 94, 6), (29, 95, 5), (21, 96, 6)))
    return thing(s, 300)


# ---- lighthouse: a windy harbour ----

def lighthouse():
    s = Page(481, 84, 104)
    s.fill([(4, 98), (8, 88), (20, 82), (34, 84), (58, 82), (72, 86), (80, 98), (56, 101), (22, 101)], (178, 174, 184), 60, relief=1.4)
    pt.tower(s, 42, 86, 22, 18, 11, 3, (232, 92, 84))
    s.door(42, 86, 10, 17, (92, 120, 170))
    for y in (46, 60):
        s.window(39.4, y, 5.2, 6, glass=GLOW)
    s.ink([(14, 97), (22, 95), (30, 97)], 1, WHITE, 230, True)
    return thing(s)


def signpost():
    s = Page(482, 92, 100)
    s.fill([(42, 96), (43, 8), (49, 8), (50, 96)], BARK, 88, relief=1.3)
    s.oval(46, 7, 4, colour=RED)
    for y, t, c in ((16, 1, (250, 208, 110)), (36, -1, (150, 208, 226)), (56, 1, (246, 176, 160))):
        m = lambda pts: [(46 + t * x, y + q) for x, q in pts]
        s.fill(m([(-28, 1), (28, 0), (40, 8), (28, 16), (-28, 15)]), c, 5, relief=1.1)
        for x in (-22, 22):
            s.oval(46 + t * x, y + 8, 1, colour=DARK, line=0)
    s.fill(curve(pd.star(44, 24, 6.4, -80, 0.5), steps=3), WHITE, 40, line=4)
    s.fill(curve([(32, 44), (40, 39), (50, 40), (56, 44), (62, 39), (62, 49), (56, 44), (50, 48), (40, 49)], steps=5), WHITE, 6, line=4)  # to the fish
    s.fill([(40, 64), (54, 64), (51, 69), (43, 69)], WHITE, 6, line=4)  # to the boats
    s.fill([(46, 63), (46, 58), (53, 63)], WHITE, 60, line=4)
    s.stones(((38, 95, 6), (54, 96, 7), (46, 97, 5)))
    s.fill(curve([(60, 14), (64, 7), (72, 5), (78, 9), (86, 10), (78, 14), (70, 17)], steps=6), WHITE, 20, dark=(170, 180, 206))  # a gull on the top board
    s.fill([(61, 9), (55, 10.6), (61, 12)], ORANGE, 5, line=3)
    s.oval(64.6, 9, 1, colour=DARK, line=0)
    return thing(s, 280)


def anchor():
    return pd.fit(pt.anchor(), 230)


def sail_boat():
    s = Page(484, 100, 100)
    s.box(48, 6, 3.6, 66, BARK, angle=88)
    s.fill(curve([(54, 8), (72, 28), (88, 62), (70, 65), (54, 64)], steps=7), WHITE, 70, dark=(172, 196, 226), relief=1.2)
    s.fill(curve([(45, 16), (32, 38), (16, 60), (32, 63), (45, 62)], steps=7), (250, 208, 100), 110, relief=1.2)
    for q in ([(55, 30), (74, 32)], [(55, 46), (82, 48)]):
        s.ink(q, 2.6, (236, 112, 100), 210)
    s.fill(curve([(49, 6), (40, 3), (32, 7), (40, 9), (49, 11)], steps=5), RED, 10, line=4)
    s.fill(curve([(6, 66), (30, 71), (70, 71), (96, 64), (88, 84), (74, 92), (28, 92), (14, 84)], steps=7), (92, 152, 214), 8, relief=1.4)
    s.fill([(7, 66), (30, 71), (70, 71), (95, 64.4), (94, 69.4), (70, 76), (30, 76), (9, 71)], WHITE, 6, line=4)
    for x in (32, 50, 68):
        s.oval(x, 82, 3.2, colour=(238, 248, 250), line=4)
    s.fill(curve([(2, 92), (16, 88), (30, 93), (46, 88), (62, 93), (78, 88), (98, 92), (84, 98), (16, 98)], steps=6), (150, 214, 226), 6, dark=(70, 150, 192))
    return thing(s, 280)


# ---- the buddy who runs along ----

def buddy():
    """The blue hedgehog with a star on its head, walking towards us"""
    s = Page(480, 106, 108)
    blue, deep, face, skin = (134, 190, 232), (62, 104, 172), (255, 240, 214), (246, 206, 160)
    s.fill(curve([(37, 84), (47, 86), (46, 97), (40, 103), (29, 102), (30, 96), (36, 93)], steps=7), skin, 80)  # the foot in front
    s.fill(curve([(56, 84), (66, 82), (72, 89), (78, 93), (74, 99), (65, 97), (58, 92)], steps=7), darker(skin, 0.9), 60)
    n, spikes = 27, []
    for i in range(n * 2 + 1):
        a = math.radians(66 + 306 * i / (n * 2))
        r = (49 if i % 4 == 1 else 45) if i % 2 else 35
        spikes.append((50 + r * math.cos(a + 0.05), 57 + r * 0.95 * math.sin(a + 0.05)))
    s.fill(spikes, blue, pd.away_from(400, 480), dark=deep, light=(214, 236, 250), relief=1.3)
    for i in range(17):
        a = math.radians(150 + 240 * i / 16)
        s.ink([(50 + 30 * math.cos(a), 56 + 29 * math.sin(a)), (50 + 36 * math.cos(a), 56 + 35 * math.sin(a))], 0.7, deep, 200)
    s.fill(curve([(50, 60), (65, 64), (71, 77), (65, 89), (50, 93), (35, 89), (29, 77), (35, 64)]), face, 86, relief=1.1)
    for sx in (-1, 1):
        s.oval(50 + sx * 21, 36, 5, colour=blue, dark=deep)
        s.oval(50 + sx * 21, 36.6, 2.7, colour=(248, 190, 190), line=3)
    s.fill(curve([(50, 35), (60, 33), (69, 38), (74, 47), (72, 57), (62, 65), (51, 67), (39, 65), (28, 57), (26, 47), (31, 38), (40, 33)]), face, pd.away_from(400, 200), relief=1.1)
    s.fill([(28, 40), (30, 28), (40, 22), (60, 22), (70, 28), (72, 40), (65, 35), (62, 43), (56, 35), (51, 44), (45, 35), (39, 43), (36, 35)], blue, 88, dark=deep, light=(214, 236, 250))
    for x, r in ((39.6, 5), (63, 4.8)):
        s.oval(x, 47, r, r * 1.16, (66, 50, 52), line=3)
        s.oval(x - r * 0.3, 47 - r * 0.42, r * 0.36, colour=WHITE, line=0)
    for x in (31, 71):
        s.oval(x, 54, 4.4, 2.8, PINK, line=0, solid=0.6)
    s.oval(52, 51, 3.4, 2.6, (72, 56, 64), line=4)
    s.fill(curve([(44, 55.4), (52, 57), (60, 55), (57, 61.6), (51, 63), (46, 61)], steps=6), (166, 62, 74), 10, line=4)
    s.fill(curve([(48, 61), (52, 58.8), (56, 60.6), (52, 62.4)], steps=5), (244, 138, 146), 10, line=0)
    s.fill(curve([(31, 69), (24, 73), (17, 71), (15, 76), (21, 80), (31, 78)], steps=7), skin, 20)
    s.fill(curve([(68, 68), (76, 66), (82, 59), (87, 62), (83, 71), (71, 77)], steps=7), skin, 150)
    s.fill(curve(pd.star(50, 17, 16, -86, 0.52), steps=3), (252, 206, 72), 40, dark=(226, 146, 46), light=(255, 246, 180), relief=1.3)
    return s.done(220, 24)


# ---- picnic food ----

def strawberry():
    s = Page(501)
    s.fill(curve([(50, 24), (70, 22), (86, 34), (84, 54), (69, 78), (50, 92), (31, 78), (16, 54), (14, 34), (30, 22)]), (232, 74, 78), pd.away_from(400, 80), dark=(160, 34, 62), light=(255, 176, 160), relief=1.3)
    for x, y in ((28, 42), (43, 46), (58, 45), (73, 42), (34, 57), (50, 60), (66, 57), (42, 72), (58, 72), (50, 83)):
        s.fill(blob(x, y, 1.5, 2.5), (255, 226, 140), 90, line=3)
    for a in (-168, -140, -40, -12, 160, 20, 90):
        k = math.radians(a)
        s.fill(curve([(50, 22), (50 + 13 * math.cos(k) - 5 * math.sin(k), 24 + 6 * math.sin(k) + 4.6 * abs(math.cos(k))), (50 + 29 * math.cos(k), 27 + 11 * math.sin(k)), (50 + 13 * math.cos(k) + 5 * math.sin(k), 24 + 6 * math.sin(k) - 4.6 * abs(math.cos(k)))], steps=6), LEAF, a, line=4)
    s.ink([(50, 23), (52, 15), (58, 10)], 2.8, darker(LEAF, 0.6), 250, True)
    s.ink([(50, 23), (52, 15), (58, 10)], 1.6, LEAF, 250, True)
    return small(s)


def sandwich():
    s = Page(502, 104, 92)
    bread, crust = (252, 226, 170), (206, 140, 82)

    def slab(y):
        s.fill([(8, y), (96, y + 6), (96, y + 15), (8, y + 9)], crust, 6)
        s.fill([(8, y), (54, y - 40), (96, y + 6)], bread, 30, light=(255, 248, 222), relief=0.7)
    slab(70)
    s.fill(curve([(5, 70), (16, 66), (28, 72), (42, 68), (56, 74), (70, 71), (84, 77), (99, 74), (97, 82), (84, 83), (70, 80), (54, 82), (40, 77), (26, 79), (12, 75)], steps=6), (140, 200, 92), 80, dark=(72, 140, 70))
    s.fill([(9, 62), (96, 67), (96, 73), (72, 72), (62, 80), (52, 71), (9, 67)], (252, 200, 80), 8)
    for x, y in ((24, 60), (48, 61.6), (76, 63.4)):
        s.oval(x, y, 13, 4, (232, 84, 76))
    slab(48)
    for x, y in ((40, 40), (52, 28), (56, 42), (70, 46), (28, 46)):
        s.oval(x, y, 1.2, 0.9, (226, 178, 116), line=0)
    return small(s)


def cupcake():
    s = Page(503)
    cup, icing = (112, 176, 214), (250, 170, 194)
    n = 8
    zig = [(22 + 56 * i / (n * 2), 58 + (2.4 if i % 2 else 0)) for i in range(n * 2 + 1)]
    s.fill([*zig, (70, 93), (50, 95), (30, 93)], cup, 86, relief=1.3)
    for i in range(1, n):
        s.ink([(22 + 56 * i / n, 60), (30 + 40 * i / n, 93)], 0.9, darker(cup, 0.62), 200)
    for pts in ([(14, 56), (20, 46), (34, 43), (66, 43), (80, 46), (86, 56), (74, 63), (62, 60), (50, 65), (38, 60), (26, 63)], [(24, 44), (30, 33), (50, 30), (70, 33), (76, 44), (62, 51), (38, 51)], [(36, 32), (42, 22), (52, 16), (60, 23), (64, 32), (50, 37)]):
        s.fill(curve(pts, steps=8), icing, 14, dark=(214, 96, 146), light=(255, 230, 232), relief=1.4)
    for x, y, a, c in ((28, 52, 20, YELLOW), (43, 55, -40, SKY), (60, 53, 30, WHITE), (75, 53, -20, (142, 200, 130)), (38, 41, 50, WHITE), (55, 43, -10, YELLOW), (66, 40, 60, SKY), (45, 30, -30, (142, 200, 130)), (55, 26, 30, YELLOW)):
        k = math.radians(a)
        s.band([(x - 1.9 * math.cos(k), y - 1.9 * math.sin(k)), (x + 1.9 * math.cos(k), y + 1.9 * math.sin(k))], 1.5, c)
    s.ink([(52, 10), (56, 4), (62, 2)], 1.1, darker(LEAF, 0.6), 240, True)
    s.oval(51, 14, 7, colour=(226, 62, 74), light=(255, 180, 170), relief=1.4)
    return small(s)


def carrot():
    s = Page(504)
    for ex, ey in ((58, 6), (72, 6), (84, 12), (92, 24), (94, 36)):
        big_leaf(s, 66, 32, ex, ey, 0.24, (112, 178, 82))
    s.fill(curve([(58, 26), (70, 28), (76, 40), (62, 60), (36, 82), (12, 94), (8, 91), (20, 68), (40, 40)]), (248, 146, 62), 40, dark=(204, 88, 44), light=(255, 212, 140), relief=1.4)
    for x, y, d in ((52, 38, 9), (62, 48, -8), (38, 54, 9), (47, 66, -8), (25, 72, 6)):
        s.ink([(x, y), (x + d, y + d * 0.6)], 0.9, (196, 92, 48), 210)
    return small(s)


def apple():
    s = Page(505)
    s.fill(curve([(50, 28), (66, 20), (84, 28), (88, 50), (76, 78), (60, 92), (50, 88), (40, 92), (24, 78), (12, 50), (16, 28), (34, 20)]), (230, 74, 72), pd.away_from(400, 160, 90), dark=(156, 34, 58), light=(255, 180, 150), relief=1.4)
    s.fill(blob(28, 40, 5, 9, rot=0.4), (255, 226, 210), 70, line=0, solid=0.7)
    s.ink([(50, 32), (50, 20), (55, 9)], 3.6, darker(BARK, 0.6), 250, True)
    s.ink([(50, 32), (50, 20), (55, 9)], 2.2, BARK, 250, True)
    big_leaf(s, 53, 19, 80, 8, 0.3)
    return small(s)


def cheese():
    s = Page(506, 104, 88)
    c = (252, 208, 92)
    s.fill([(8, 44), (64, 12), (96, 34), (96, 38)], mix(c, WHITE, 0.4), 24, relief=0.7)
    s.fill([(8, 44), (96, 38), (96, 74), (8, 80)], c, 84, dark=(222, 150, 54), relief=1.2)
    for x, y, rx, ry in ((28, 58, 8, 7), (54, 68, 6, 5), (68, 51, 8, 6), (86, 64, 5, 6), (46, 49, 3.6, 3), (16, 71, 3.6, 3.4)):
        s.oval(x, y, rx, ry, (226, 160, 62), dark=(190, 118, 44), line=4)
    s.oval(62, 27, 6, 2.6, (232, 172, 76), line=4)
    return small(s)


def cucumber():
    s = Page(507, 104, 92)
    skin, flesh = (98, 164, 84), (222, 240, 176)
    s.fill(curve([(6, 26), (18, 12), (40, 16), (70, 32), (92, 48), (84, 70), (62, 66), (30, 48), (10, 40)]), skin, 28, dark=(42, 104, 70), light=(176, 214, 120), relief=1.4)
    for pts in (((14, 24), (40, 30), (66, 46)), ((26, 18), (50, 28), (74, 42))):
        s.ink(pts, 1.2, (186, 216, 130), 190, True)
    for x, y, r in ((80, 60, 15), (44, 70, 17)):
        s.oval(x, y, r, colour=skin, dark=(42, 104, 70))
        s.oval(x, y, r * 0.84, colour=flesh, line=3)
        for i in range(7):
            a = 2 * math.pi * i / 7
            s.fill(blob(x + r * 0.44 * math.cos(a), y + r * 0.44 * math.sin(a), r * 0.15, r * 0.07, rot=a), (250, 246, 206), 40, line=2)
    return small(s)


def grapes():
    s = Page(508)
    c = (154, 104, 190)
    s.ink([(50, 26), (50, 12), (60, 5)], 4, darker(BARK, 0.6), 250, True)
    s.ink([(50, 26), (50, 12), (60, 5)], 2.6, BARK, 250, True)
    s.fill(curve([(48, 20), (36, 24), (30, 17), (18, 18), (22, 9), (17, 2), (30, 5), (38, 2), (42, 10)], steps=6), LEAF, 40, relief=1.2)
    for row, (y, n) in enumerate(((30, 4), (43, 5), (56, 4), (69, 3), (82, 2), (91, 1))):
        for i in range(n):
            s.oval(50 + (i - (n - 1) / 2) * 16, y, 9, colour=mix(c, (110, 84, 184), 0.3 * ((i + row) % 2)), light=(226, 196, 242), dark=(92, 50, 138), relief=1.4)
            s.oval(47 + (i - (n - 1) / 2) * 16, y - 3.4, 1.8, 1.4, WHITE, line=0, solid=0.8)
    return small(s)


def kiwi():
    s = Page(509, 104, 88)
    s.fill(curve([(8, 42), (18, 18), (42, 8), (60, 18), (62, 44), (46, 66), (22, 66)]), (170, 124, 78), 40, dark=(108, 70, 50), relief=1.3)
    s.oval(64, 50, 33, 32, (160, 114, 72))
    s.oval(64, 50, 30, 29, (152, 204, 84), angle=pd.away_from(512, 400), light=(206, 234, 130), relief=0.8, line=3)
    for i in range(22):
        a = 2 * math.pi * i / 22
        s.ink([(64 + 12 * math.cos(a), 50 + 11 * math.sin(a)), (64 + 26 * math.cos(a), 50 + 25 * math.sin(a))], 0.7, (210, 234, 146), 170)
        s.fill(blob(64 + 13.6 * math.cos(a + 0.12), 50 + 12.6 * math.sin(a + 0.12), 2, 1, rot=a), (62, 48, 50), 40, line=0)
    s.oval(64, 50, 8.6, 7.6, (248, 246, 214), line=0)
    return small(s)


def banana():
    s = Page(510)
    for pts, c in (([(26, 8), (34, 12), (34, 40), (50, 64), (78, 76), (94, 74), (93, 82), (70, 92), (42, 84), (22, 58), (20, 30)], (248, 196, 66)), ([(28, 8), (36, 9), (46, 34), (64, 52), (86, 56), (96, 52), (96, 60), (80, 70), (56, 66), (38, 46), (30, 26)], (252, 216, 88))):
        s.fill(curve(pts), c, 50, dark=(216, 142, 50), light=(255, 246, 180), relief=1.4)
    s.ink([(34, 22), (46, 46), (66, 61), (86, 63)], 0.9, (206, 146, 60), 200, True)
    s.fill([(24, 12), (26, 3), (35, 3), (37, 12), (31, 15)], (150, 112, 62), 88)
    for x, y in ((95, 56), (93, 78)):
        s.oval(x, y, 2.6, 3.4, (122, 88, 62), line=3)
    return small(s)


def cookie():
    s = Page(511, 100, 100)
    s.fill(blob(50, 50, 42, 40, n=18, wob=0.025), (226, 168, 102), 30, dark=(164, 102, 60), light=(250, 216, 158), relief=1.3)
    for x, y, r in ((34, 30, 6), (58, 26, 5), (74, 42, 6), (50, 48, 6.6), (28, 54, 5), (68, 66, 6.4), (42, 72, 6), (24, 40, 2.6), (56, 82, 3.4), (80, 58, 2.8)):
        s.fill(blob(x, y, r, r * 0.86, n=8, wob=0.12), (112, 68, 54), 50, line=4)
        s.oval(x - r * 0.3, y - r * 0.3, r * 0.24, colour=(190, 142, 116), line=0)
    for x, y in ((44, 36), (62, 52), (38, 58), (54, 66), (66, 34)):
        s.ink([(x, y), (x + 4, y + 2)], 0.7, (176, 116, 70), 200)
    return small(s)


def blueberries():
    s = Page(512, 104, 88)
    big_leaf(s, 50, 34, 22, 10, 0.3)
    big_leaf(s, 54, 34, 82, 8, 0.3, (126, 190, 88))
    for x, y, r in ((52, 36, 19), (26, 58, 21), (78, 58, 21), (52, 66, 20)):
        s.oval(x, y, r, colour=(98, 124, 200), dark=(48, 58, 134), light=(190, 208, 244), relief=1.4)
        s.fill(pd.star(x + 2, y - 2, r * 0.42, -80, 0.5), (56, 62, 130), 40, line=4)
        s.oval(x - r * 0.5, y - r * 0.5, r * 0.16, r * 0.12, WHITE, line=0, solid=0.8)
    return small(s)


def milk():
    s = Page(513, 80, 100)
    s.fill([(16, 16), (64, 16), (58, 92), (54, 95), (26, 95), (22, 92)], (222, 238, 246), 86, relief=0.8)
    s.fill([(18.6, 32), (61.4, 32), (57, 90), (53, 92.6), (27, 92.6), (23, 90)], (254, 252, 246), 88, dark=(196, 206, 226), line=4)
    s.oval(40, 32, 21.4, 4.4, (255, 254, 250), line=4)
    s.oval(40, 16, 24, 4.8, (236, 246, 250), line=5, solid=0.8)
    straw = [(46, 34), (53, 9), (64, 7)]
    s.band(straw, 4, (240, 122, 140))
    for t in (0.2, 0.5, 0.8):
        x, y = 46 + 7 * t, 34 - 25 * t
        s.ink([(x - 2, y + 1), (x + 2, y - 1.6)], 1.8, WHITE, 245)
    s.ink([(26, 42), (29, 78)], 1.8, WHITE, 230)
    s.fill(curve([(40, 74), (31, 65), (33, 57), (40, 60), (47, 57), (49, 65)], steps=6), (150, 208, 236), 50, line=4)
    return small(s)


def watermelon():
    s = Page(514, 108, 84)
    arc = lambda r, k=0.98: [(54 - r * math.cos(math.pi * i / 24), 20 + r * k * math.sin(math.pi * i / 24)) for i in range(25)]
    s.fill(arc(50), (90, 164, 84), 60, dark=(40, 108, 66), relief=1.1)
    for i in range(1, 9):
        a = math.pi * i / 9
        s.ink([(54 - 45 * math.cos(a), 20 + 44 * math.sin(a)), (54 - 49 * math.cos(a), 20 + 48 * math.sin(a))], 2, (44, 112, 66), 220)
    s.fill(arc(44), (236, 246, 206), 60, line=0)
    s.fill(arc(40), (240, 92, 98), pd.away_from(432, 0), dark=(196, 48, 76), light=(255, 180, 170), line=4, relief=0.8)
    for x, y in ((30, 30), (46, 28), (62, 29), (78, 31), (38, 42), (54, 43), (70, 42), (47, 53), (62, 52)):
        s.fill(blob(x, y, 1.7, 2.7, rot=(x - 54) * -0.015), (66, 46, 50), 80, line=0)
    return small(s)


def basket():
    s = Page(515, 108, 100)
    cane = (222, 164, 98)
    s.band(curve([(18, 48), (24, 18), (54, 6), (84, 18), (90, 48)], False), 5, darker(cane, 0.84))
    s.fill(curve([(22, 48), (30, 34), (44, 38), (54, 30), (66, 38), (80, 33), (88, 48), (54, 54)], steps=6), WHITE, 40)
    for x in (32, 46, 60, 74):
        s.ink([(x, 38), (x + 2, 50)], 2.2, (240, 122, 132), 200)
    s.fill(curve([(10, 50), (54, 47), (98, 50), (92, 88), (84, 95), (54, 96), (24, 95), (16, 88)], steps=6), cane, 6, relief=1.3)
    for r in range(5):
        y = 56 + r * 8
        for c in range(9):
            x = 16 + c * 9 + (r % 2) * 4.5 + r * 0.4
            if x < 87 - r:
                s.ink([(x, y + 1.6), (x + 3, y - 1.4), (x + 6.4, y + 1.6)], 0.9, darker(cane, 0.62), 210, True)
    s.box(7, 47, 94, 7, mix(cane, WHITE, 0.2), angle=4)
    s.fill(curve([(54, 62), (43, 56), (39, 62), (43, 68)], steps=6), CORAL, 20)
    s.fill(curve([(54, 62), (65, 56), (69, 62), (65, 68)], steps=6), CORAL, 20)
    s.oval(54, 62, 3.4, colour=RED, line=4)
    return small(s)


PROPS = {
    "grove": (pine, owl_tree, toadstools, stump),
    "reef": (coral, clam, shell, seaweed),
    "volcano": (volcano, lava_rock, fire_flower, ember_tree),
    "crystal": (ice_gems, geode, snow_pine, snow_rock),
    "circuit": (bulb_lamp, cogs, wind_wheel, robot),
    "meadow": (sunflower, daisies, apple_tree, beehive),
    "ruins": (column, arch, pot, guard),
    "market": (stall, barrel, crate, lantern_post),
    "lighthouse": (lighthouse, signpost, anchor, sail_boat),
}
FOOD = (strawberry, sandwich, cupcake, carrot, apple, cheese, cucumber, grapes, kiwi, banana, cookie, blueberries, milk, watermelon, basket)
JOBS = {
    **{f"scene/prop-{b}-{i}": f for b, fs in PROPS.items() for i, f in enumerate(fs, 1)},
    **{f"picnic/{f.__name__}": f for f in FOOD},
    "scene/buddy": buddy,
}


def run(name):
    pd.save(JOBS[name](), name, 82)


if __name__ == "__main__":
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, sys.argv[1:] or list(JOBS)))

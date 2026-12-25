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


def thing(s):
    return s.done(320, 17)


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
    s = Town(401, 84, 100)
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
    s = Town(402, 100, 100)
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
    s = Town(403, 100, 96)
    s.stones(((14, 90, 5),))
    toadstool(s, 76, 92, 36, 42, CORAL, ((-0.4, 0.24, 0.15), (0.2, 0.4, 0.17), (0.55, 0.14, 0.13), (0.02, 0.12, 0.11)), 1.5)
    toadstool(s, 41, 92, 68, 84, RED, ((-0.62, 0.15, 0.13), (-0.3, 0.38, 0.15), (0.16, 0.24, 0.17), (0.34, 0.45, 0.11), (0.68, 0.14, 0.12), (-0.14, 0.09, 0.09)))
    toadstool(s, 17, 93, 20, 25, ORANGE, ((-0.3, 0.26, 0.17), (0.3, 0.2, 0.19)), -1)
    for x in (31, 50):
        s.tuft(x, 94, 1.8)
    return thing(s)


def stump():
    s = Town(404, 102, 88)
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
    return thing(s)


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
    s = Town(411, 100, 100)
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
    return thing(s)


def clam():
    s = Town(412, 104, 97)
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
    return thing(s)


# ---- the buddy who runs along ----

def buddy():
    """The blue hedgehog with a star, in full run"""
    s = Town(480, 100, 104)
    blue, deep, face = (134, 190, 232), (62, 104, 172), (255, 240, 214)
    for pts in ([(38, 84), (30, 90), (24, 97), (17, 93), (22, 87), (32, 78)], [(60, 82), (70, 88), (80, 88), (86, 93), (78, 97), (66, 96), (54, 88)]):
        s.fill(curve(pts, steps=7), (246, 206, 160), 30)
    n, spikes = 25, []
    for i in range(n * 2 + 1):
        a = math.radians(74 + 236 * i / (n * 2))
        r = (45 if i % 4 == 1 else 41) if i % 2 else 32
        spikes.append((50 + r * math.cos(a + (0.1 if i % 2 else 0)), 57 + r * 0.94 * math.sin(a + (0.1 if i % 2 else 0))))
    s.fill(spikes + [(74, 40), (72, 80)], blue, pd.away_from(56 * 8, 60 * 8), dark=deep, light=(214, 236, 250), relief=1.3)
    for ring, m in ((25, 13), (33, 17)):
        for i in range(m):
            a = math.radians(100 + 190 * i / (m - 1))
            s.ink([(50 + ring * math.cos(a), 57 + ring * 0.94 * math.sin(a)), (50 + (ring + 6) * math.cos(a + 0.1), 57 + (ring + 6) * 0.94 * math.sin(a + 0.1))], 0.7, deep, 200)
    s.fill(curve([(50, 60), (66, 60), (74, 72), (70, 86), (56, 91), (42, 85), (40, 72)]), face, 86, relief=1.1)
    s.fill(curve([(56, 28), (72, 27), (84, 37), (91, 47), (86, 56), (74, 64), (56, 64), (45, 55), (44, 40)]), face, pd.away_from(300, 200), relief=1.1)
    s.oval(47, 37, 6, colour=blue, dark=deep)
    s.oval(47.6, 37.6, 3.2, colour=(248, 190, 190), line=3)
    s.oval(91, 46, 3.2, 2.7, (72, 56, 64), line=4)
    for x, y, r in ((62, 43, 4.4), (78, 41, 4)):
        s.oval(x, y, r, r * 1.16, (66, 50, 52), line=3)
        s.oval(x - r * 0.2, y - r * 0.42, r * 0.36, colour=WHITE, line=0)
    s.oval(58, 53, 4.4, 2.8, PINK, line=0, solid=0.6)
    s.fill(curve([(68, 52), (76, 53.6), (84, 51), (81, 58), (74, 59.4)], steps=6), (166, 62, 74), 10, line=4)
    s.fill(curve([(72, 57), (76, 55.6), (80, 56.6), (76, 59)], steps=5), (244, 138, 146), 10, line=0)
    s.fill(curve([(68, 70), (78, 66), (87, 68), (88, 73), (79, 75), (69, 77)], steps=7), (246, 206, 160), 10)
    s.fill(curve([(47, 70), (40, 76), (33, 78), (33, 73), (39, 69), (45, 65)], steps=7), (246, 206, 160), 40)
    s.fill(curve(pd.star(57, 17, 15, -82, 0.52), steps=3), (252, 206, 72), 40, dark=(226, 146, 46), light=(255, 246, 180), relief=1.3)
    return s.done(220, 24)


# ---- picnic food ----

def strawberry():
    s = Town(501)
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
    s = Town(502, 104, 92)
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
    s = Town(503)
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


def basket():
    s = Town(515, 108, 100)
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
    "reef": (coral, clam),
}
FOOD = (strawberry, sandwich, cupcake, basket)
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

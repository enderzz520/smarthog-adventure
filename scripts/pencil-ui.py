#!/usr/bin/env python3
"""
Small pictures for buttons and labels, seen at 24 to 60 px: few big shapes, strong colours, no tiny details.
The pencil is Fine in pencil-draw.py; the squared paper (Small) comes from pencil-pets.py.

Run: uv run --with pillow --with numpy python3 scripts/pencil-ui.py [name ...]
"""
import importlib.util, math, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

spec = importlib.util.spec_from_file_location("pencil_pets", Path(__file__).with_name("pencil-pets.py"))
pets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pets)
pen, Small, star_at, INK, GOLD, GOLD_DEEP = pets.pen, pets.Small, pets.star_at, pets.INK, pets.GOLD, pets.GOLD_DEEP
WOOD, WOOD_DEEP, LEAF, LEAF_DEEP = (190, 134, 86), pets.WOOD_DEEP, (112, 176, 92), pets.LEAF_DEEP


# ---- the bar at the bottom ----

def nav_today():
    t = Small(100, 100, 501)
    for i in range(10):
        a = math.tau * i / 10
        at = lambda r, turn: (50 + r * math.cos(a + turn), 50 + r * math.sin(a + turn))
        t.shape([at(31, -0.24), at(49, 0), at(31, 0.24)], (240, 142, 58), math.degrees(a), (180, 84, 30), bulge=4)
    t.disc(50, 50, 32, colour=(253, 206, 74), deep=(214, 132, 40), bulge=12, line=7)
    for x in (39, 61):
        t.disc(x, 45, 3.6, 4.6, INK, bulge=1, line=0)
    t.line([(37, 57), (43, 64), (50, 66), (57, 64), (63, 57)], INK, 26)
    return t.cut(160, 28)


def nav_islands():
    t = Small(100, 96, 502)
    t.soft([(4, 80), (26, 72), (50, 70), (76, 72), (96, 80), (84, 92), (50, 94), (16, 92)], (92, 176, 214), 6, (38, 104, 154), bulge=6, line=6)
    t.soft([(20, 78), (36, 67), (52, 64), (70, 68), (82, 78), (52, 84)], (246, 212, 134), 10, (196, 144, 70), bulge=6, line=6)
    t.shape([(46, 72), (49, 52), (55, 32), (63, 34), (58, 54), (57, 72)], WOOD, 4, WOOD_DEEP, bulge=3, line=6)
    for x, y, long, lean in ((59, 32, 42, -112), (59, 32, 42, 112), (59, 32, 36, -62), (59, 32, 36, 62), (59, 33, 30, 0)):
        t.leaf(x, y, long, 19, lean, LEAF)
    return t.cut(160, 28)


def nav_library():
    t = Small(100, 92, 503)
    for y, x0, x1, c, deep in ((64, 6, 92, (226, 96, 84), (140, 40, 48)), (38, 14, 96, (92, 160, 206), (36, 88, 142)), (12, 4, 86, (118, 182, 100), (48, 106, 60))):
        t.shape([(x0, y), (x1, y), (x1, y + 24), (x0, y + 24)], c, 4, deep, bulge=5, line=7)
        t.shape([(x0 + 20, y + 5), (x1 + 1, y + 5), (x1 + 1, y + 19), (x0 + 20, y + 19)], (253, 248, 232), 2, (206, 190, 160), bulge=2, line=5)
        t.line([(x0 + 24, y + 12), (x1 - 3, y + 12)], (190, 176, 152), 6)
    return t.cut(160, 28)


def nav_play():
    t = Small(104, 78, 504)
    c, deep = (150, 122, 206), (84, 58, 140)
    t.soft([(24, 10), (52, 14), (80, 10), (95, 24), (101, 56), (92, 72), (78, 66), (66, 52), (38, 52), (26, 66), (12, 72), (3, 56), (9, 24)], c, 30, deep, bulge=11, relief=1.2, line=7)
    t.shape([(26, 20), (34, 20), (34, 28), (42, 28), (42, 36), (34, 36), (34, 44), (26, 44), (26, 36), (18, 36), (18, 28), (26, 28)], (253, 248, 236), 50, (200, 190, 210), bulge=2, line=5)
    t.disc(68, 37, 6.5, colour=(250, 206, 84), deep=GOLD_DEEP, bulge=2)
    t.disc(82, 27, 6.5, colour=(240, 112, 104), deep=(150, 44, 56), bulge=2)
    return t.cut(160, 28)


def nav_parent():
    t = Small(100, 66, 505)
    gold, deep = (244, 190, 72), (170, 104, 30)
    t.shape([(46, 27), (96, 27), (96, 58), (86, 58), (86, 48), (80, 48), (80, 55), (70, 55), (70, 39), (46, 39)], gold, 6, deep, bulge=4, line=7)
    ring = [(27 + 24 * math.cos(math.tau * i / 40), 33 + 26 * math.sin(math.tau * i / 40)) for i in range(40)]
    hole = [(27 + 10 * math.cos(math.tau * i / 40), 33 + 11 * math.sin(math.tau * i / 40)) for i in range(40)]
    t.shape(ring, gold, 60, deep, holes=[t.at(hole)], bulge=7, relief=1.2, line=7)
    t.shine([(9, 28), (14, 18), (22, 12)], 14)
    return t.cut(160, 28)


# ---- after a stage ----

def xp():
    """Growing up: two arrows on a violet badge"""
    t = Small(88, 96, 506)
    t.soft([(44, 3), (64, 11), (83, 14), (82, 48), (70, 76), (44, 93), (18, 76), (6, 48), (5, 14), (24, 11)], (156, 126, 214), 60, (84, 58, 146), bulge=11, relief=1.2, line=7)
    for y in (22, 46):
        t.shape([(44, y), (66, y + 21), (66, y + 33), (44, y + 14), (22, y + 33), (22, y + 21)], (255, 226, 120), 40, GOLD_DEEP, bulge=3, line=6)
    return t.cut(160, 28)


def star():
    t = Small(100, 96, 507)
    star_at(t, 50, 51, 48, (253, 202, 66), (206, 122, 32), bulge=12, inner=0.52, relief=1.2, line=7)
    t.shine([(40, 33), (46, 18)], 15)
    return t.cut(220, 26)


def star_empty():
    """The same star before it is coloured in"""
    t = Small(100, 96, 507)
    star_at(t, 50, 51, 48, (236, 234, 230), (190, 188, 190), bulge=8, inner=0.52, relief=0.6, line=7)
    return t.cut(220, 26)


# ---- pencil strokes to lay over any flat colour ----

def hatch():
    """See-through and without a seam: pale where the paper shows, dark where the pencil pressed. Used by src/minigames/pencil.ts"""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    n, rng = 256, np.random.default_rng(509)
    tone = np.zeros((n, n), np.float32)
    for angle, count, press in ((58, 670, 0.62), (74, 400, 0.42), (49, 400, 0.5)):
        for sign in (-1, 1):
            big = Image.new("L", (n * 3, n * 3))
            d = ImageDraw.Draw(big)
            for x, y, size, jig, bow in zip(rng.integers(0, n, count), rng.integers(0, n, count), rng.uniform(26, 74, count), rng.normal(0, 5, count), rng.uniform(-3, 3, count)):
                a = math.radians(angle + jig)
                ux, uy, v = math.cos(a) * size / 2, math.sin(a) * size / 2, int(rng.integers(70, 200))
                for ox in (0, n, 2 * n):
                    for oy in (0, n, 2 * n):
                        d.line([(x + ox - ux, y + oy - uy), (x + ox - math.sin(a) * bow, y + oy + math.cos(a) * bow), (x + ox + ux, y + oy + uy)], fill=v, width=2)
            tone += sign * press * np.asarray(big.filter(ImageFilter.GaussianBlur(0.7)).crop((n, n, 2 * n, 2 * n)), np.float32) / 255
    # The paper's tooth, from noise that wraps round
    noise = Image.fromarray(np.tile(rng.integers(0, 256, (n, n), np.uint8), (3, 3))).filter(ImageFilter.GaussianBlur(1.0)).crop((n, n, 2 * n, 2 * n))
    grain = np.asarray(noise, np.float32)
    tone = tone - tone.mean() + (grain - grain.mean()) / grain.std() * 0.13
    colour = np.where(tone[..., None] > 0, np.float32((255, 253, 244)), np.float32((58, 46, 84)))
    alpha = np.clip(np.where(tone > 0, tone * 0.85, -tone * 0.27), 0, 0.6)
    return Image.fromarray(np.dstack([colour, alpha * 255]).astype(np.uint8), "RGBA")


JOBS = {f.__name__: f for f in (nav_today, nav_islands, nav_library, nav_play, nav_parent, xp, star, star_empty, hatch)}


def run(name):
    pen.save(JOBS[name](), f"ui/{name}", 84)


if __name__ == "__main__":
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, [n for n in JOBS if not sys.argv[1:] or n in sys.argv[1:]]))

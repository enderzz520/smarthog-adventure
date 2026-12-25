#!/usr/bin/env python3
"""
Pencil pictures for the bridge-building islands (src/game/bridgeRoad.ts): water, boards and things on the road.
Same hand as scripts/pencil-draw.py. Output: public/assets/pencil/bridge/

Run: uv run --with pillow --with numpy python3 scripts/pencil/bridge.py [name ...]
"""
import importlib.util, sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("pencil_draw", Path(__file__).resolve().parent.parent / "pencil-draw.py")
P = importlib.util.module_from_spec(spec)
spec.loader.exec_module(P)
from PIL import Image

Sheet, curve, dense, blob, star = P.Sheet, P.curve, P.dense, P.blob, P.star
WOOD, FRESH, SEA, SHALLOW, FOAM = (236, 190, 118), (255, 214, 92), (92, 188, 206), (138, 213, 223), (242, 250, 250)


def water():
    s = Sheet(760, 760, seed=201, opaque=True)
    page = [(-30, -30), (790, -30), (790, 790), (-30, 790)]
    s.scribble(page, SEA, 4, 12, 18)
    s.scribble(page, SHALLOW, 176, 26, 14, strength=0.7)
    s.scribble(page, (62, 158, 186), 2, 70, 9, strength=0.6)
    for i in range(15):
        x, y = P.random.uniform(40, 640), 30 + i * 48
        s.line(curve([(x, y), (x + 28, y - 11), (x + 56, y), (x + 84, y - 11), (x + 112, y)], False), FOAM, 8, 1, 1)
    return P.mirror_y(s.image().convert("RGB").resize((384, 384), Image.Resampling.LANCZOS))


def plank():
    """One freshly laid board: brighter than the old boardwalk, with a star nail at each end"""
    s = Sheet(1000, 250, seed=202)
    s.shape(dense([(20, 26), (980, 22), (984, 222), (16, 228)]), FRESH, angle=3, line=12, dark=(236, 160, 50))
    for x in (250, 520):
        s.line(curve([(x, 120), (x + 80, 106), (x + 170, 126), (x + 250, 116)], False), (206, 142, 52), 9, 1, 2)
    for x in (92, 908):
        s.shape(dense(star(x, 124, 52), 8), P.RED, line=6, shade=False, gap=8)
    return s.image().resize((512, 128), Image.Resampling.LANCZOS)


def rock():
    s = Sheet(700, 640, seed=203)
    P.rock(s, 350, 560, 300, 440, (150, 152, 162))
    s.line(curve([(230, 230), (290, 330), (250, 430)], False), P.INK, 9, 1, 3)
    s.line(curve([(430, 200), (400, 300), (470, 380)], False), P.INK, 8, 1, 3)
    s.shape(blob(210, 520, 70, 30), P.GREEN, line=6, shade=False, gap=8)
    return P.fit(P.trim(s.image()), 230)


def flat(shape_fn, seed, h=380, size=300):
    s = Sheet(900, h, seed=seed)
    shape_fn(s)
    return P.fit(P.trim(s.image()), size)


def puddle():
    def draw(s):
        s.shape(curve([(60, 200), (150, 90), (330, 110), (470, 60), (680, 80), (840, 180), (780, 290), (560, 270), (420, 330), (200, 300)]), SEA, angle=6, line=9)
        s.line(curve([(240, 180), (330, 160), (420, 180)], False), FOAM, 12, 1, 2)
        s.line(curve([(520, 170), (600, 152), (690, 172)], False), FOAM, 12, 1, 2)
    return flat(draw, 204)


def raft():
    def draw(s):
        for i in range(5):  # logs side by side, seen from behind and above
            x = 90 + i * 146
            s.shape(dense([(x + 26 - i * 8, 40), (x + 150 - i * 14, 40), (x + 140, 300), (x - 6, 300)]), P.BROWN, angle=84, line=9, dark=(104, 66, 40))
            s.shape(blob(x + 66, 306, 72, 40), WOOD, line=8, shade=False, gap=9)
        for y in (110, 230):
            s.line([(90 - (y - 40) * 0.1, y), (450, y + 6), (800 + (y - 40) * 0.1, y)], (250, 240, 214), 24, 2, 3)
            s.line([(90 - (y - 40) * 0.1, y + 14), (450, y + 20), (800 + (y - 40) * 0.1, y + 14)], P.INK, 5, 1, 2)
    return flat(draw, 205, 400, 360)


def stone():
    def draw(s):
        s.shape(blob(450, 220, 400, 130, n=14), (120, 124, 138), angle=20, line=9)
        s.shape(blob(450, 170, 390, 126, n=14), (206, 208, 214), angle=12, line=10, dark=(160, 164, 176))
    return flat(draw, 206)


def lily(lit):
    def draw(s):
        pad = [(450 + 400 * P.math.cos(a), 200 + 140 * P.math.sin(a)) for a in P.np.linspace(-1.25, 4.6, 40)] + [(450, 190)]
        s.shape(dense(pad), P.YELLOW if lit else P.GREEN, angle=14, line=10, dark=P.ORANGE if lit else None)
        for a in (0.2, 0.9, 1.6, 2.3, 3.0, 3.8):
            s.line([(450, 192), (450 + 300 * P.math.cos(a), 198 + 104 * P.math.sin(a))], P.darker(P.ORANGE if lit else P.GREEN), 7, 1, 2)
        if lit:
            s.shape(dense(star(450, 180, 110), 8), P.WHITE, line=8, shade=False, gap=60)
    return flat(draw, 207)


def wave():
    s = Sheet(1000, 620, seed=208)
    body = curve([(20, 600), (40, 330), (140, 150), (320, 60), (520, 80), (640, 190), (560, 210), (500, 290), (560, 400), (720, 470), (980, 600)])
    s.shape(body, SEA, angle=34, line=11, dark=(52, 140, 170))
    for x, y, r in ((150, 140, 64), (270, 74, 70), (410, 60, 74), (550, 104, 66), (630, 190, 50)):
        s.shape(blob(x, y, r), FOAM, line=8, shade=False, gap=60)
    s.line(curve([(170, 540), (190, 380), (300, 250), (420, 240)], False), FOAM, 18, 2, 3)
    return P.fit(P.trim(s.image()), 300)


def sign():
    """Points right; the game mirrors it for the left"""
    s = Sheet(760, 760, seed=209)
    s.shape(dense([(330, 300), (400, 300), (408, 740), (322, 740)]), P.BROWN, angle=84, line=9)
    s.shape(dense([(60, 90), (520, 84), (720, 220), (522, 352), (58, 346)]), P.YELLOW, angle=62, line=12, dark=P.ORANGE)
    s.line([(150, 220), (480, 218)], P.INK, 34, 2, 3)
    s.line([(400, 140), (500, 218), (404, 300)], P.INK, 34, 2, 3)
    return P.fit(P.trim(s.image()), 230)


def finish():
    s = Sheet(1400, 760, seed=210)
    for x, c in ((60, P.RED), (1270, P.TEAL)):
        s.shape(dense([(x, 120), (x + 70, 120), (x + 76, 740), (x - 6, 740)]), c, angle=80, line=10)
        s.shape(blob(x + 35, 90, 56), P.YELLOW, line=9, dark=P.ORANGE)
    cloth = curve([(120, 150), (700, 210), (1290, 150), (1284, 380), (700, 440), (126, 380)])
    s.shape(cloth, FOAM, angle=20, line=11, shade=False, gap=60)
    for i in range(7):
        x = 210 + i * 163
        dip = 58 * P.math.sin(P.math.pi * (x - 120) / 1170)
        s.shape(dense(star(x, 268 + dip, 74), 8), (P.RED, P.ORANGE, P.YELLOW, P.GREEN, P.SKY, P.PURPLE, P.PINK)[i], line=7, shade=False, gap=9)
    return P.fit(P.trim(s.image()), 720)


JOBS = {f.__name__: f for f in (water, plank, rock, puddle, raft, stone, wave, sign, finish)} | {"lily": lambda: lily(False), "lily-lit": lambda: lily(True)}

if __name__ == "__main__":
    for name in sys.argv[1:] or JOBS:
        P.save(JOBS[name](), f"bridge/{name}", 82)

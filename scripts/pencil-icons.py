#!/usr/bin/env python3
"""
The pictures that stand in for emoji on the children's pages, all on one sheet, so a page asks for one file.
Drawn like pencil-ui.py: few big shapes, strong colours, still clear at 24 px. Things that already have a
picture elsewhere in the game use that same picture.

Writes public/assets/pencil/ui/icons.webp, icons-2.webp and src/ui/iconSheet.ts (which emoji sits in which square).
Run: uv run --with pillow --with numpy python3 scripts/pencil-icons.py
"""
import hashlib, importlib.util, inspect, math, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

spec = importlib.util.spec_from_file_location("pencil_ui", Path(__file__).with_name("pencil-ui.py"))
ui = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ui)
pets = ui.pets
pen, Small, star_at, heart_at = ui.pen, ui.Small, ui.star_at, pets.heart_at
INK, GOLD, GOLD_DEEP, WOOD, WOOD_DEEP, LEAF, LEAF_DEEP = ui.INK, ui.GOLD, ui.GOLD_DEEP, ui.WOOD, ui.WOOD_DEEP, ui.LEAF, ui.LEAF_DEEP
RED, RED_DEEP = (226, 92, 82), (140, 40, 48)
BLUE, BLUE_DEEP = (92, 160, 210), (36, 88, 146)
VIOLET, VIOLET_DEEP = (156, 126, 214), (84, 58, 146)
ORANGE, ORANGE_DEEP = (244, 150, 62), (180, 84, 30)
PINK, PINK_DEEP = (242, 150, 178), (176, 72, 112)
PAPER, PAPER_DEEP = (253, 248, 232), (204, 186, 156)
GREY, GREY_DEEP = (186, 194, 206), (100, 112, 130)
SKIN, SKIN_DEEP = (250, 208, 164), (190, 122, 82)
DARK = (92, 82, 96)

ASSETS = Path(__file__).resolve().parent.parent / "public/assets"
CELL, COLS = 96, 12
DRAWN = {}


def icon(emojis):
    def keep(f):
        DRAWN[emojis] = f
        return f
    return keep


def bar(t, x0, y0, x1, y1, w, colour, deep, line=6, **kw):
    """A stick with round ends"""
    a = math.atan2(y1 - y0, x1 - x0)
    end = lambda x, y, s: [(x + w / 2 * math.cos(a + s + k * math.pi / 8), y + w / 2 * math.sin(a + s + k * math.pi / 8)) for k in range(9)]
    t.shape(end(x1, y1, -math.pi / 2) + end(x0, y0, math.pi / 2), colour, math.degrees(a) + 20, deep, bulge=w / 3, line=line, **kw)


def arc(t, x, y, r, a0, a1, w, colour, deep):
    """A thick bent line, for sound and speech"""
    turn = [a0 + (a1 - a0) * k / 10 for k in range(11)]
    p = lambda q, a: (x + q * math.cos(a), y + q * math.sin(a))
    t.shape([p(r + w / 2, a) for a in turn] + [p(r - w / 2, a) for a in reversed(turn)], colour, 60, deep, bulge=w / 3, line=5)


def box(t, x0, y0, x1, y1, colour, deep, r=6, bulge=6, line=6, way=20, **kw):
    pts = []
    for cx, cy, s in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        pts += [(cx + r * math.cos(math.radians(s + k * 30)), cy + r * math.sin(math.radians(s + k * 30))) for k in range(4)]
    t.shape(pts, colour, way, deep, bulge=bulge, line=line, **kw)


def ring(t, x, y, r, hole, colour, deep, **kw):
    round_ = lambda q: [(x + q * math.cos(math.tau * i / 40), y + q * math.sin(math.tau * i / 40)) for i in range(40)]
    t.shape(round_(r), colour, 60, deep, holes=[t.at(round_(hole))], bulge=(r - hole) / 2.5, line=6, **kw)


def eyes(t, *at, r=3.4):
    for x, y in at:
        t.disc(x, y, r, r * 1.25, INK, bulge=1, line=0)


# ---- light, weather, sparkle ----

@icon("✨")
def sparkle(t):
    for x, y, r, c, d in ((40, 56, 40, GOLD, GOLD_DEEP), (79, 24, 20, (255, 226, 130), GOLD_DEEP), (80, 82, 14, (255, 226, 130), GOLD_DEEP)):
        t.soft([(x + (r if i % 4 == 0 else r * 0.3 if i % 2 else r) * math.cos(math.tau * i / 8), y + (r * 0.3 if i % 2 else r) * math.sin(math.tau * i / 8)) for i in range(8)], c, 50, d, bulge=r / 5, line=6)


@icon("🔥")
def fire(t):
    t.soft([(50, 4), (62, 22), (78, 36), (84, 62), (70, 88), (50, 96), (28, 90), (15, 66), (22, 42), (34, 48), (38, 24)], ORANGE, 86, (196, 62, 34), bulge=12, line=7)
    t.soft([(52, 44), (64, 60), (66, 76), (52, 90), (36, 80), (36, 66), (44, 62)], (255, 220, 96), 86, (240, 150, 40), bulge=8, line=4)


@icon("💥")
def burst(t):
    star = lambda r, q: [(50 + (r if i % 2 == 0 else q) * math.cos(math.tau * i / 20 - 1.4), 50 + (r if i % 2 == 0 else q) * math.sin(math.tau * i / 20 - 1.4)) for i in range(20)]
    t.shape(star(48, 29), (240, 98, 62), 50, (166, 44, 34), bulge=8, line=7)
    t.shape(star(31, 19), (255, 218, 92), 50, (232, 142, 40), bulge=6, line=4)


@icon("☄️")
def comet(t):
    for y0, x1, y1, c in ((26, 92, 6, (255, 190, 90)), (44, 94, 26, ORANGE), (62, 88, 52, (255, 190, 90))):
        t.shape([(34, y0 - 4), (x1, y1), (46, y0 + 18)], c, -20, ORANGE_DEEP, bulge=4, line=5)
    t.disc(35, 63, 30, colour=(170, 130, 214), deep=VIOLET_DEEP, bulge=11, line=7)
    for x, y, r in ((26, 56, 6), (44, 74, 7), (42, 50, 4)):
        t.disc(x, y, r, colour=(132, 96, 182), bulge=2, line=3)


@icon("❄️")
def snowflake(t):
    for i in range(3):
        a = math.pi * i / 3 + math.pi / 6
        dx, dy = 44 * math.cos(a), 44 * math.sin(a)
        bar(t, 50 - dx, 50 - dy, 50 + dx, 50 + dy, 9, (148, 208, 238), (56, 128, 178))
    for i in range(6):
        a = math.tau * i / 6 + math.pi / 6
        for s in (-0.8, 0.8):
            x, y = 50 + 27 * math.cos(a), 50 + 27 * math.sin(a)
            bar(t, x, y, x + 14 * math.cos(a + s), y + 14 * math.sin(a + s), 7, (148, 208, 238), (56, 128, 178), line=5)
    t.disc(50, 50, 9, colour=(226, 242, 250), deep=(56, 128, 178), bulge=3)


@icon("🌈")
def rainbow(t):
    for r, c, d in ((46, RED, RED_DEEP), (37, (250, 200, 80), GOLD_DEEP), (28, LEAF, LEAF_DEEP), (19, BLUE, BLUE_DEEP)):
        arc(t, 50, 66, r - 5, math.pi, math.tau, 10, c, d)
    for x in (18, 82):
        t.soft([(x - 16, 74), (x - 8, 62), (x + 4, 60), (x + 14, 66), (x + 16, 78), (x, 84)], (240, 246, 252), 10, (142, 172, 204), bulge=6, line=6)


@icon("☁️")
def cloud(t):
    t.soft([(8, 66), (12, 50), (26, 46), (32, 28), (52, 22), (68, 32), (74, 44), (90, 50), (93, 68), (80, 78), (50, 80), (20, 78)], (240, 246, 252), 10, (142, 172, 204), bulge=13, line=7)


@icon("⛈️")
def storm(t):
    t.shape([(56, 50), (36, 78), (48, 78), (40, 98), (68, 68), (54, 68), (66, 50)], (255, 214, 78), 80, GOLD_DEEP, bulge=3, line=6)
    t.soft([(6, 46), (12, 30), (26, 27), (34, 10), (54, 6), (70, 16), (76, 27), (91, 32), (94, 48), (80, 58), (50, 60), (18, 58)], (140, 146, 178), 10, (70, 74, 112), bulge=13, line=7)


@icon("💫")
def dizzy(t):
    t.line([(50 + (44 - i) * math.cos(0.55 * i - 0.6), 54 + (38 - i) * math.sin(0.55 * i - 0.6)) for i in range(17)], (150, 122, 206), 34)
    star_at(t, 62, 42, 32, (253, 206, 74), GOLD_DEEP, bulge=8, line=7)


@icon("💡")
def bulb(t):
    t.soft([(50, 4), (74, 12), (84, 36), (76, 54), (64, 66), (62, 76), (38, 76), (36, 66), (24, 54), (16, 36), (26, 12)], (255, 220, 92), 60, (220, 146, 40), bulge=13, line=7)
    t.line([(40, 72), (38, 46), (50, 56), (62, 46), (60, 72)], (190, 118, 36), 20)
    box(t, 35, 74, 65, 92, GREY, GREY_DEEP, r=4, bulge=4)
    t.line([(37, 83), (63, 83)], GREY_DEEP, 14)
    t.shine([(28, 40), (29, 26), (38, 16)], 24)


@icon("🚀")
def rocket(t):
    t.soft([(38, 74), (50, 98), (62, 74)], (255, 190, 72), 88, (224, 92, 40), bulge=4, line=5)
    for s in (-1, 1):
        t.shape([(50 + s * 18, 48), (50 + s * 38, 72), (50 + s * 34, 84), (50 + s * 14, 74)], RED, 60, RED_DEEP, bulge=4)
    t.soft([(50, 2), (66, 20), (71, 46), (64, 76), (36, 76), (29, 46), (34, 20)], (238, 242, 248), 86, (140, 154, 182), bulge=10, line=7)
    t.shape([(50, 3), (62, 15), (66, 25), (34, 25), (38, 15)], RED, 60, RED_DEEP, bulge=5, line=5)
    t.disc(50, 44, 11, colour=BLUE, deep=BLUE_DEEP, bulge=4)


# ---- school ----

@icon("🧮")
def abacus(t):
    for y, xs in ((26, (24, 38, 72)), (50, (28, 60, 74)), (74, (24, 38, 52))):
        t.line([(10, y), (90, y)], WOOD_DEEP, 16)
        for x in xs:
            t.disc(x, y, 7.5, 10, *{26: (RED,), 50: (BLUE,), 74: (LEAF,)}[y], bulge=4, line=5)
    for x in (4, 86):
        box(t, x, 6, x + 11, 94, WOOD, WOOD_DEEP, r=3, bulge=3, way=88)
    for y in (4, 86):
        box(t, 4, y, 97, y + 11, WOOD, WOOD_DEEP, r=3, bulge=3, way=2)


@icon("🔢")
def numbers(t):
    for x, y, c, d in ((4, 38, RED, RED_DEEP), (50, 38, BLUE, BLUE_DEEP), (27, 2, (250, 200, 80), GOLD_DEEP)):
        box(t, x, y + 6, x + 45, y + 50, c, d, r=7, bulge=6, line=7)
    w = (255, 253, 244)
    t.line([(43, 20), (50, 14), (50, 42)], w, 48, False)
    t.line([(18, 60), (27, 54), (35, 61), (30, 70), (18, 80), (36, 80)], w, 44)
    t.line([(64, 57), (74, 54), (81, 60), (73, 67), (82, 73), (76, 82), (64, 79)], w, 44)


@icon("📖")
def book(t):
    t.shape([(3, 22), (50, 30), (97, 22), (97, 84), (50, 92), (3, 84)], BLUE, 4, BLUE_DEEP, bulge=5, line=7)
    for s in (-1, 1):
        t.soft([(50, 24), (50 + s * 20, 12), (50 + s * 40, 14), (50 + s * 41, 46), (50 + s * 40, 74), (50 + s * 20, 73), (50, 84), (50, 54)], PAPER, 4, PAPER_DEEP, bulge=6, line=6)
        for y in (32, 45, 58):
            t.line([(50 + s * 10, y + 2), (50 + s * 22, y - 4), (50 + s * 33, y - 4)], (168, 150, 130), 14)


@icon("🌍🌎🌏")
def globe(t):
    t.disc(50, 50, 45, colour=(98, 176, 222), deep=BLUE_DEEP, bulge=15, line=7)
    t.soft([(20, 24), (36, 12), (52, 16), (54, 30), (42, 38), (38, 52), (24, 50), (12, 40)], LEAF, 40, LEAF_DEEP, bulge=5, line=5)
    t.soft([(58, 46), (76, 40), (88, 50), (82, 68), (68, 84), (58, 70)], LEAF, 40, LEAF_DEEP, bulge=5, line=5)
    t.soft([(26, 68), (38, 66), (44, 78), (34, 84)], LEAF, 40, LEAF_DEEP, bulge=3, line=5)


@icon("🔬")
def microscope(t):
    box(t, 14, 82, 88, 95, DARK, (50, 42, 56), r=5, bulge=4)
    t.line([(56, 20), (78, 34), (82, 58), (68, 82)], (96, 112, 140), 78)
    box(t, 20, 64, 58, 72, GREY, GREY_DEEP, r=3, bulge=3)
    bar(t, 52, 14, 34, 54, 21, BLUE, BLUE_DEEP, line=7)
    bar(t, 57, 6, 54, 12, 16, DARK, (50, 42, 56))
    t.disc(35, 60, 6, colour=(150, 210, 130), deep=LEAF_DEEP, bulge=2, line=5)


@icon("🏛️🏛")
def temple(t):
    stone, deep = (240, 222, 184), (172, 130, 84)
    for x in (16, 42, 68):
        box(t, x, 38, x + 15, 82, stone, deep, r=2, bulge=4, way=88)
    t.shape([(50, 5), (97, 32), (97, 40), (3, 40), (3, 32)], stone, 4, deep, bulge=6, line=7)
    t.disc(50, 26, 6, colour=GOLD, deep=GOLD_DEEP, bulge=2, line=4)
    box(t, 5, 80, 95, 94, stone, deep, r=2, bulge=4, way=2, line=7)


@icon("💻")
def laptop(t):
    box(t, 13, 12, 87, 68, DARK, (50, 42, 56), r=7, bulge=4, line=7)
    box(t, 21, 20, 79, 60, (142, 208, 236), BLUE_DEEP, r=3, bulge=8, line=4)
    t.line([(30, 32), (40, 40), (30, 48)], (255, 253, 244), 34, False)
    t.line([(47, 49), (62, 49)], (255, 253, 244), 34)
    t.shape([(8, 70), (92, 70), (98, 88), (2, 88)], GREY, 4, GREY_DEEP, bulge=5, line=7)


@icon("🧠")
def brain(t):
    t.soft([(50, 12), (66, 8), (82, 18), (92, 36), (94, 56), (82, 74), (66, 82), (60, 94), (50, 86), (32, 84), (14, 72), (6, 52), (10, 32), (22, 16), (36, 8)], PINK, 40, PINK_DEEP, bulge=13, line=7)
    for pts in ([(50, 14), (47, 34), (52, 54), (48, 82)], [(24, 28), (36, 32), (36, 46)], [(14, 54), (28, 56), (34, 68)], [(78, 26), (66, 32), (66, 46)], [(86, 54), (72, 56), (68, 70)]):
        t.line(pts, PINK_DEEP, 20)


@icon("🎨")
def palette(t):
    t.soft([(48, 8), (76, 12), (95, 34), (92, 60), (76, 66), (64, 68), (66, 82), (54, 93), (28, 86), (8, 66), (6, 38), (22, 16)], WOOD, 30, WOOD_DEEP, bulge=10, line=7)
    for x, y, c in ((30, 32, RED), (54, 24, (250, 206, 84)), (76, 38, BLUE), (24, 56, LEAF), (40, 73, VIOLET)):
        t.disc(x, y, 9, colour=c, bulge=4, line=5)


@icon("🗣️🗣")
def talking(t):
    t.soft([(36, 8), (56, 14), (63, 34), (72, 48), (62, 54), (60, 70), (46, 72), (46, 92), (12, 92), (14, 66), (4, 44), (12, 18)], (132, 146, 204), 60, (62, 70, 134), bulge=12, line=7)
    for r in (14, 24):
        arc(t, 68, 60, r, -0.7, 0.5, 7, ORANGE, ORANGE_DEEP)


# ---- buttons ----

def horn(t):
    t.shape([(6, 36), (24, 36), (50, 12), (50, 88), (24, 64), (6, 64)], (128, 150, 206), 86, (58, 74, 134), bulge=8, line=7)


@icon("🔊")
def sound(t):
    horn(t)
    for r in (16, 32):
        arc(t, 54, 50, r, -0.85, 0.85, 9, RED, RED_DEEP)


@icon("🔇")
def muted(t):
    horn(t)
    bar(t, 63, 35, 91, 65, 11, RED, RED_DEEP), bar(t, 91, 35, 63, 65, 11, RED, RED_DEEP)


@icon("⚙️")
def gear(t):
    pts = []
    for i in range(8):
        for d, r in ((-0.30, 34), (-0.19, 47), (0.19, 47), (0.30, 34)):
            a = math.tau * i / 8 + d
            pts.append((50 + r * math.cos(a), 50 + r * math.sin(a)))
    hole = [(50 + 14 * math.cos(math.tau * i / 30), 50 + 14 * math.sin(math.tau * i / 30)) for i in range(30)]
    t.shape(pts, (150, 166, 194), 60, (72, 86, 118), holes=[t.at(hole)], bulge=8, line=7)


def padlock(t, lift):
    pts = [(50 + 21 * math.cos(a), 32 - lift + 24 * math.sin(a)) for a in (math.pi + k * math.pi / 8 for k in range(9))]
    t.line([(29, 56), *pts, (71, 40 if lift else 56)], GREY_DEEP, 100)
    t.line([(29, 56), *pts, (71, 40 if lift else 56)], (206, 214, 224), 62)
    box(t, 14, 44, 86, 95, GOLD, GOLD_DEEP, r=9, bulge=10, line=7)
    t.disc(50, 65, 8, colour=(110, 72, 44), bulge=2, line=0)
    t.shape([(46, 66), (54, 66), (56, 83), (44, 83)], (110, 72, 44), bulge=1, line=0)


@icon("🔒")
def locked(t):
    padlock(t, 0)


@icon("🔓")
def unlocked(t):
    padlock(t, 9)


@icon("📌📍")
def pin(t):
    t.shape([(47, 58), (53, 58), (50, 98)], GREY, 88, GREY_DEEP, bulge=2, line=5)
    t.shape([(34, 14), (66, 14), (70, 44), (82, 58), (18, 58), (30, 44)], RED, 88, RED_DEEP, bulge=8, line=7)
    box(t, 26, 4, 74, 17, RED, RED_DEEP, r=5, bulge=4)


@icon("🔎🔍")
def magnifier(t):
    bar(t, 64, 64, 88, 88, 17, WOOD, WOOD_DEEP, line=7)
    t.disc(40, 40, 33, colour=(200, 232, 244), deep=(120, 180, 208), bulge=12, line=0)
    ring(t, 40, 40, 38, 27, GOLD, GOLD_DEEP)
    t.shine([(24, 42), (28, 30), (38, 24)], 34)


@icon("📅🗓️")
def calendar(t):
    box(t, 7, 13, 93, 94, PAPER, PAPER_DEEP, r=8, bulge=8, line=7)
    t.shape([(8, 36), (8, 21), (15, 13), (85, 13), (92, 21), (92, 36)], RED, 4, RED_DEEP, bulge=5, line=6)
    for x in (30, 70):
        bar(t, x, 8, x, 22, 9, GREY, GREY_DEEP, line=5)
    for i, (x, y) in enumerate([(x, y) for y in (51, 66, 81) for x in (24, 41, 59, 76)][:11]):
        t.disc(x, y, 5, colour=(BLUE, LEAF)[i == 6], bulge=2, line=3)


@icon("⏱⏱️⏰")
def stopwatch(t):
    box(t, 41, 2, 59, 16, GREY, GREY_DEEP, r=3, bulge=3)
    bar(t, 79, 20, 85, 26, 10, GREY, GREY_DEEP, line=5)
    t.disc(50, 56, 40, colour=RED, deep=RED_DEEP, bulge=8, line=7)
    t.disc(50, 56, 29, colour=PAPER, deep=PAPER_DEEP, bulge=6, line=5)
    t.line([(50, 36), (50, 57), (63, 64)], INK, 42, False)


@icon("🔄🔁")
def again(t):
    for s in (1, -1):
        p = lambda r, a: (50 + s * r * math.cos(a), 50 + s * r * math.sin(a))
        turn = [math.pi * (0.06 + 0.70 * k / 12) + math.pi for k in range(13)]
        end = turn[-1]
        t.shape([p(43, a) for a in turn] + [p(53, end), p(35, end + 0.62), p(17, end)] + [p(27, a) for a in reversed(turn)], BLUE if s > 0 else (112, 184, 120), 30, BLUE_DEEP if s > 0 else LEAF_DEEP, bulge=5, line=6)


@icon("✅")
def done(t):
    t.disc(50, 50, 45, colour=(112, 190, 104), deep=(42, 120, 62), bulge=12, line=7)
    t.line([(28, 52), (44, 68), (73, 33)], (255, 253, 244), 104, False)


@icon("⚠️⚠")
def careful(t):
    t.soft([(50, 5), (59, 12), (95, 80), (89, 92), (50, 93), (11, 92), (5, 80), (41, 12)], (255, 208, 72), 50, (214, 130, 32), bulge=10, line=8)
    t.line([(50, 34), (50, 62)], INK, 82)
    t.disc(50, 77, 5.6, colour=INK, bulge=1, line=0)


@icon("💢")
def cross_mark(t):
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.shape([(50 + sx * x, 50 + sy * y) for x, y in ((5, 46), (17, 46), (19, 19), (46, 17), (46, 5), (7, 7))], RED, 60, RED_DEEP, bulge=4, line=6)


def arrow(t, turn, colour=BLUE, deep=BLUE_DEEP):
    a = math.radians(turn)
    pts = [(0, -45), (42, 0), (20, 0), (20, 42), (-20, 42), (-20, 0), (-42, 0)]
    t.shape([(50 + x * math.cos(a) - y * math.sin(a), 50 + x * math.sin(a) + y * math.cos(a)) for x, y in pts], colour, 60 + turn, deep, bulge=9, line=8)


@icon("⬆️⬆")
def up(t): arrow(t, 0)


@icon("➡️➡")
def right(t): arrow(t, 90)


@icon("⬇️⬇")
def down(t): arrow(t, 180)


@icon("⬅️⬅")
def left(t): arrow(t, 270)


@icon("↔️")
def both_ways(t):
    t.shape([(3, 50), (32, 20), (32, 38), (68, 38), (68, 20), (97, 50), (68, 80), (68, 62), (32, 62), (32, 80)], BLUE, 30, BLUE_DEEP, bulge=8, line=8)


# ---- things to do ----

@icon("🏃")
def run(t):
    """A running shoe with speed lines"""
    for y, x in ((34, 4), (52, 0), (70, 6)):
        t.line([(x, y), (x + 17, y)], (120, 172, 214), 40)
    t.soft([(26, 26), (44, 20), (52, 36), (66, 50), (88, 56), (97, 70), (92, 80), (28, 80), (22, 60)], RED, 20, RED_DEEP, bulge=9, line=7)
    t.shape([(21, 76), (97, 76), (94, 90), (26, 90)], PAPER, 4, PAPER_DEEP, bulge=4, line=6)
    for x, y in ((47, 42), (55, 50), (64, 57)):
        t.line([(x, y), (x + 9, y - 9)], (255, 253, 244), 36)


@icon("🧩")
def puzzle(t):
    t.soft([(12, 34), (34, 34), (38, 28), (32, 14), (46, 5), (60, 14), (54, 28), (58, 34), (80, 34), (80, 54), (86, 57), (97, 52), (98, 72), (86, 70), (80, 72), (80, 94), (58, 94), (54, 86), (58, 78), (46, 70), (34, 78), (38, 86), (34, 94), (12, 94), (12, 72), (16, 64), (12, 54)], (112, 184, 120), 40, LEAF_DEEP, bulge=9, line=7)


@icon("🎉")
def party(t):
    t.shape([(10, 95), (28, 38), (62, 72)], VIOLET, 50, VIOLET_DEEP, bulge=8, line=7)
    t.line([(20, 66), (38, 84)], (255, 226, 120), 48)
    for x, y, c in ((54, 14, RED), (84, 24, BLUE), (90, 56, LEAF), (72, 42, GOLD), (34, 14, GOLD), (82, 80, PINK)):
        t.disc(x, y, 6, colour=c, bulge=3, line=5)
    t.line([(48, 44), (56, 34), (52, 26), (62, 20)], RED, 38)
    t.line([(60, 54), (72, 60), (78, 52), (86, 42)], BLUE, 38)


@icon("🗺️🗺")
def chart(t):
    for i, (x0, x1) in enumerate(((5, 35), (35, 65), (65, 95))):
        a, b = (8, 18) if i % 2 == 0 else (18, 8)
        t.shape([(x0, a), (x1, b), (x1, b + 74), (x0, a + 74)], (250, 230, 178), 80, (190, 142, 84), bulge=6, line=7)
    t.soft([(14, 34), (28, 26), (42, 38), (36, 56), (18, 54)], LEAF, 30, LEAF_DEEP, bulge=4, line=4)
    t.soft([(62, 60), (80, 56), (86, 70), (70, 78)], LEAF, 30, LEAF_DEEP, bulge=3, line=4)
    for x, y in ((44, 60), (52, 66), (58, 52), (66, 44)):
        t.disc(x, y, 2.6, colour=RED, bulge=1, line=0)
    t.line([(72, 28), (84, 40)], RED, 46), t.line([(84, 28), (72, 40)], RED, 46)


@icon("📔📒📗📘📙📕")
def notebook(t):
    box(t, 16, 5, 90, 95, ORANGE, ORANGE_DEEP, r=7, bulge=8, line=7)
    star_at(t, 57, 44, 21, (255, 232, 140), GOLD_DEEP, bulge=5, line=5)
    t.line([(40, 78), (74, 78)], (255, 240, 200), 42)
    for y in (18, 34, 50, 66, 82):
        bar(t, 10, y, 24, y, 8, GREY, GREY_DEEP, line=5)


@icon("📰")
def news(t):
    box(t, 8, 8, 92, 92, PAPER, PAPER_DEEP, r=4, bulge=6, line=7)
    t.line([(18, 22), (82, 22)], INK, 72)
    box(t, 18, 36, 48, 62, BLUE, BLUE_DEEP, r=2, bulge=4, line=4)
    for y, x in ((40, 56), (50, 56), (60, 56), (72, 18), (82, 18)):
        t.line([(x, y), (82, y)], (160, 146, 132), 28)


@icon("📋📑")
def clipboard(t):
    box(t, 12, 10, 88, 96, WOOD, WOOD_DEEP, r=7, bulge=5, line=7)
    box(t, 21, 20, 79, 88, PAPER, PAPER_DEEP, r=2, bulge=5, line=4)
    box(t, 34, 4, 66, 20, GREY, GREY_DEEP, r=5, bulge=4)
    for y in (38, 55, 72):
        t.line([(28, y), (33, y + 5), (41, y - 5)], (76, 156, 84), 42, False)
        t.line([(50, y), (72, y)], (160, 146, 132), 32)


@icon("💌✉️📨")
def letter(t):
    box(t, 4, 18, 96, 84, (253, 240, 230), (206, 160, 146), r=5, bulge=7, line=7)
    t.line([(8, 23), (50, 58), (92, 23)], (190, 128, 118), 38)
    heart_at(t, 50, 55, 19, RED, RED_DEEP, bulge=6, line=6)


@icon("💬💭")
def speech(t):
    t.soft([(50, 8), (78, 13), (95, 34), (90, 58), (68, 72), (44, 74), (30, 80), (13, 94), (18, 68), (5, 50), (7, 28), (24, 12)], (142, 204, 234), 20, BLUE_DEEP, bulge=11, line=7)
    for x in (28, 50, 72):
        t.disc(x, 42, 6, colour=(255, 253, 244), bulge=1, line=0)


@icon("🎁")
def gift(t):
    box(t, 12, 42, 88, 95, RED, RED_DEEP, r=4, bulge=7, line=7)
    box(t, 6, 27, 94, 47, RED, RED_DEEP, r=4, bulge=5, line=7)
    t.shape([(42, 27), (58, 27), (58, 95), (42, 95)], (255, 218, 110), 88, GOLD_DEEP, bulge=3, line=5)
    for s in (-1, 1):
        t.soft([(50, 26), (50 + s * 14, 6), (50 + s * 32, 4), (50 + s * 34, 18), (50 + s * 18, 26)], (255, 218, 110), 40, GOLD_DEEP, bulge=5, line=6)
    t.disc(50, 25, 7, colour=GOLD, deep=GOLD_DEEP, bulge=3, line=5)


@icon("🎄")
def fir(t):
    box(t, 42, 82, 58, 97, WOOD, WOOD_DEEP, r=2, bulge=3)
    for y, w in ((56, 42), (36, 33), (16, 24)):
        t.shape([(50, y - 8), (50 + w, y + 28), (50, y + 32), (50 - w, y + 28)], (84, 158, 92), 80, (32, 92, 58), bulge=7, line=6)
    for x, y, c in ((34, 76, RED), (62, 74, GOLD), (44, 54, BLUE), (62, 52, RED), (50, 34, GOLD)):
        t.disc(x, y, 5, colour=c, bulge=2, line=4)
    star_at(t, 50, 11, 12, GOLD, GOLD_DEEP, bulge=3, line=5)


@icon("🎅")
def santa(t):
    t.soft([(14, 50), (30, 34), (50, 30), (70, 34), (86, 50), (84, 78), (66, 95), (50, 98), (34, 95), (16, 78)], (250, 250, 248), 80, (176, 184, 200), bulge=10, line=7)
    t.disc(50, 52, 26, 18, SKIN, deep=SKIN_DEEP, bulge=8, line=4)
    t.soft([(20, 38), (24, 16), (48, 3), (74, 8), (92, 30), (86, 36), (76, 28), (80, 38)], RED, 30, RED_DEEP, bulge=9, line=7)
    bar(t, 22, 38, 78, 38, 14, (250, 250, 248), (176, 184, 200), line=6)
    t.disc(90, 38, 9, colour=(250, 250, 248), deep=(176, 184, 200), bulge=4)
    eyes(t, (39, 53), (61, 53))
    t.soft([(50, 66), (62, 62), (74, 68), (62, 75), (50, 71), (38, 75), (26, 68), (38, 62)], (250, 250, 248), 10, (176, 184, 200), bulge=4, line=5)
    t.disc(50, 61, 5.5, colour=(236, 128, 110), deep=RED_DEEP, bulge=2, line=4)


@icon("🏅🏆")
def medal(t):
    for s in (-1, 1):
        t.shape([(50 + s * 4, 46), (50 + s * 30, 3), (50 + s * 10, 3), (50 - s * 14, 40)], BLUE if s > 0 else RED, 60, BLUE_DEEP if s > 0 else RED_DEEP, bulge=4, line=6)
    t.disc(50, 66, 30, colour=GOLD, deep=GOLD_DEEP, bulge=8, line=7)
    star_at(t, 50, 66, 18, (255, 236, 150), GOLD_DEEP, bulge=4, line=5)


# ---- in a run ----

@icon("🪄")
def wand(t):
    bar(t, 12, 90, 58, 42, 12, (150, 122, 206), VIOLET_DEEP, line=7)
    star_at(t, 66, 34, 32, (255, 212, 80), GOLD_DEEP, bulge=8, line=7)
    for x, y in ((18, 40), (92, 72)):
        t.line([(x - 6, y), (x + 6, y)], GOLD_DEEP, 32), t.line([(x, y - 6), (x, y + 6)], GOLD_DEEP, 32)


@icon("⚔️⚔")
def swords(t):
    for s in (1, -1):
        X = lambda x: 50 + s * (x - 50)
        t.shape([(X(92), 5), (X(96), 20), (X(38), 72), (X(28), 62)], (214, 224, 236), 45 * s, (112, 130, 160), bulge=5, line=7)
        bar(t, X(22), 56, X(44), 78, 9, GOLD, GOLD_DEEP)
        bar(t, X(28), 72, X(12), 88, 10, RED, RED_DEEP)


@icon("🛡️🛡")
def shield(t):
    t.soft([(50, 3), (70, 12), (92, 15), (90, 48), (76, 78), (50, 97), (24, 78), (10, 48), (8, 15), (30, 12)], BLUE, 60, BLUE_DEEP, bulge=11, line=7)
    star_at(t, 50, 46, 26, (255, 226, 120), GOLD_DEEP, bulge=6, line=6)


@icon("💔")
def broken_heart(t):
    heart_at(t, 50, 48, 46, RED, RED_DEEP, bulge=12, line=7)
    t.line([(52, 18), (42, 34), (58, 46), (44, 62), (52, 84)], (255, 250, 244), 66, False)


@icon("👀")
def looking(t):
    for x in (28, 72):
        t.disc(x, 50, 21, 30, (254, 254, 252), 60, deep=(180, 190, 206), bulge=8, line=8)
        t.disc(x + 5, 54, 10, 13, INK, bulge=2, line=0)
        t.disc(x + 9, 49, 3, colour=(255, 255, 255), bulge=1, line=0)


@icon("🐾")
def paw(t):
    c, d = (176, 126, 88), (96, 60, 42)
    t.soft([(50, 46), (70, 60), (80, 80), (66, 92), (50, 88), (34, 92), (20, 80), (30, 60)], c, 40, d, bulge=9, line=7)
    for x, y in ((16, 46), (37, 22), (63, 22), (84, 46)):
        t.disc(x, y, 11, 14, c, 40, deep=d, bulge=5, line=7)


@icon("⏸⏸️")
def pause(t):
    for x in (17, 57):
        box(t, x, 10, x + 26, 90, (128, 150, 206), (58, 74, 134), r=7, bulge=7, line=7, way=80)


# ---- hands ----

def point(t, turn):
    a = math.radians(turn)
    R = lambda x, y: (50 + (x - 50) * math.cos(a) - (y - 50) * math.sin(a), 50 + (x - 50) * math.sin(a) + (y - 50) * math.cos(a))
    stick = lambda x0, y0, x1, y1, w: bar(t, *R(x0, y0), *R(x1, y1), w, SKIN, SKIN_DEEP, line=7)
    t.soft([R(*p) for p in ((30, 52), (52, 44), (78, 52), (82, 74), (70, 94), (40, 94), (24, 74))], SKIN, 60 + turn, SKIN_DEEP, bulge=10, line=7)
    stick(41, 14, 41, 58, 17)
    for x in (56, 69, 80):
        stick(x, 50 + (x - 56) * 0.15, x - 1, 62, 13)
    stick(18, 56, 34, 74, 14)


@icon("👆☝️")
def point_up(t): point(t, 0)


@icon("👉")
def point_right(t): point(t, 90)


@icon("👈")
def point_left(t): point(t, 270)


@icon("✋🖐️👋🙌👏")
def hand(t):
    for x0, y0, x1, y1 in ((24, 22, 34, 58), (42, 9, 45, 56), (60, 11, 57, 56), (77, 24, 68, 60), (92, 54, 72, 78)):
        bar(t, x0, y0, x1, y1, 15, SKIN, SKIN_DEEP, line=7)
    t.soft([(26, 52), (50, 46), (74, 54), (76, 76), (62, 94), (40, 94), (26, 76)], SKIN, 60, SKIN_DEEP, bulge=10, line=0)
    t.line([(27, 56), (28, 76), (40, 94), (62, 94), (75, 80)], SKIN_DEEP, 24)


@icon("👍")
def thumb(t):
    t.soft([(30, 46), (42, 34), (46, 10), (58, 6), (64, 20), (60, 40), (86, 42), (94, 54), (90, 80), (78, 92), (46, 92), (30, 86)], SKIN, 50, SKIN_DEEP, bulge=11, line=7)
    for y in (56, 68, 80):
        t.line([(68, y), (88, y)], SKIN_DEEP, 22)
    box(t, 6, 42, 30, 94, BLUE, BLUE_DEEP, r=4, bulge=5, line=7)


@icon("💪")
def strong(t):
    t.soft([(20, 32), (30, 8), (48, 6), (54, 20), (46, 32), (44, 48), (60, 40), (82, 48), (95, 68), (88, 88), (60, 94), (28, 90), (12, 74), (14, 52)], SKIN, 50, SKIN_DEEP, bulge=12, line=7)
    t.line([(46, 66), (56, 58), (70, 58)], SKIN_DEEP, 26)
    t.line([(34, 22), (46, 22)], SKIN_DEEP, 22)


# ---- people, animals, places ----

@icon("👯👭👫🧑‍🤝‍🧑")
def sisters(t):
    for x, hair, deep, top, td in ((29, (120, 78, 54), (66, 40, 32), PINK, PINK_DEEP), (71, (222, 166, 84), (150, 96, 40), BLUE, BLUE_DEEP)):
        t.soft([(x, 60), (x + 20, 70), (x + 24, 96), (x - 24, 96), (x - 20, 70)], top, 80, td, bulge=8, line=7)
        t.soft([(x, 6), (x + 21, 14), (x + 25, 40), (x + 21, 64), (x - 21, 64), (x - 25, 40), (x - 21, 14)], hair, 80, deep, bulge=9, line=7)
        t.disc(x, 41, 17, 18, SKIN, deep=SKIN_DEEP, bulge=7, line=4)
        t.soft([(x - 19, 34), (x - 14, 16), (x + 4, 12), (x + 18, 20), (x + 19, 34), (x + 4, 26)], hair, 20, deep, bulge=5, line=3)
        eyes(t, (x - 7, 42), (x + 7, 42), r=2.6)
        t.line([(x - 6, 50), (x, 54), (x + 6, 50)], (170, 70, 70), 20)


@icon("🥚")
def egg(t):
    t.soft([(50, 4), (72, 24), (84, 58), (70, 88), (50, 96), (30, 88), (16, 58), (28, 24)], (253, 240, 208), 50, (206, 160, 104), bulge=14, line=7)
    for x, y, r in ((38, 40, 6), (60, 56, 7), (40, 72, 6), (62, 30, 4)):
        t.disc(x, y, r, colour=(150, 200, 190), bulge=2, line=4)


@icon("🌹")
def rose(t):
    t.line([(50, 56), (52, 78), (48, 98)], (66, 122, 66), 62)
    t.leaf(50, 86, 34, 20, 58, LEAF), t.leaf(50, 80, 30, 18, -58, LEAF)
    t.soft([(50, 4), (74, 10), (84, 32), (72, 56), (50, 64), (28, 56), (16, 32), (26, 10)], (226, 78, 92), 50, (138, 30, 56), bulge=11, line=7)
    t.line([(34, 28), (44, 16), (62, 20), (66, 36), (54, 44), (44, 36), (52, 28)], (138, 30, 56), 28)
    t.line([(22, 36), (36, 52), (58, 54), (76, 40)], (138, 30, 56), 24)


@icon("🌸🌺🌼")
def blossom(t):
    for i in range(5):
        a = math.tau * i / 5 - math.pi / 2
        x, y = 50 + 26 * math.cos(a), 51 + 26 * math.sin(a)
        t.disc(x, y, 20, colour=PINK, deep=PINK_DEEP, bulge=8, line=7)
    t.disc(50, 51, 13, colour=GOLD, deep=GOLD_DEEP, bulge=5, line=5)


@icon("🌳🌲")
def tree(t):
    t.shape([(42, 58), (58, 58), (62, 97), (38, 97)], WOOD, 86, WOOD_DEEP, bulge=4, line=7)
    t.soft([(50, 3), (70, 8), (82, 24), (94, 40), (86, 60), (66, 70), (50, 68), (34, 70), (14, 60), (6, 40), (18, 24), (30, 8)], LEAF, 40, LEAF_DEEP, bulge=14, line=7)
    for x, y in ((34, 34), (62, 28), (52, 50), (74, 48)):
        t.disc(x, y, 5, colour=RED, deep=RED_DEEP, bulge=2, line=4)


@icon("🌋")
def volcano(t):
    t.shape([(34, 34), (66, 34), (97, 94), (3, 94)], (156, 112, 96), 70, (88, 54, 52), bulge=12, line=7)
    t.soft([(32, 36), (38, 24), (50, 28), (62, 24), (68, 36), (70, 56), (62, 62), (58, 48), (50, 72), (42, 48), (34, 54)], ORANGE, 86, (196, 62, 34), bulge=5, line=5)
    for x, y, r in ((50, 9, 7), (30, 14, 5), (72, 12, 5)):
        t.disc(x, y, r, colour=ORANGE, deep=(196, 62, 34), bulge=3, line=5)


@icon("🌉")
def bridge(t):
    t.soft([(2, 80), (26, 75), (50, 80), (74, 75), (98, 80), (92, 95), (8, 95)], (104, 184, 220), 4, BLUE_DEEP, bulge=5, line=6)
    for y in (14, 24):
        t.line([(6, y + 4), (28, y + 28), (50, y + 34), (72, y + 28), (94, y + 4)], WOOD_DEEP, 34)
    for i in range(9):
        x = 12 + i * 9.5
        y = 32 + 32 * (1 - ((x - 50) / 44) ** 2) * 0.62 + 8
        box(t, x - 4, y, x + 4.5, y + 14, WOOD, WOOD_DEEP, r=1, bulge=2, line=4, way=88)
    for x in (4, 86):
        box(t, x, 6, x + 11, 80, WOOD, WOOD_DEEP, r=3, bulge=3, way=88)


@icon("🏖️🏖")
def beach(t):
    t.soft([(2, 82), (30, 74), (70, 74), (98, 82), (90, 96), (10, 96)], (248, 216, 142), 6, (196, 144, 70), bulge=6, line=6)
    bar(t, 50, 22, 58, 86, 6, WOOD, WOOD_DEEP, line=5)
    for i, c in enumerate((RED, (250, 206, 84), BLUE, (250, 206, 84), RED)):
        a0, a1 = math.pi * (1 + i / 5), math.pi * (1 + (i + 1) / 5)
        t.shape([(49, 52)] + [(49 + 46 * math.cos(a0 + (a1 - a0) * k / 6), 52 + 42 * math.sin(a0 + (a1 - a0) * k / 6)) for k in range(7)], c, 60, {RED: RED_DEEP, BLUE: BLUE_DEEP}.get(c, GOLD_DEEP), bulge=5, line=5)


@icon("🚪")
def door(t):
    box(t, 14, 3, 86, 97, (222, 178, 126), WOOD_DEEP, r=5, bulge=4, line=7, way=88)
    box(t, 23, 12, 77, 97, (108, 168, 212), BLUE_DEEP, r=3, bulge=7, line=6, way=88)
    for y0, y1 in ((22, 48), (58, 86)):
        box(t, 33, y0, 67, y1, (150, 200, 230), BLUE_DEEP, r=3, bulge=4, line=4)
    t.disc(70, 54, 5, colour=GOLD, deep=GOLD_DEEP, bulge=2, line=5)


@icon("🏘️🏘🏠")
def village(t):
    for x, y, w, wall, roof, deep in ((50, 30, 42, (250, 226, 170), BLUE, BLUE_DEEP), (6, 42, 54, (253, 240, 212), RED, RED_DEEP)):
        box(t, x + 5, y + 18, x + w - 3, 94, wall, (190, 142, 92), r=2, bulge=6, line=6)
        t.shape([(x + w / 2, y - 14), (x + w + 4, y + 24), (x - 3, y + 24)], roof, 40, deep, bulge=7, line=7)
    box(t, 26, 70, 41, 94, WOOD, WOOD_DEEP, r=3, bulge=3, line=5)
    box(t, 69, 62, 83, 76, (150, 210, 236), BLUE_DEEP, r=2, bulge=2, line=5)


@icon("🐬")
def dolphin(t):
    t.shape([(20, 78), (3, 70), (8, 90), (20, 98), (30, 86)], (108, 164, 208), 20, BLUE_DEEP, bulge=4, line=6)
    t.shape([(46, 26), (40, 6), (66, 20)], (108, 164, 208), 60, BLUE_DEEP, bulge=4, line=6)
    t.soft([(16, 84), (22, 52), (42, 26), (66, 20), (84, 32), (98, 46), (92, 52), (78, 52), (60, 56), (40, 66), (28, 86)], (108, 164, 208), 40, BLUE_DEEP, bulge=9, line=7)
    t.soft([(84, 52), (66, 52), (44, 62), (32, 78), (54, 66), (72, 58)], (226, 240, 248), 30, (150, 184, 210), bulge=3, line=3)
    t.shape([(56, 54), (64, 74), (70, 52)], (108, 164, 208), 60, BLUE_DEEP, bulge=3, line=5)
    eyes(t, (76, 38))


@icon("🦀")
def crab(t):
    for s in (-1, 1):
        for y in (62, 72, 82):
            t.line([(50 + s * 28, y - 6), (50 + s * 42, y - 4), (50 + s * 45, y + 8)], (176, 58, 44), 38)
        t.line([(50 + s * 26, 50), (50 + s * 38, 38)], (176, 58, 44), 56)
        t.soft([(50 + s * 30, 32), (50 + s * 30, 12), (50 + s * 38, 20), (50 + s * 46, 8), (50 + s * 48, 28), (50 + s * 40, 40)], (240, 112, 78), 60, (160, 48, 40), bulge=6, line=6)
        t.line([(50 + s * 10, 46), (50 + s * 11, 34)], (176, 58, 44), 34)
    t.soft([(50, 40), (74, 46), (84, 64), (68, 84), (50, 88), (32, 84), (16, 64), (26, 46)], (240, 112, 78), 30, (160, 48, 40), bulge=11, line=7)
    for x in (39, 61):
        t.disc(x, 32, 7, colour=(254, 254, 252), deep=(180, 190, 206), bulge=2, line=5)
    eyes(t, (40, 33), (60, 33))
    t.line([(40, 66), (50, 72), (60, 66)], (120, 34, 34), 26)


@icon("🐠🐟")
def fish(t):
    t.soft([(70, 50), (96, 22), (90, 50), (96, 78)], (250, 190, 70), 0, ORANGE_DEEP, bulge=5, line=6)
    t.soft([(36, 24), (54, 6), (68, 24)], (250, 190, 70), 60, ORANGE_DEEP, bulge=4, line=6)
    t.soft([(4, 52), (20, 32), (46, 22), (68, 34), (78, 50), (68, 66), (46, 80), (20, 72)], ORANGE, 20, ORANGE_DEEP, bulge=11, line=7)
    for x in (38, 58):
        t.line([(x, 26 if x < 50 else 32), (x + 6, 50), (x, 76 if x < 50 else 68)], (255, 250, 240), 76)
    eyes(t, (20, 48), r=4)


@icon("🌿🌱🍃🍀")
def sprig(t):
    t.line([(50, 97), (52, 70), (50, 40)], (66, 122, 66), 56)
    for y, lean, long in ((86, -62, 42), (78, 62, 42), (60, -52, 38), (56, 52, 38), (46, 0, 42)):
        t.leaf(50, y, long, 25, lean, LEAF)


@icon("🧭")
def compass(t):
    t.disc(50, 50, 45, colour=GOLD, deep=GOLD_DEEP, bulge=8, line=7)
    t.disc(50, 50, 34, colour=PAPER, deep=PAPER_DEEP, bulge=7, line=5)
    t.shape([(68, 24), (58, 58), (42, 42)], RED, 60, RED_DEEP, bulge=3, line=5)
    t.shape([(32, 76), (58, 58), (42, 42)], BLUE, 60, BLUE_DEEP, bulge=3, line=5)
    t.disc(50, 50, 4.5, colour=GOLD, deep=GOLD_DEEP, bulge=1, line=4)


# ---- second sheet: Workshop, team games, factory, jobs, shop, library ----

SECOND = len(DRAWN)  # everything drawn below goes on the second sheet


@icon("↩️↩")
def undo(t):
    turn = [-math.pi / 2 + math.pi * k / 12 for k in range(13)]
    p = lambda r, a: (58 + r * math.cos(a), 56 + r * math.sin(a))
    t.shape([(6, 32), (38, 6), (38, 23)] + [p(33, a) for a in turn] + [(28, 89), (28, 72)] + [p(16, a) for a in reversed(turn)] + [(38, 40), (38, 58)], BLUE, 30, BLUE_DEEP, bulge=6, line=7)


@icon("⚖️⚖")
def scales(t):
    box(t, 28, 86, 72, 96, WOOD, WOOD_DEEP, r=4, bulge=4)
    bar(t, 50, 16, 50, 86, 9, GOLD, GOLD_DEEP)
    bar(t, 12, 24, 88, 24, 8, GOLD, GOLD_DEEP)
    for x in (18, 82):
        t.line([(x - 13, 58), (x, 26), (x + 13, 58)], GOLD_DEEP, 24, False)
        t.soft([(x - 17, 57), (x, 60), (x + 17, 57), (x + 10, 70), (x - 10, 70)], BLUE, 4, BLUE_DEEP, bulge=5, line=6)
    t.disc(50, 14, 8, colour=RED, deep=RED_DEEP, bulge=3)


@icon("🎒")
def backpack(t):
    t.line([(34, 18), (38, 5), (62, 5), (66, 18)], RED_DEEP, 60)
    t.soft([(50, 10), (74, 14), (86, 36), (88, 74), (80, 94), (50, 97), (20, 94), (12, 74), (14, 36), (26, 14)], RED, 80, RED_DEEP, bulge=12, line=7)
    box(t, 24, 56, 76, 88, (246, 170, 90), ORANGE_DEEP, r=8, bulge=7)
    t.line([(25, 67), (75, 67)], ORANGE_DEEP, 24)
    box(t, 45, 62, 55, 74, GOLD, GOLD_DEEP, r=3, bulge=2, line=5)
    t.line([(28, 38), (72, 38)], RED_DEEP, 24)


@icon("🧹")
def broom(t):
    bar(t, 88, 8, 50, 50, 9, WOOD, WOOD_DEEP)
    t.shape([(40, 44), (58, 62), (46, 92), (30, 97), (6, 72), (12, 56)], (244, 200, 104), 130, GOLD_DEEP, bulge=8, line=7)
    for a, b in (((40, 56), (18, 74)), ((46, 62), (28, 88)), ((43, 59), (22, 82))):
        t.line([a, b], GOLD_DEEP, 20)
    bar(t, 40, 46, 57, 63, 9, RED, RED_DEEP)


@icon("🧱")
def bricks(t):
    for y, xs in ((10, ((4, 48), (52, 96))), (38, ((4, 26), (30, 70), (74, 96))), (66, ((4, 48), (52, 96)))):
        for x0, x1 in xs:
            box(t, x0, y, x1, y + 24, (222, 120, 86), (138, 58, 46), r=3, bulge=5)


@icon("❓❔")
def question(t):
    t.disc(50, 50, 45, colour=VIOLET, deep=VIOLET_DEEP, bulge=12, line=7)
    t.line([(34, 38), (38, 24), (52, 20), (66, 28), (64, 42), (52, 50), (50, 62)], (255, 253, 244), 92)
    t.disc(50, 77, 6, colour=(255, 253, 244), bulge=1, line=0)


@icon("🔤")
def letters(t):
    for x, y, c, d in ((4, 44, RED, RED_DEEP), (51, 44, BLUE, BLUE_DEEP), (27, 0, LEAF, LEAF_DEEP)):
        box(t, x, y + 4, x + 45, y + 49, c, d, r=7, bulge=6, line=7)
    w = (255, 253, 244)
    t.line([(39, 40), (50, 12), (61, 40)], w, 44, False), t.line([(43, 31), (57, 31)], w, 40)
    t.line([(17, 56), (17, 84)], w, 44, False), t.line([(17, 56), (32, 58), (31, 68), (18, 69), (35, 72), (34, 83), (17, 84)], w, 40)
    t.line([(86, 61), (76, 56), (65, 62), (63, 72), (68, 82), (78, 85), (87, 80)], w, 44)


@icon("🖼️🖼")
def picture(t):
    box(t, 3, 10, 97, 90, GOLD, GOLD_DEEP, r=4, bulge=6, line=7)
    box(t, 14, 21, 86, 79, (164, 214, 238), BLUE_DEEP, r=2, bulge=6, line=5)
    t.disc(68, 36, 8, colour=(255, 226, 110), deep=GOLD_DEEP, bulge=3, line=4)
    t.shape([(15, 78), (38, 40), (56, 66), (66, 54), (85, 78)], LEAF, 60, LEAF_DEEP, bulge=6, line=5)


@icon("🛠️🔧🔨")
def tools(t):
    bar(t, 20, 88, 66, 36, 11, WOOD, WOOD_DEEP, line=7)
    t.shape([(46, 26), (64, 8), (80, 14), (94, 32), (84, 42), (76, 36), (66, 46)], GREY, 40, GREY_DEEP, bulge=6, line=7)
    bar(t, 80, 88, 38, 40, 12, BLUE, BLUE_DEEP, line=7)
    t.shape([(6, 18), (18, 26), (26, 20), (24, 6), (40, 12), (46, 30), (36, 44), (20, 42), (6, 32)], BLUE, 40, BLUE_DEEP, bulge=6, line=7)


@icon("🔀")
def shuffle(t):
    for s, c, d in ((1, BLUE, BLUE_DEEP), (-1, ORANGE, ORANGE_DEEP)):
        Y = lambda y: 50 + s * (y - 50)
        t.shape([(4, Y(20)), (26, Y(20)), (62, Y(66)), (72, Y(66)), (72, Y(54)), (97, Y(74)), (72, Y(94)), (72, Y(82)), (54, Y(82)), (18, Y(36)), (4, Y(36))], c, 40 * s, d, bulge=6, line=7)


@icon("🪸")
def coral(t):
    for x0, y0, x1, y1, w in ((50, 92, 50, 20, 15), (50, 70, 22, 48, 13), (22, 48, 18, 20, 12), (50, 60, 78, 40, 13), (78, 40, 84, 14, 12), (24, 44, 38, 28, 10), (76, 42, 64, 24, 10)):
        bar(t, x0, y0, x1, y1, w, (246, 130, 140), PINK_DEEP)
    t.soft([(22, 90), (50, 80), (78, 90), (74, 98), (26, 98)], (246, 212, 134), 6, (196, 144, 70), bulge=4)


@icon("👂")
def ear(t):
    t.soft([(52, 4), (76, 14), (86, 38), (76, 60), (64, 74), (56, 92), (38, 97), (24, 86), (24, 60), (18, 38), (28, 14)], SKIN, 60, SKIN_DEEP, bulge=13, line=7)
    t.line([(36, 44), (38, 26), (54, 20), (68, 32), (64, 50), (52, 58), (48, 72)], SKIN_DEEP, 46)
    t.line([(46, 44), (54, 38), (54, 48)], SKIN_DEEP, 32)


@icon("⏺⏺️🔴")
def record(t):
    t.disc(50, 50, 44, colour=PAPER, deep=PAPER_DEEP, bulge=8, line=7)
    t.disc(50, 50, 28, colour=RED, deep=RED_DEEP, bulge=10, line=6)


@icon("⏹⏹️")
def stop(t):
    box(t, 12, 12, 88, 88, (128, 150, 206), (58, 74, 134), r=10, bulge=10, line=7)


@icon("🎲")
def dice(t):
    box(t, 9, 9, 91, 91, (252, 250, 244), (190, 180, 176), r=14, bulge=12, line=7)
    for x, y in ((29, 29), (71, 29), (50, 50), (29, 71), (71, 71)):
        t.disc(x, y, 8.5, colour=RED, deep=RED_DEEP, bulge=3, line=4)


@icon("🎸")
def guitar(t):
    bar(t, 52, 50, 88, 12, 10, WOOD, WOOD_DEEP)
    t.shape([(80, 6), (96, 14), (92, 26), (78, 20)], WOOD_DEEP, 40, (80, 46, 30), bulge=3)
    t.soft([(50, 36), (62, 42), (66, 56), (60, 70), (56, 86), (38, 97), (16, 90), (6, 70), (16, 50), (32, 46)], ORANGE, 50, ORANGE_DEEP, bulge=12, line=7)
    t.disc(42, 64, 9, colour=(110, 66, 44), bulge=3, line=5)
    bar(t, 22, 72, 34, 84, 5, WOOD_DEEP, (70, 40, 26), line=4)
    t.line([(28, 78), (84, 16)], PAPER, 20, False)


@icon("🍁🍂")
def maple(t):
    t.line([(50, 70), (52, 97)], (150, 70, 40), 56)
    half = [(0, 3), (9, 20), (21, 15), (19, 34), (44, 26), (38, 42), (47, 48), (24, 64), (27, 74), (4, 71)]
    t.shape([(50 + x, y) for x, y in half] + [(50 - x, y) for x, y in reversed(half[1:])], ORANGE, 60, (176, 62, 34), bulge=8, line=7)
    for x, y in ((50, 20), (24, 38), (76, 38)):
        t.line([(50, 68), (x, y)], (176, 62, 34), 24)


@icon("⛵")
def sailboat(t):
    bar(t, 48, 8, 48, 72, 6, WOOD, WOOD_DEEP)
    t.shape([(54, 6), (90, 62), (54, 62)], PAPER, 70, PAPER_DEEP, bulge=6, line=7)
    t.shape([(42, 18), (42, 62), (14, 62)], ORANGE, 100, ORANGE_DEEP, bulge=6, line=7)
    t.shape([(5, 68), (95, 68), (80, 93), (22, 93)], RED, 4, RED_DEEP, bulge=6, line=7)


@icon("🏰")
def castle(t):
    stone, deep = (206, 196, 214), (110, 98, 132)
    box(t, 22, 40, 78, 95, stone, deep, r=2, bulge=7, line=7)
    for x in (4, 72):
        box(t, x, 36, x + 24, 95, stone, deep, r=2, bulge=6, line=7)
        t.shape([(x + 12, 6), (x + 29, 40), (x - 5, 40)], VIOLET, 60, VIOLET_DEEP, bulge=6, line=6)
    for x in (32, 46, 60):
        box(t, x, 30, x + 9, 44, stone, deep, r=1, bulge=2, line=5)
    t.shape([(38, 95), (38, 74), (50, 60), (62, 74), (62, 95)], WOOD, 88, WOOD_DEEP, bulge=5)


@icon("🍑")
def peach(t):
    t.leaf(52, 18, 36, 20, 70, LEAF)
    t.soft([(50, 20), (72, 12), (92, 34), (88, 66), (66, 90), (50, 96), (34, 90), (12, 66), (8, 34), (28, 12)], (252, 176, 128), 60, (214, 96, 84), bulge=14, line=7)
    t.line([(50, 20), (58, 44), (52, 70)], (214, 96, 84), 34)


@icon("🎡")
def wheel(t):
    t.line([(50, 50), (26, 97)], GREY_DEEP, 56), t.line([(50, 50), (74, 97)], GREY_DEEP, 56)
    for i in range(4):
        a = math.pi * i / 4
        t.line([(50 - 34 * math.cos(a), 46 - 34 * math.sin(a)), (50 + 34 * math.cos(a), 46 + 34 * math.sin(a))], GREY_DEEP, 24, False)
    ring(t, 50, 46, 36, 29, BLUE, BLUE_DEEP)
    for i in range(8):
        a = math.tau * i / 8
        t.disc(50 + 36 * math.cos(a), 46 + 36 * math.sin(a), 9, colour=(RED, GOLD, LEAF, VIOLET)[i % 4], bulge=4, line=5)
    t.disc(50, 46, 8, colour=GOLD, deep=GOLD_DEEP, bulge=3)


@icon("🦄")
def unicorn(t):
    t.shape([(46, 24), (62, 0), (62, 26)], GOLD, 70, GOLD_DEEP, bulge=4)
    t.soft([(20, 97), (14, 60), (24, 32), (44, 18), (62, 22), (76, 42), (94, 62), (88, 78), (72, 78), (56, 68), (60, 97)], (250, 246, 252), 60, (180, 166, 200), bulge=12, line=7)
    for (x, y, r), (c, d) in zip(((40, 18, 12), (24, 32, 13), (14, 52, 13), (12, 74, 13)), ((PINK, PINK_DEEP), (VIOLET, VIOLET_DEEP), (BLUE, BLUE_DEEP), (PINK, PINK_DEEP))):
        t.disc(x, y, r, colour=c, deep=d, bulge=5)
    eyes(t, (60, 44), r=4)
    t.disc(82, 66, 2.4, colour=PINK_DEEP, bulge=1, line=0)


@icon("🕯️🕯")
def candle(t):
    t.soft([(50, 4), (60, 20), (56, 34), (44, 34), (40, 20)], (255, 200, 80), 88, (226, 110, 40), bulge=5)
    t.line([(50, 32), (50, 44)], INK, 34)
    box(t, 34, 42, 66, 86, (250, 222, 150), GOLD_DEEP, r=4, bulge=8, line=7, way=88)
    t.soft([(12, 82), (50, 78), (88, 82), (78, 97), (22, 97)], BLUE, 4, BLUE_DEEP, bulge=5, line=7)


@icon("🎀")
def ribbon(t):
    for s in (-1, 1):
        t.shape([(50 + s * 3, 54), (50 + s * 16, 50), (50 + s * 34, 88), (50 + s * 20, 84), (50 + s * 14, 95)], PINK, 70, PINK_DEEP, bulge=5)
        t.soft([(50, 44), (50 + s * 22, 18), (50 + s * 44, 14), (50 + s * 46, 42), (50 + s * 42, 66), (50 + s * 20, 60)], PINK, 40, PINK_DEEP, bulge=9, line=7)
    t.disc(50, 44, 11, 13, PINK, deep=PINK_DEEP, bulge=5)


@icon("🔮")
def crystal_ball(t):
    t.shape([(24, 78), (76, 78), (86, 96), (14, 96)], GOLD, 4, GOLD_DEEP, bulge=5, line=7)
    t.disc(50, 46, 41, colour=(176, 146, 226), deep=VIOLET_DEEP, bulge=14, line=7)
    star_at(t, 54, 50, 17, (255, 236, 150), GOLD_DEEP, bulge=4, line=4)
    t.shine([(22, 44), (26, 28), (38, 18)], 40)


@icon("🏮")
def lantern(t):
    t.line([(50, 0), (50, 14)], INK, 30)
    t.soft([(50, 16), (80, 22), (92, 46), (80, 70), (50, 76), (20, 70), (8, 46), (20, 22)], RED, 88, RED_DEEP, bulge=13, line=7)
    for x in (32, 50, 68):
        t.line([(50 + (x - 50) * 0.7, 20), (50 + (x - 50) * 1.2, 46), (50 + (x - 50) * 0.7, 73)], RED_DEEP, 22)
    for y in (10, 72):
        box(t, 32, y, 68, y + 10, GOLD, GOLD_DEEP, r=2, bulge=3)
    t.line([(50, 82), (50, 98)], GOLD_DEEP, 52)


@icon("📜")
def scroll(t):
    box(t, 18, 14, 82, 86, (250, 230, 178), (190, 142, 84), r=2, bulge=6, line=7)
    for y in (32, 46, 60):
        t.line([(30, y), (70, y)], (160, 116, 76), 30)
    for y in (12, 88):
        bar(t, 14, y, 86, y, 15, (244, 212, 148), (170, 116, 66), line=7)


@icon("✍️✍✏️✏")
def pencil(t):
    a = lambda u, v: (90 - u * 0.72 + v * 0.7, 10 + u * 0.72 + v * 0.7)
    t.shape([a(12, -12), a(90, -12), a(90, 12), a(12, 12)], (250, 200, 80), 135, GOLD_DEEP, bulge=6, line=7)
    t.shape([a(90, -12), a(118, 0), a(90, 12)], (250, 222, 178), 135, WOOD_DEEP, bulge=4)
    t.shape([a(108, -4), a(118, 0), a(108, 4)], INK, 135, bulge=1, line=3)
    t.shape([a(0, -12), a(14, -12), a(14, 12), a(0, 12)], PINK, 135, PINK_DEEP, bulge=4)


@icon("🔔🛎️🛎")
def bell(t):
    t.disc(50, 88, 10, colour=GOLD, deep=GOLD_DEEP, bulge=4)
    t.soft([(50, 8), (66, 14), (76, 36), (80, 62), (94, 80), (50, 85), (6, 80), (20, 62), (24, 36), (34, 14)], (250, 200, 74), 70, GOLD_DEEP, bulge=12, line=7)
    t.disc(50, 8, 7, colour=GOLD, deep=GOLD_DEEP, bulge=3)
    t.shine([(34, 58), (36, 38), (43, 24)], 34)


@icon("📦")
def parcel(t):
    side, deep = (218, 168, 112), (134, 88, 52)
    t.shape([(6, 30), (50, 46), (50, 97), (6, 78)], side, 80, deep, bulge=7, line=7)
    t.shape([(94, 30), (50, 46), (50, 97), (94, 78)], (200, 146, 92), 100, deep, bulge=7, line=7)
    t.shape([(50, 12), (94, 30), (50, 46), (6, 30)], (236, 194, 140), 10, deep, bulge=6, line=7)
    t.shape([(25, 22), (35, 18), (78, 36), (68, 40)], PAPER, 20, PAPER_DEEP, bulge=2, line=4)


@icon("👗")
def dress(t):
    t.shape([(34, 5), (42, 5), (50, 16), (58, 5), (66, 5), (72, 24), (62, 44), (88, 90), (50, 97), (12, 90), (38, 44), (28, 24)], PINK, 84, PINK_DEEP, bulge=9, line=7)
    bar(t, 39, 44, 61, 44, 8, VIOLET, VIOLET_DEEP)
    for x, y in ((34, 78), (50, 66), (66, 78), (50, 86)):
        star_at(t, x, y, 6, (255, 236, 150), GOLD_DEEP, bulge=1, line=3)


@icon("🛍️🛍")
def shopping(t):
    t.line([(34, 34), (36, 10), (64, 10), (66, 34)], ORANGE_DEEP, 56)
    t.shape([(12, 28), (88, 28), (94, 96), (6, 96)], (250, 176, 84), 84, ORANGE_DEEP, bulge=9, line=7)
    heart_at(t, 50, 62, 19, RED, RED_DEEP, bulge=5)


@icon("🛒")
def cart(t):
    t.line([(4, 12), (18, 14), (30, 68), (84, 68)], GREY_DEEP, 66, False)
    t.shape([(20, 24), (95, 24), (84, 58), (28, 58)], BLUE, 60, BLUE_DEEP, bulge=7, line=7)
    for x in (40, 58, 75):
        t.line([(x, 28), (x, 54)], (226, 240, 250), 34)
    for x in (38, 76):
        t.disc(x, 84, 10, colour=DARK, bulge=4)


@icon("🟢")
def green_dot(t): t.disc(50, 50, 40, colour=(112, 190, 104), deep=(42, 120, 62), bulge=13, line=7)


@icon("🟡")
def yellow_dot(t): t.disc(50, 50, 40, colour=(252, 210, 84), deep=GOLD_DEEP, bulge=13, line=7)


@icon("🟠")
def orange_dot(t): t.disc(50, 50, 40, colour=ORANGE, deep=ORANGE_DEEP, bulge=13, line=7)


@icon("🏷️🏷")
def tag(t):
    hole = [(27 + 7 * math.cos(math.tau * i / 20), 27 + 7 * math.sin(math.tau * i / 20)) for i in range(20)]
    t.shape([(8, 12), (12, 8), (48, 8), (95, 55), (55, 95), (8, 48)], LEAF, 45, LEAF_DEEP, holes=[t.at(hole)], bulge=8, line=7)
    t.line([(42, 58), (58, 42)], PAPER, 44), t.line([(54, 70), (70, 54)], PAPER, 44)


@icon("🏦")
def bank(t):
    """A piggy bank, so it is not the ruins again"""
    for x in (32, 62):
        box(t, x, 74, x + 12, 94, PINK, PINK_DEEP, r=3, bulge=3)
    t.soft([(12, 48), (26, 28), (50, 22), (74, 28), (90, 48), (86, 70), (66, 84), (36, 84), (18, 70)], PINK, 40, PINK_DEEP, bulge=13, line=7)
    t.shape([(66, 28), (84, 16), (84, 38)], PINK, 40, PINK_DEEP, bulge=3)
    t.disc(90, 58, 8, 11, (250, 178, 198), deep=PINK_DEEP, bulge=3)
    eyes(t, (74, 46))
    t.line([(40, 30), (58, 30)], PINK_DEEP, 48)
    t.disc(49, 13, 11, colour=GOLD, deep=GOLD_DEEP, bulge=4)


@icon("🏭")
def factory(t):
    box(t, 70, 16, 86, 60, (222, 120, 86), (138, 58, 46), r=2, bulge=5, line=7)
    for x, y, r in ((76, 9, 6), (62, 5, 5)):
        t.disc(x, y, r, colour=(236, 240, 246), deep=GREY_DEEP, bulge=2, line=4)
    t.shape([(5, 95), (5, 44), (26, 58), (26, 40), (48, 58), (48, 40), (70, 58), (95, 58), (95, 95)], (150, 180, 216), 60, BLUE_DEEP, bulge=8, line=7)
    for x in (18, 42, 66):
        box(t, x, 70, x + 14, 84, (255, 226, 120), GOLD_DEEP, r=2, bulge=3, line=5)


@icon("🏪")
def stall(t):
    box(t, 12, 38, 88, 95, (252, 236, 200), WOOD_DEEP, r=2, bulge=6, line=7)
    box(t, 20, 60, 50, 95, WOOD, WOOD_DEEP, r=2, bulge=4)
    box(t, 57, 56, 81, 78, (150, 210, 236), BLUE_DEEP, r=2, bulge=4)
    for i in range(5):
        x = 4 + i * 18.4
        t.shape([(x + 1, 10), (x + 18, 10), (x + 18.4, 40), (x + 14, 48), (x + 5, 48), (x, 40)], (RED, PAPER)[i % 2], 88, (RED_DEEP, PAPER_DEEP)[i % 2], bulge=5)


@icon("🌌🌠")
def night_sky(t):
    t.disc(50, 50, 45, colour=(88, 84, 164), deep=(40, 36, 96), bulge=12, line=7)
    t.line([(16, 72), (40, 58), (62, 46)], (190, 170, 236), 60)
    star_at(t, 66, 42, 19, (255, 226, 120), GOLD_DEEP, bulge=5, line=5)
    for x, y in ((30, 28), (74, 72), (46, 80), (20, 50)):
        t.disc(x, y, 3.4, colour=(255, 250, 226), bulge=1, line=0)


@icon("🪽")
def wing(t):
    for i, (long, lean) in enumerate(((46, 118), (62, 98), (76, 78), (84, 58), (84, 40))):
        t.soft([(14, 76), (14 + long * 0.5 * math.sin(math.radians(lean)) - 8, 72 - long * 0.5 * math.cos(math.radians(lean)) - 8), (14 + long * math.sin(math.radians(lean)), 76 - long * math.cos(math.radians(lean))), (14 + long * 0.6 * math.sin(math.radians(lean)) + 6, 80 - long * 0.6 * math.cos(math.radians(lean)) + 8)], (238, 244, 252), lean, (140, 160, 200), bulge=6)


@icon("🌪️🌪")
def twister(t):
    for y, x, w in ((14, 50, 44), (32, 54, 36), (49, 48, 27), (65, 53, 19), (80, 47, 12), (92, 50, 6)):
        t.disc(x, y, w, 9.5, (170, 186, 210), 4, deep=(84, 100, 134), bulge=5)


@icon("🫖")
def teapot(t):
    ring(t, 82, 54, 17, 9, (142, 190, 220), BLUE_DEEP)
    t.shape([(28, 72), (2, 36), (14, 32), (34, 52)], (142, 190, 220), 50, BLUE_DEEP, bulge=5, line=7)
    t.soft([(50, 30), (74, 36), (84, 60), (74, 86), (50, 92), (26, 86), (16, 60), (26, 36)], (142, 190, 220), 40, BLUE_DEEP, bulge=13, line=7)
    t.soft([(28, 36), (38, 24), (62, 24), (72, 36), (50, 40)], (176, 212, 234), 4, BLUE_DEEP, bulge=4)
    t.disc(50, 17, 7, colour=GOLD, deep=GOLD_DEEP, bulge=3)
    heart_at(t, 50, 64, 14, RED, RED_DEEP, bulge=4, line=5)


@icon("🧚")
def fairy(t):
    for s in (-1, 1):
        t.soft([(50, 56), (50 + s * 22, 26), (50 + s * 46, 24), (50 + s * 42, 54), (50 + s * 18, 66)], (190, 226, 240), 30, BLUE_DEEP, bulge=6)
        t.soft([(50, 60), (50 + s * 26, 62), (50 + s * 34, 80), (50 + s * 16, 82)], (190, 226, 240), 30, BLUE_DEEP, bulge=4)
    t.shape([(42, 48), (58, 48), (74, 92), (50, 97), (26, 92)], (150, 206, 130), 84, LEAF_DEEP, bulge=7, line=7)
    t.disc(50, 28, 20, colour=(222, 166, 84), deep=(150, 96, 40), bulge=6, line=7)
    t.disc(50, 32, 15, colour=SKIN, deep=SKIN_DEEP, bulge=6, line=3)
    eyes(t, (44, 33), (56, 33), r=2.4)
    t.line([(45, 40), (50, 43), (55, 40)], (170, 70, 70), 18)


@icon("🕸️🕸🕷️")
def web(t):
    spokes = [math.tau * i / 8 for i in range(8)]
    for a in spokes:
        t.line([(50, 50), (50 + 46 * math.cos(a), 50 + 46 * math.sin(a))], GREY_DEEP, 28, False)
    for r in (16, 30, 43):
        for i, a in enumerate(spokes):
            b, m = a + math.tau / 8, a + math.tau / 16
            t.line([(50 + r * math.cos(a), 50 + r * math.sin(a)), (50 + r * 0.82 * math.cos(m), 50 + r * 0.82 * math.sin(m)), (50 + r * math.cos(b), 50 + r * math.sin(b))], GREY_DEEP, 24)
    t.disc(62, 62, 13, colour=DARK, bulge=5)
    for x in (57, 67):
        t.disc(x, 60, 3.6, colour=(255, 255, 255), bulge=1, line=0)


@icon("🦕")
def dino(t):
    for x in (34, 58):
        box(t, x, 68, x + 13, 94, LEAF, LEAF_DEEP, r=4, bulge=4)
    t.soft([(2, 74), (18, 60), (34, 46), (54, 46), (64, 38), (66, 16), (78, 5), (95, 12), (92, 24), (80, 26), (80, 52), (72, 74), (50, 82), (26, 78)], LEAF, 30, LEAF_DEEP, bulge=9, line=7)
    eyes(t, (82, 14), r=2.8)
    for x, y in ((38, 58), (52, 56), (46, 68)):
        t.disc(x, y, 4, colour=(84, 146, 78), bulge=1, line=0)


@icon("🔖")
def bookmark(t):
    t.shape([(22, 4), (78, 4), (78, 96), (50, 74), (22, 96)], RED, 86, RED_DEEP, bulge=9, line=7)
    star_at(t, 50, 36, 19, (255, 226, 120), GOLD_DEEP, bulge=5, line=5)


@icon("⏳⌛")
def hourglass(t):
    t.shape([(22, 12), (78, 12), (74, 34), (56, 50), (74, 66), (78, 88), (22, 88), (26, 66), (44, 50), (26, 34)], (206, 234, 246), 60, (120, 170, 200), bulge=6)
    t.shape([(31, 28), (69, 28), (66, 35), (50, 48), (34, 35)], (250, 206, 110), 4, GOLD_DEEP, bulge=3, line=4)
    t.shape([(26, 87), (30, 74), (50, 62), (70, 74), (74, 87)], (250, 206, 110), 4, GOLD_DEEP, bulge=4, line=4)
    for y in (4, 85):
        box(t, 14, y, 86, y + 12, WOOD, WOOD_DEEP, r=4, bulge=4, line=7)


@icon("🎟️🎟🎫")
def ticket(t):
    t.shape([(4, 24), (96, 24), (96, 40), (87, 50), (96, 60), (96, 78), (4, 78), (4, 60), (13, 50), (4, 40)], (250, 176, 84), 20, ORANGE_DEEP, bulge=8, line=7)
    star_at(t, 42, 51, 19, (255, 240, 170), GOLD_DEEP, bulge=5, line=5)
    for y in (33, 45, 57, 69):
        t.line([(70, y - 3), (70, y + 3)], ORANGE_DEEP, 34, False)


@icon("🚲")
def bicycle(t):
    for x in (22, 78):
        ring(t, x, 66, 21, 14, DARK, (40, 34, 46))
    for pts in ([(22, 66), (38, 36), (68, 36), (48, 66), (22, 66)], [(48, 66), (34, 28)], [(78, 66), (66, 22), (80, 18)]):
        t.line(pts, RED_DEEP, 74, False), t.line(pts, RED, 46, False)
    bar(t, 27, 26, 43, 26, 8, DARK, (40, 34, 46), line=5)


@icon("🎬🎞️🎞")
def movie(t):
    box(t, 6, 40, 94, 94, DARK, (40, 34, 46), r=5, bulge=7, line=7)
    t.shape([(4, 26), (90, 6), (94, 21), (8, 41)], (250, 248, 244), -14, GREY_DEEP, bulge=3, line=7)
    for x in (14, 38, 62):
        t.shape([(x, 24 - (x - 4) * 0.233), (x + 12, 21 - (x - 4) * 0.233), (x + 18, 35 - (x - 4) * 0.233), (x + 6, 38 - (x - 4) * 0.233)], DARK, -14, bulge=2, line=3)
    t.shape([(42, 52), (66, 67), (42, 82)], GOLD, 40, GOLD_DEEP, bulge=4)


@icon("📱")
def phone(t):
    box(t, 24, 3, 76, 97, DARK, (40, 34, 46), r=9, bulge=5, line=7)
    box(t, 31, 14, 69, 80, (142, 208, 236), BLUE_DEEP, r=2, bulge=7, line=4)
    t.disc(50, 88, 4, colour=GREY, bulge=1, line=3)
    heart_at(t, 50, 46, 12, RED, RED_DEEP, bulge=3, line=4)


@icon("🍳")
def frying(t):
    bar(t, 64, 64, 92, 92, 12, WOOD, WOOD_DEEP, line=7)
    t.disc(42, 42, 38, colour=DARK, deep=(40, 34, 46), bulge=8, line=7)
    t.soft([(42, 16), (62, 24), (66, 44), (52, 64), (30, 62), (18, 46), (24, 24)], (254, 252, 246), 20, (206, 200, 196), bulge=6, line=4)
    t.disc(42, 41, 12, colour=(252, 196, 66), deep=ORANGE_DEEP, bulge=5, line=4)


@icon("🛝")
def slide(t):
    for x in (12, 32):
        t.line([(x, 14), (x, 96)], WOOD_DEEP, 60, False)
    for y in (36, 54, 72, 88):
        t.line([(12, y), (32, y)], WOOD_DEEP, 48, False)
    t.soft([(28, 22), (44, 24), (58, 56), (76, 78), (97, 80), (96, 94), (70, 94), (46, 70), (34, 40), (26, 36)], RED, 50, RED_DEEP, bulge=6, line=7)


@icon("🍦")
def ice_cream(t):
    t.shape([(26, 48), (74, 48), (50, 98)], (240, 190, 120), 50, WOOD_DEEP, bulge=7, line=7)
    t.line([(36, 52), (56, 84)], WOOD_DEEP, 22), t.line([(64, 52), (44, 84)], WOOD_DEEP, 22)
    t.soft([(20, 48), (22, 32), (36, 24), (42, 8), (54, 3), (64, 14), (68, 26), (80, 36), (80, 50), (50, 56)], (254, 236, 222), 20, (222, 160, 150), bulge=10, line=7)
    t.disc(54, 6, 6, colour=RED, deep=RED_DEEP, bulge=2, line=5)


@icon("🍕")
def pizza(t):
    t.shape([(10, 22), (90, 22), (50, 97)], (254, 214, 110), 60, ORANGE_DEEP, bulge=8, line=7)
    t.soft([(4, 22), (24, 9), (50, 5), (76, 9), (96, 22), (76, 27), (50, 24), (24, 27)], (220, 150, 86), 4, WOOD_DEEP, bulge=6, line=7)
    for x, y in ((34, 40), (62, 40), (49, 64)):
        t.disc(x, y, 8, colour=RED, deep=RED_DEEP, bulge=3, line=5)


@icon("🍿")
def popcorn(t):
    for x, y in ((24, 34), (76, 34), (36, 20), (62, 18), (50, 32), (50, 10)):
        t.disc(x, y, 13, colour=(255, 240, 196), deep=(220, 166, 90), bulge=6)
    for i, (a, b) in enumerate(((14, 22), (28, 34), (43, 45), (57, 55), (72, 66))):
        t.shape([(a, 40), (a + 14.5, 40), (b + 11.5, 96), (b, 96)], (RED, PAPER)[i % 2], 88, (RED_DEEP, PAPER_DEEP)[i % 2], bulge=5)


@icon("🧸")
def teddy(t):
    c, d = (206, 150, 100), (118, 72, 46)
    for x in (22, 78):
        t.disc(x, 24, 16, colour=c, deep=d, bulge=6, line=7)
        t.disc(x, 24, 8, colour=(240, 200, 160), deep=d, bulge=3, line=0)
    t.disc(50, 54, 42, 40, c, deep=d, bulge=14, line=7)
    t.disc(50, 68, 18, 15, (244, 214, 176), deep=d, bulge=6, line=4)
    eyes(t, (34, 48), (66, 48), r=4)
    t.disc(50, 62, 6, 4.5, INK, bulge=2, line=0)
    t.line([(42, 72), (50, 76), (58, 72)], INK, 24)


@icon("🐙")
def octopus(t):
    c, d = (222, 130, 190), (132, 54, 112)
    for x0, x1 in ((30, 8), (42, 32), (58, 68), (70, 92)):
        bar(t, x0, 62, x1, 88, 13, c, d)
    t.soft([(50, 5), (76, 14), (86, 40), (76, 66), (50, 72), (24, 66), (14, 40), (24, 14)], c, 50, d, bulge=14, line=7)
    eyes(t, (38, 40), (62, 40), r=4)
    t.line([(42, 53), (50, 58), (58, 53)], INK, 24)


@icon("🍍")
def pineapple(t):
    for lean in (-50, 50, -24, 24, 0):
        t.leaf(50, 40, 38, 15, lean, LEAF)
    t.soft([(50, 32), (70, 40), (78, 64), (70, 90), (50, 98), (30, 90), (22, 64), (30, 40)], (252, 200, 74), 60, ORANGE_DEEP, bulge=12, line=7)
    for k in (-20, 0, 20):
        t.line([(30 + k * 0.6, 50 + abs(k) * 0.3), (62 + k * 0.6, 88)], ORANGE_DEEP, 22), t.line([(70 + k * 0.6, 50 + abs(k) * 0.3), (38 + k * 0.6, 88)], ORANGE_DEEP, 22)


@icon("🦜")
def parrot(t):
    t.shape([(40, 74), (56, 74), (46, 99), (34, 99)], BLUE, 84, BLUE_DEEP, bulge=4)
    t.soft([(50, 4), (72, 12), (78, 34), (74, 64), (54, 84), (34, 78), (26, 52), (30, 16)], RED, 70, RED_DEEP, bulge=13, line=7)
    t.soft([(30, 40), (48, 42), (52, 62), (40, 82), (26, 66)], (250, 200, 80), 70, GOLD_DEEP, bulge=6)
    t.disc(60, 27, 11, colour=(254, 252, 246), deep=GREY_DEEP, bulge=3, line=4)
    eyes(t, (61, 27))
    t.soft([(72, 22), (92, 28), (88, 46), (76, 40)], DARK, 40, bulge=4)


@icon("🦩")
def flamingo(t):
    for x in (46, 58):
        t.line([(x, 66), (x, 97)], PINK_DEEP, 40, False)
    pts = [(40, 58), (24, 44), (30, 26), (44, 18), (36, 8), (24, 14)]
    t.line(pts, PINK_DEEP, 118), t.line(pts, PINK, 88)
    t.soft([(32, 56), (52, 40), (78, 44), (96, 58), (80, 72), (52, 76), (36, 70)], PINK, 20, PINK_DEEP, bulge=9, line=7)
    t.disc(31, 13, 11, colour=PINK, deep=PINK_DEEP, bulge=4)
    t.shape([(24, 10), (8, 20), (10, 30), (24, 20)], DARK, 40, bulge=2, line=5)
    eyes(t, (31, 11), r=2.4)


@icon("🐰🐇")
def bunny(t):
    for x, lean in ((34, -4), (66, 4)):
        t.soft([(x - 11, 44), (x - 10 + lean, 16), (x + lean, 2), (x + 10 + lean, 16), (x + 11, 44)], (246, 236, 228), 86, (170, 140, 130), bulge=6, line=7)
        t.soft([(x - 4, 40), (x - 4 + lean, 20), (x + lean, 12), (x + 4 + lean, 20), (x + 4, 40)], PINK, 86, PINK_DEEP, bulge=2, line=0)
    t.disc(50, 66, 36, 31, (246, 236, 228), deep=(170, 140, 130), bulge=12, line=7)
    eyes(t, (36, 62), (64, 62), r=4)
    t.disc(50, 72, 5, 4, PINK_DEEP, bulge=1, line=0)
    t.line([(42, 78), (50, 82), (58, 78)], INK, 22)


# ---- pictures the game already has ----

REUSED = {
    "⭐🌟": "pencil/ui/star.webp",
    "☀️🌞☀": "pencil/ui/nav_today.webp",
    "🏝️🏝🌴": "pencil/ui/nav_islands.webp",
    "📚": "pencil/ui/nav_library.webp",
    "🎮": "pencil/ui/nav_play.webp",
    "🔑": "pencil/ui/nav_parent.webp",
    "🐚": "pencil/food/mat_shell.webp",
    "💎": "pencil/food/mat_crystal.webp",
    "💠": "pencil/food/mat_platinum.webp",
    "⚡": "pencil/props/energy.webp",
    "❤️💖💛💞💗❤": "pencil/props/heart.webp",
    "🤭😊": "pencil/props/mood.webp",
    "🌙🥱": "pencil/props/sleep.webp",
    "🪙": "items/coin.png",
    "🛟": "pencil/town/decor-buoy.webp",
    "🎈": "pencil/town/fx-balloon.webp",
    "🌻": "pencil/town/treat-sunflower.webp",
    "🐢": "pencil/town/resident-turtle.webp",
    "🎵🎶🎼": "pencil/town/fx-notes.webp",
    "🗼": "pencil/town/lighthouse-3.webp",
    "🧺": "pencil/picnic/basket.webp",
    "👾": "pencil/pets/pet_mon_puff-grown.webp",
    "🐦": "items/pet_kookaburra.png",
    "🦘": "items/pet_joey.png",
    "👥🦔": "pencil/scene/buddy.webp",
    "🪨": "pencil/bridge/rock.webp",
    "🛶": "pencil/bridge/raft.webp",
    "🪷": "pencil/bridge/lily.webp",
    "🌊💦": "pencil/bridge/wave.webp",
    "🏁": "pencil/bridge/finish.webp",
}
REUSED_SECOND = {
    "🪵": "pencil/food/mat_wood.webp",
    "🧵": "pencil/food/mat_silk.webp",
    "🍯": "pencil/food/mat_honey.webp",
    "💧": "pencil/props/clean.webp",
    "🫧": "pencil/props/foam.webp",
    "🧽": "pencil/props/sponge.webp",
    "🍄": "pencil/town/decor-toadstool.webp",
    "🐋🐳": "pencil/town/treat-whale.webp",
    "🦋": "pencil/gear/cape_butterfly.webp",
    "👑": "items/hat_crown.png",
    "🏴‍☠️": "items/hat_pirate.png",
    "🐨": "items/pet_koala.png",
    "🦫🦆": "items/pet_platypus.png",
    "🐻": "items/pet_wombat.png",
    "🐹": "pencil/pets/pet_quokka-grown.webp",
    "🦉": "pencil/pets/pet_wood_owl-grown.webp",
    "🐲🐉": "pencil/pets/pet_boss_cloud_dragon-grown.webp",
    "🍎": "pencil/picnic/apple.webp",
    "🍓": "pencil/picnic/strawberry.webp",
    "🥪": "pencil/picnic/sandwich.webp",
    "🍪": "pencil/picnic/cookie.webp",
}
PATHS = {**REUSED, **REUSED_SECOND}


def draw(job):
    """Pictures that did not change since the last run come from a cache"""
    emojis, seed = job
    src = (ASSETS / PATHS[emojis]).read_bytes() if emojis in PATHS else f"{seed}{inspect.getsource(DRAWN[emojis])}".encode()
    kept = Path(tempfile.gettempdir()) / "pencil-icons" / f"{CELL}-{hashlib.md5(src).hexdigest()}.png"
    if kept.exists():
        return Image.open(kept).convert("RGBA")
    im = draw_new(emojis, seed)
    kept.parent.mkdir(exist_ok=True)
    im.save(kept)
    return im


def draw_new(emojis, seed):
    if emojis in PATHS:
        im = Image.open(ASSETS / PATHS[emojis]).convert("RGBA")
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    else:
        t = Small(100, 100, seed)
        DRAWN[emojis](t)
        im = t.cut(CELL * 3, 26)
    return pen.fit(im, CELL - 4)


def split(emojis):
    """One string of emoji into single ones; a joined family stays whole"""
    out = []
    for c in emojis:
        if out and (c in "\ufe0f\u200d" or out[-1].endswith("\u200d")):
            out[-1] += c
        else:
            out.append(c)
    return [e.replace("\ufe0f", "") for e in out]


if __name__ == "__main__":
    names = [*DRAWN]
    sheets = {"icons": [*names[:SECOND], *REUSED], "icons-2": [*names[SECOND:], *REUSED_SECOND]}
    out = []
    with ProcessPoolExecutor(8) as pool:
        for n, (name, names) in enumerate(sheets.items()):
            ims = list(pool.map(draw, [(e, 600 + n * 200 + i) for i, e in enumerate(names)]))
            rows = math.ceil(len(ims) / COLS)
            sheet = Image.new("RGBA", (COLS * CELL, rows * CELL))
            for i, im in enumerate(ims):
                sheet.alpha_composite(im, (i % COLS * CELL + (CELL - im.width) // 2, i // COLS * CELL + (CELL - im.height) // 2))
            pen.save(sheet, f"ui/{name}", 62)
            lines = "".join(f"      '{' '.join(dict.fromkeys(split(e)))}',\n" for e in names)
            out.append(f"  {{\n    url: './assets/pencil/ui/{name}.webp',\n    rows: {rows},\n    cells: [\n{lines}    ],\n  }},\n")
    (Path(__file__).resolve().parent.parent / "src/ui/iconSheet.ts").write_text(
        f"// Written by scripts/pencil-icons.py. One line per square, left to right.\nexport const SHEET_COLS = {COLS};\n/** The first is for the pages every visit shows, the second only loads where it is used */\nexport const SHEETS: ReadonlyArray<{{ url: string; rows: number; cells: readonly string[] }}> = [\n{''.join(out)}];\n")

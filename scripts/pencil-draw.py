#!/usr/bin/env python3
"""
Draws coloured-pencil pictures with code: zigzag scribbles, paper grain, wobbly double outlines.
No account, no quota, same hand every time. Shapes are a few points each, on a 1000 x 1000 sheet.
Finished game pictures land in public/assets/pencil/. Rules for the look: docs/ART-STYLE.md.

Run: uv run --with pillow --with numpy python3 scripts/pencil-draw.py [name ...]
"""
import math, random, sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "pencil"
INK = (52, 50, 58)
ORANGE, RED, PINK, TEAL, SKY = (243, 128, 42), (224, 52, 64), (236, 84, 128), (38, 150, 136), (92, 164, 220)
PURPLE, YELLOW, GREEN, BROWN, GREY, WHITE = (142, 84, 178), (250, 204, 44), (92, 176, 74), (150, 98, 58), (140, 142, 150), (238, 238, 240)


PAPER = (0.995, 0.99, 0.975)


def darker(c, k=0.62):
    return tuple(int(v * k) for v in c)


def curve(points, closed=True, steps=14):
    """Smooth line through a few points (Catmull-Rom)"""
    p = [np.array(q, float) for q in points]
    n = len(p)
    out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = (p[(i + k) % n] if closed else p[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2))
        for s in range(steps):
            t = s / steps
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    if not closed:
        out.append(tuple(p[-1]))
    return out


def blob(cx, cy, rx, ry=None, n=12, wob=0.03, rot=0.0):
    ry = ry or rx
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = 1 + random.uniform(-wob, wob)
        x, y = rx * k * math.cos(a), ry * k * math.sin(a)
        pts.append((cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)))
    return curve(pts)


class Sheet:
    def __init__(self, w=1000, h=1000, seed=1, opaque=False):
        random.seed(seed)
        rng = np.random.default_rng(seed)
        self.w, self.h = w, h
        self.rgb = np.ones((h, w, 3), np.float32)
        self.alpha = np.full((h, w), 1.0 if opaque else 0.0, np.float32)
        # Paper tooth: pencil catches the bumps and skips the hollows
        fine = Image.fromarray(rng.integers(0, 256, (h // 2, w // 2), np.uint8)).resize((w, h), Image.Resampling.BICUBIC)
        n = np.asarray(fine.filter(ImageFilter.GaussianBlur(1.1)), np.float32)
        self.tooth = np.clip(0.5 + (n - n.mean()) / (n.std() * 3.0), 0, 1)

    def _window(self, pts, pad):
        """Only the part of the sheet that a stroke can touch: (slices, x0, y0, width, height)"""
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        x0, y0 = max(0, int(min(xs) - pad)), max(0, int(min(ys) - pad))
        x1, y1 = min(self.w, int(max(xs) + pad) + 1), min(self.h, int(max(ys) + pad) + 1)
        return (slice(y0, y1), slice(x0, x1)), x0, y0, max(1, x1 - x0), max(1, y1 - y0)

    def _lay(self, win, mask, colour, strength=1.0):
        """Pencil on paper: mostly covering wax, a little see-through, broken up by the paper's tooth"""
        m = np.asarray(mask, np.float32) / 255
        press = m * np.clip(0.35 + 1.05 * self.tooth[win] + (m - 0.6) * 0.5, 0, 1) * strength
        ink = np.array(colour, np.float32) / 255
        cover = press[..., None]
        self.rgb[win] = self.rgb[win] * (1 - cover) + (0.72 * ink + 0.28 * self.rgb[win] * ink) * cover
        return press

    @staticmethod
    def _area(x0, y0, w, h, shape, holes=()):
        im = Image.new("L", (w, h))
        d = ImageDraw.Draw(im)
        d.polygon([(x - x0, y - y0) for x, y in shape], fill=255)
        for hole in holes:
            d.polygon([(x - x0, y - y0) for x, y in hole], fill=0)
        return im

    def scribble(self, shape, colour, angle=60, gap=11, width=13, holes=(), region=None, strength=1.0, spill=5):
        """Long back-and-forth strokes across the shape, spilling a few pixels over its edge"""
        win, x0, y0, w, h = self._window(shape, spill + 3)
        clip = self._area(x0, y0, w, h, shape, holes).filter(ImageFilter.MaxFilter(spill * 2 + 1))
        if region is not None:
            clip = Image.fromarray(np.minimum(np.asarray(clip), np.asarray(self._area(x0, y0, w, h, region))))
        im = Image.new("L", (w, h))
        d = ImageDraw.Draw(im)
        reach = math.hypot(w, h) / 2 + 20
        a = math.radians(angle)
        ux, uy, vx, vy = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
        off, side = -reach, 1
        while off < reach:
            # strokes come in short runs, like a hand resting between them
            start = -reach
            while start < reach:
                run, lead, bow = random.uniform(150, 330), random.uniform(0, 40), random.uniform(-9, 9)
                pts = []
                for k in range(7):
                    t = k / 6
                    along = start - lead + (run + lead) * (t if side > 0 else 1 - t)
                    o = off + bow * math.sin(math.pi * t) + random.uniform(-1.6, 1.6)
                    pts.append((w / 2 + ux * along + vx * o, h / 2 + uy * along + vy * o))
                d.line(pts, fill=random.randint(150, 255), width=max(2, round(width * random.uniform(0.7, 1.15))), joint="curve")
                start += run
            side = -side
            off += gap * random.uniform(0.65, 1.45)
        soft = np.asarray(im.filter(ImageFilter.GaussianBlur(1.0)), np.float32)
        self._lay(win, soft * (np.asarray(clip, np.float32) / 255), colour, strength)

    def line(self, pts, colour=INK, width=9, passes=2, wob=3.2, closed=False, press=235):
        """Wobbly pencil line, drawn more than once and never quite on the same spot"""
        pts = list(pts) + ([pts[0]] if closed else [])
        win, x0, y0, w, h = self._window(pts, width + wob * 4 + 4)
        for n in range(passes):
            im = Image.new("L", (w, h))
            d = ImageDraw.Draw(im)
            ph = [random.uniform(0, 6.28) for _ in range(4)]
            wide = width * (1 if n == 0 else 0.5)
            tone = press if n == 0 else press - 60
            prev = None
            for i, (x, y) in enumerate(pts):
                x += wob * (1 + n * 0.6) * (math.sin(i * 0.21 + ph[0]) + 0.5 * math.sin(i * 0.53 + ph[1])) - x0
                y += wob * (1 + n * 0.6) * (math.cos(i * 0.19 + ph[2]) + 0.5 * math.sin(i * 0.47 + ph[3])) - y0
                if prev:
                    r = wide * (1 + 0.32 * math.sin(i * 0.13 + ph[1])) / 2
                    d.line([prev, (x, y)], fill=tone, width=max(2, round(r * 2)))
                    d.ellipse([x - r, y - r, x + r, y + r], fill=tone)
                prev = (x, y)
            p = self._lay(win, im.filter(ImageFilter.GaussianBlur(0.8)), colour)
            self.alpha[win] = np.maximum(self.alpha[win], np.asarray(im, np.float32) / 255 * np.clip(p * 1.6, 0, 1))

    def shape(self, pts, colour, angle=60, holes=(), line=9, shade=True, gap=11, dark=None):
        """One coloured-in thing: white paper, two scribble layers, darker right/bottom side, outline"""
        win, x0, y0, w, h = self._window(pts, 4)
        a = np.asarray(self._area(x0, y0, w, h, pts, holes).filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
        self.rgb[win] = self.rgb[win] * (1 - a[..., None]) + np.array(PAPER, np.float32) * a[..., None]
        self.alpha[win] = np.maximum(self.alpha[win], a)
        self.scribble(pts, colour, angle, gap, holes=holes)
        self.scribble(pts, colour, angle + random.choice((-34, 38)), gap * 1.7, holes=holes, strength=0.75)
        if shade:
            X0, X1, Y0, Y1 = x0, x0 + w, y0, y0 + h
            side = [(X0 + w * 0.72, Y0 - 20), (X1 + 20, Y0 - 20), (X1 + 20, Y1 + 20), (X0 + w * 0.1, Y1 + 20), (X0 + w * 0.55, Y0 + h * 0.72)]
            self.scribble(pts, dark or darker(colour), angle + 14, gap * 1.8, width=8, holes=holes, region=side, strength=0.8)
        if line:
            wob = min(3.2, 0.022 * min(w, h))  # small things wobble less, or circles turn into nuts
            self.line(pts, width=line, wob=wob, closed=True)
            for hole in holes:
                self.line(hole, width=line, wob=wob, closed=True)

    def limb(self, pts, colour, width, angle=70, line=9):
        """A branch or arm: a tube around a centre line, thinner at the end"""
        c = curve(pts, False, 8)
        left, right = [], []
        for i, (x, y) in enumerate(c):
            (ax, ay), (bx, by) = c[max(0, i - 1)], c[min(len(c) - 1, i + 1)]
            n = math.hypot(bx - ax, by - ay) or 1
            r = width / 2 * (1 - 0.35 * i / len(c))
            left.append((x - (by - ay) / n * r, y + (bx - ax) / n * r))
            right.append((x + (by - ay) / n * r, y - (bx - ax) / n * r))
        self.shape(left + right[::-1], colour, angle=angle, line=line, shade=False)

    def eye(self, x, y, r, look=(0, 0)):
        self.shape(blob(x, y, r, r * 0.92), WHITE, shade=False, line=8, gap=60)
        self.shape(blob(x + look[0] * r, y + look[1] * r, r * 0.42, r * 0.5), INK, shade=False, line=5, gap=6)

    def image(self):
        return Image.fromarray((np.clip(np.dstack([self.rgb, self.alpha]), 0, 1) * 255).astype(np.uint8), "RGBA")


# ---- the fine pencil: worn gear and shop pictures (docs/ART-STYLE.md). The Sheet above is the thick crayon. ----

GRAPHITE = (78, 70, 66)


def mix(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))


class Fine(Sheet):
    """Thin graphite outline, dense short hatching in three layers, a lit side and a shaded side"""

    def _soft(self, win, x0, y0, w, h, pts, blur, closed=True, width=0):
        im = Image.new("L", (w, h))
        d = ImageDraw.Draw(im)
        moved = [(x - x0, y - y0) for x, y in pts]
        if closed:
            d.polygon(moved, fill=255)
        else:
            d.line(moved, fill=255, width=width, joint="curve")
        return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255

    def paint(self, pts, colour, angle=55, holes=(), folds=(), wash=(), line=6, bulge=60, relief=1.0, stroke=(46, 5), light=None, dark=None, lit=0.0, solid=1.0):
        """
        One coloured-in thing. angle: hatching direction, a number or f(x, y).
        folds: (points, width, how much lighter or darker). wash: (shape, colour, blur, strength), a second colour melting in.
        bulge: how far the shading reaches in from the edge. lit: lifts or lowers the whole tone. solid: below 1 it is see-through.
        """
        win, x0, y0, w, h = self._window(pts, 6)
        mask = np.asarray(self._area(x0, y0, w, h, pts, holes).filter(ImageFilter.GaussianBlur(1.0)), np.float32) / 255
        # Light from the upper left: the edges facing it glow, the ones facing away fall into shade
        wide = np.pad(mask, bulge * 2)
        soft = np.asarray(Image.fromarray((wide * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(bulge * 0.55)), np.float32)[bulge * 2:-bulge * 2, bulge * 2:-bulge * 2] / 255
        gy, gx = np.gradient(soft)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        tone = 0.56 + lit + (gx * 0.75 + gy) * bulge * 0.62 * relief - 0.16 * relief * ((xx / w + yy / h) - 1)
        for line_pts, width, k in folds:
            tone = tone + k * np.minimum(1, 1.5 * self._soft(win, x0, y0, w, h, line_pts, width * 0.42, False, max(2, int(width))))
        tone = np.clip(tone, 0.02, 1.0)

        def maps(c, up, down):
            return np.array(up or mix(c, (255, 253, 244), 0.62), np.float32), np.array(c, np.float32), np.array(down or mix(darker(c, 0.6), (70, 60, 110), 0.14), np.float32)

        up, mid, down = (np.broadcast_to(v, (h, w, 3)).copy() for v in maps(colour, light, dark))
        for shape, c, blur, strength in wash:
            k = (self._soft(win, x0, y0, w, h, shape, blur) * strength)[..., None]
            for field, v in zip((up, mid, down), maps(c, None, None)):
                field[...] = field * (1 - k) + v * k

        def ramp(value, i=slice(None)):
            value = np.clip(value, 0, 1)[..., None]
            return np.where(value > 0.5, mid[i] + (up[i] - mid[i]) * (value * 2 - 1), down[i] + (mid[i] - down[i]) * value * 2)

        page = ramp(tone + 0.05)
        area = max(1.0, float(mask.sum()))
        rng = np.random.default_rng(random.randrange(1 << 30))
        length, width = stroke
        for turn, share in ((0, 0.62), (24, 0.42), (-9, 0.55)):
            im = Image.fromarray(np.clip(page, 0, 255).astype(np.uint8))
            d = ImageDraw.Draw(im)
            tries = int(area / (length * width) * 2.1 * (w * h) / area)
            cx, cy = rng.integers(0, w, tries), rng.integers(0, h, tries)
            on = mask[cy, cx] > 0.02
            cx, cy = cx[on], cy[on]
            colours = np.clip(ramp(tone[cy, cx] + rng.normal(0, 0.15, len(cx)), (cy, cx)), 0, 255).astype(np.uint8)
            for x, y, c, size, jig, bow, thick in zip(cx.tolist(), cy.tolist(), colours.tolist(), rng.uniform(0.45, 1.2, len(cx)).tolist(), rng.normal(0, 7, len(cx)).tolist(), rng.uniform(-3, 3, len(cx)).tolist(), rng.integers(max(1, width - 2), width + 2, len(cx)).tolist()):
                a = math.radians((angle(x + x0, y + y0) if callable(angle) else angle) + turn + jig)
                ux, uy, half = math.cos(a), math.sin(a), length * size / 2
                d.line([(x - ux * half, y - uy * half), (x - uy * bow, y + ux * bow), (x + ux * half, y + uy * half)], fill=tuple(c), width=thick)
            page = page * (1 - share) + np.asarray(im.filter(ImageFilter.GaussianBlur(0.7)), np.float32) * share
        # The paper's tooth stays a little pale under the pencil
        pale = (np.clip(0.42 - self.tooth[win], 0, 1) * 0.36)[..., None]
        page = page * (1 - pale) + 255 * np.array(PAPER, np.float32) * pale
        a = mask * solid
        below = self.alpha[win] * (1 - a)
        self.rgb[win] = np.where((a + below)[..., None] > 0.004, (page / 255 * a[..., None] + self.rgb[win] * below[..., None]) / np.maximum(a + below, 0.004)[..., None], self.rgb[win])
        self.alpha[win] = a + below
        if line:
            for edge in (pts, *holes):
                self.trace(edge, line, closed=True)

    def trace(self, pts, width=5, colour=GRAPHITE, closed=False, press=225):
        """A sharp pencil: one smooth line that presses harder here and lighter there"""
        pts = np.array([*pts, pts[0]] if closed else pts, float)
        far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        at = np.arange(0, far[-1], 2.0)
        ph = [random.uniform(0, 6.28) for _ in range(3)]
        x = np.interp(at, far, pts[:, 0]) + 0.8 * np.sin(at / 47 + ph[0])
        y = np.interp(at, far, pts[:, 1]) + 0.8 * np.sin(at / 53 + ph[1])
        win, x0, y0, w, h = self._window(list(zip(x, y)), width + 4)
        im = Image.new("L", (w, h))
        d = ImageDraw.Draw(im)
        half = width / 2 * (1 + 0.22 * np.sin(at / 71 + ph[2]))
        for px, py, r in zip((x - x0).tolist(), (y - y0).tolist(), half.tolist()):
            d.ellipse([px - r, py - r, px + r, py + r], fill=press)
        k = np.asarray(im.filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255 * (0.8 + 0.2 * self.tooth[win])
        ink = np.array(colour, np.float32) / 255
        self.rgb[win] = self.rgb[win] * (1 - k[..., None]) + ink * k[..., None]
        self.alpha[win] = np.maximum(self.alpha[win], k)

    def cut_out(self, border=20):
        """Scissors: a narrow rim of white paper and the faint grey edge of the cut"""
        a = Image.fromarray((np.clip(self.alpha, 0, 1) * 255).astype(np.uint8)).point(lambda v: 255 if v > 128 else 0)

        def grown(by):
            near = np.asarray(a.filter(ImageFilter.MaxFilter(by // 2 * 2 + 1)).filter(ImageFilter.GaussianBlur(by * 0.45)), np.float32) / 255
            return np.clip((near - 0.5) * by * 0.5 + 0.5, 0, 1)

        paper, rim = grown(border), grown(border + 5)
        base = np.array(PAPER, np.float32) * (0.985 + 0.015 * self.tooth[..., None])
        edge = np.array((150, 146, 140), np.float32) / 255
        under = edge * (1 - paper[..., None]) + base * paper[..., None]
        k = np.clip(self.alpha, 0, 1)
        whole = k + rim * (1 - k)
        out = (self.rgb * k[..., None] + under * (rim * (1 - k))[..., None]) / np.maximum(whole, 0.004)[..., None]
        return Image.fromarray((np.clip(np.dstack([out, whole]), 0, 1) * 255).astype(np.uint8), "RGBA")


def away_from(cx, cy, turn=0.0):
    """Hatching that fans out from a point, like hair from a parting or veins from a wing's root"""
    return lambda x, y: math.degrees(math.atan2(y - cy, x - cx)) + turn


# ---- finishing ----

def trim(im, pad=4):
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit(im, size):
    k = size / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.Resampling.LANCZOS)


def drop_shadow(im):
    """Soft graphite smudge under worn gear, so it reads as a thing lying on the hero, not printed on"""
    n = max(im.size)
    shade = Image.new("L", im.size)
    shade.paste(im.getchannel("A"), (round(n * 0.012), round(n * 0.022)))
    under = Image.new("RGBA", im.size, (*INK, 0))
    under.putalpha(shade.filter(ImageFilter.GaussianBlur(n * 0.01)).point(lambda v: int(v * 0.32)))
    return Image.alpha_composite(under, im)


def save(im, name, quality=86):
    path = OUT / f"{name}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, quality=quality, method=6, alpha_quality=90)
    print(f"{name:26} {im.width}x{im.height} {path.stat().st_size / 1024:6.1f} KB")


def mirror_y(im):
    out = Image.new(im.mode, (im.width, im.height * 2))
    out.paste(im, (0, 0))
    out.paste(im.transpose(Image.Transpose.FLIP_TOP_BOTTOM), (0, im.height))
    return out


def star(cx, cy, r, rot=-90, inner=0.45):
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(math.radians(rot + i * 36)), cy + (r if i % 2 == 0 else r * inner) * math.sin(math.radians(rot + i * 36))) for i in range(10)]


def dense(pts, step=14):
    """Straight-edged shape with enough points for the line to wobble"""
    out = []
    for (x0, y0), (x1, y1) in zip(pts, [*pts[1:], pts[0]]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        out += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
    return out


def heart(cx, cy, s):
    pts = []
    for i in range(60):
        t = 2 * math.pi * i / 60
        pts.append((cx + s * 16 * math.sin(t) ** 3 / 17, cy - s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17))
    return pts


# ---- pictures ----


def monster_snail():
    s = Sheet(seed=11)
    body = curve([(70, 600), (120, 500), (215, 500), (262, 585), (300, 700), (460, 760), (760, 775), (940, 862), (800, 893), (420, 900), (180, 893), (96, 800)])
    for x, y, lean in ((118, 330, -10), (236, 292, 12)):
        s.shape(curve([(x - 16 + lean, y), (x + 18 + lean, y), (x + 26, 540), (x - 14, 545)]), GREEN, line=8, shade=False)
    s.shape(body, GREEN, angle=25, line=11)
    s.shape(blob(570, 545, 300, 285, n=14, wob=0.025), YELLOW, angle=70, line=12, shade=False)
    # one long red scribble spiral, like the rose the girls draw
    spiral = []
    for i in range(330):
        t = i / 329
        a, r = -0.6 + t * 6.28 * 3.05, 268 * (1 - t) ** 0.85 + 8
        spiral.append((570 + r * math.cos(a), 545 + r * 0.95 * math.sin(a)))
    s.line(spiral, RED, 46, 2, 5, press=215)
    s.line(spiral, darker(RED, 0.7), 14, 2, 7, press=200)
    s.line(spiral, INK, 7, 1, 3)
    s.line(blob(570, 545, 300, 285, n=14, wob=0.02), INK, 11, 2, closed=True)
    s.eye(106, 300, 66, (-0.3, 0.2))
    s.eye(256, 250, 74, (0.34, -0.12))
    s.line(curve([(108, 655), (150, 700), (200, 696), (232, 655)], False), INK, 11, 1)
    s.shape(dense([(158, 692), (200, 694), (182, 738)]), WHITE, shade=False, line=6, gap=60)
    for x, y, r in ((160, 800, 24), (300, 830, 20), (640, 838, 22), (780, 838, 16)):
        s.shape(blob(x, y, r), TEAL, shade=False, line=6, gap=8)
    s.shape(blob(92, 640, 24, 16), PINK, shade=False, line=0, gap=9)
    return fit(trim(s.image()), 340)


def glasses_heart():
    s = Fine(1200, 640, seed=3)
    rose, deep = (240, 112, 158), (176, 44, 104)
    s.paint(curve([(520, 262), (560, 226), (600, 214), (640, 226), (680, 262), (672, 300), (636, 268), (600, 258), (564, 268), (528, 300)]), rose, 8, dark=deep, bulge=22, stroke=(26, 4))
    for sx in (-1, 1):
        s.paint(curve([(600 + sx * 520, 200), (600 + sx * 566, 196), (600 + sx * 574, 238), (600 + sx * 520, 262)]), rose, 80, dark=deep, bulge=18, stroke=(24, 4))
        cx = 600 + sx * 292
        s.paint(heart(cx, 300, 214), (255, 150, 190), 60, line=0, solid=0.16, relief=0.3)
        s.paint(heart(cx, 300, 268), rose, away_from(cx, 290, 78), holes=[heart(cx, 297, 198)], dark=deep, bulge=34, stroke=(34, 4), relief=1.3)
        # Light catching the rim
        s.line(curve([(cx - 212, 210), (cx - 176, 140), (cx - 112, 112)], False), (255, 246, 248), 13, 1, 1, press=205)
        s.line(curve([(cx + 62, 126), (cx + 108, 112)], False), (255, 246, 248), 11, 1, 1, press=190)
    return fit(trim(s.cut_out(20)), 360)


def makeup_rainbow():
    s = Fine(1000, 620, seed=8)
    for r, c in zip((400, 340, 280, 220), ((236, 92, 104), (250, 200, 74), (112, 190, 110), (92, 164, 222))):
        arc = lambda q: [(500 + q * math.cos(a), 480 - q * 0.92 * math.sin(a)) for a in np.linspace(0.02, math.pi - 0.02, 60)]
        s.paint(arc(r) + arc(r - 62)[::-1], c, away_from(500, 480, 90), bulge=24, line=0 if r < 400 else 6, stroke=(40, 5), relief=0.8)
    s.trace([(500 + 158 * math.cos(a), 480 - 158 * 0.92 * math.sin(a)) for a in np.linspace(0, math.pi, 40)], 6)
    for sx in (-1, 1):
        s.paint(curve([(500 + sx * (x - 500), y) for x, y in ((590, 520), (606, 452), (668, 440), (708, 380), (790, 384), (822, 436), (890, 440), (922, 500), (880, 556), (760, 562), (640, 560))]), (226, 236, 248), 30, light=(255, 255, 253), dark=(158, 180, 214), bulge=44, stroke=(34, 5), lit=0.18)
    return fit(trim(s.cut_out(26)), 256)


def makeup_butterfly():
    s = Sheet(seed=8)
    for sx in (-1, 1):
        X = lambda v: 500 + sx * v
        s.shape(curve([(X(20), 560), (X(120), 560), (X(290), 640), (X(270), 800), (X(150), 830), (X(50), 700)]), TEAL, angle=40 * sx, line=17)
        s.shape(curve([(X(20), 520), (X(110), 300), (X(290), 150), (X(430), 220), (X(410), 430), (X(230), 560)]), ORANGE, angle=60 * sx, line=17, dark=PINK)
        s.shape(blob(X(280), 330, 66), PINK, line=0, shade=False)
        s.line(curve([(X(8), 370), (X(40), 250), (X(110), 180)], False), INK, 14, 1)
    s.shape(blob(500, 560, 38, 200), INK, line=10, shade=False, gap=8)
    return drop_shadow(fit(trim(s.image(), 12), 300))


def cape_hero():
    s = Fine(1300, 1240, seed=21)
    red, deep = (222, 58, 62), (124, 22, 48)
    # The lining shows where the hem swings up
    s.paint(curve([(96, 1050), (240, 1000), (420, 1060), (650, 1010), (880, 1060), (1060, 1000), (1204, 1050), (1120, 1120), (900, 1130), (650, 1100), (400, 1130), (180, 1120)]), (150, 34, 58), 84, dark=(86, 14, 40), bulge=40)
    hem = [(1240, 1030), (1160, 1120), (1040, 1085), (930, 1030), (820, 1120), (700, 1165), (590, 1080), (480, 1050), (380, 1130), (270, 1150), (170, 1070), (60, 1035)]
    cape = curve([(440, 96), (540, 62), (650, 54), (760, 62), (860, 96), (960, 170), (1040, 330), (1110, 560), (1180, 800), *hem, (120, 800), (190, 560), (260, 330), (340, 170)])
    valleys = [[(500, 130), (400, 420), (300, 760), (232, 1110)], [(580, 130), (540, 480), (500, 800), (478, 1050)], [(720, 130), (770, 480), (800, 800), (890, 1050)], [(800, 130), (900, 420), (1000, 760), (1082, 1080)]]
    ridges = [[(450, 140), (330, 440), (220, 760), (160, 1040)], [(540, 130), (470, 440), (410, 780), (370, 1110)], [(650, 130), (655, 500), (650, 800), (690, 1140)], [(765, 130), (840, 440), (900, 760), (985, 1050)], [(850, 140), (970, 440), (1080, 760), (1160, 1090)]]
    valleys, ridges = ([curve(v, False, 20) for v in group] for group in (valleys, ridges))
    s.paint(cape, red, away_from(650, -700), dark=deep, bulge=80, stroke=(64, 5), folds=[(v, 60, -0.34) for v in valleys] + [(r, 50, 0.25) for r in ridges])
    for v in valleys:
        s.trace(v[8:], 4, (112, 24, 44), press=170)
    gold, amber = (248, 196, 62), (186, 116, 30)
    s.paint(dense(star(650, 600, 196)), gold, 58, dark=amber, bulge=46, stroke=(36, 5), relief=1.3)
    for i in range(5):
        a = math.radians(-90 + 72 * i)
        s.trace([(650, 600), (650 + 168 * math.cos(a), 600 + 168 * math.sin(a))], 3, (170, 112, 36), press=150)
    s.paint(curve([(420, 110), (530, 60), (650, 46), (770, 60), (880, 110), (868, 168), (760, 128), (650, 116), (540, 128), (432, 168)]), gold, 6, dark=amber, bulge=26, stroke=(34, 5), relief=1.2)

    b = Fine(700, 640, seed=22)
    for sx in (-1, 1):
        X = lambda v: 350 + sx * v
        b.paint(curve([(X(6), 300), (X(70), 330), (X(150), 480), (X(178), 580), (X(112), 548), (X(64), 588), (X(22), 440)]), red, 78, dark=deep, bulge=36, stroke=(40, 5))
        b.paint(curve([(X(20), 262), (X(110), 150), (X(230), 92), (X(300), 140), (X(306), 280), (X(270), 392), (X(150), 372), (X(30), 320)]), red, away_from(350, 285), dark=deep, bulge=54, stroke=(44, 5), relief=1.2,
                folds=[(curve([(X(50), 280), (X(150), 240), (X(240), 200)], False), 26, -0.36), (curve([(X(50), 300), (X(150), 310), (X(220), 320)], False), 22, -0.32)])
        b.trace(curve([(X(56), 276), (X(140), 240), (X(206), 212)], False), 4, (112, 24, 44), press=180)
        b.trace(curve([(X(56), 306), (X(130), 310), (X(186), 318)], False), 4, (112, 24, 44), press=180)
    b.paint(blob(350, 286, 74, 72, wob=0.01), gold, 50, dark=amber, bulge=30, stroke=(26, 4), relief=1.4)
    b.line(curve([(312, 268), (326, 244), (350, 234)], False), (255, 252, 236), 11, 1, 1, press=215)
    save(fit(trim(b.cut_out(26)), 200), "gear/cape_hero_front")
    return fit(trim(s.cut_out(26)), 460)


def cape_fairy():
    s = Fine(1700, 1240, seed=31)
    aqua, lilac, vein = (138, 214, 230), (188, 160, 232), (74, 140, 168)
    for sx in (-1, 1):
        X = lambda v: 850 + sx * v
        side = lambda pts: [(X(x), y) for x, y in pts]
        lower = curve(side([(20, 640), (150, 660), (330, 720), (470, 830), (520, 980), (470, 1120), (350, 1170), (220, 1080), (120, 900)]))
        upper = curve(side([(20, 600), (90, 400), (230, 210), (430, 90), (640, 60), (770, 130), (800, 290), (740, 470), (600, 620), (400, 700), (180, 690)]))
        s.paint(lower, aqua, away_from(X(0), 640), dark=(66, 128, 172), light=(240, 253, 252), bulge=90, stroke=(56, 5), lit=0.1, wash=[(side([(330, 900), (560, 860), (560, 1220), (260, 1220)]), lilac, 70, 0.85)])
        s.paint(upper, aqua, away_from(X(0), 620), dark=(66, 128, 172), light=(240, 253, 252), bulge=110, stroke=(60, 5), lit=0.1, wash=[(side([(560, 0), (860, 0), (860, 520), (680, 520), (600, 260)]), lilac, 80, 0.9)])
        for end, bend in (((700, 150), -50), ((750, 300), -20), ((660, 480), 20), ((470, 640), 30), ((470, 130), -60)):
            v = curve(side([(50, 600), (end[0] * 0.55, 600 + (end[1] - 600) * 0.55 + bend), end]), False, 20)
            s.trace(v, 4, vein, press=190)
            for k, turn in ((24, 1), (30, -1)):  # little side veins
                x, y = v[k]
                s.trace(curve([(x, y), (x + sx * 46, y + turn * 26), (x + sx * 84, y + turn * 66)], False, 8), 3, vein, press=130)
        for end in ((460, 900), (420, 1090), (280, 1080)):
            s.trace(curve(side([(50, 660), (end[0] * 0.55, 660 + (end[1] - 660) * 0.45), end]), False, 20), 4, vein, press=180)
        for x, y, r in ((690, 215, 34), (712, 350, 26), (600, 160, 22), (440, 1010, 30), (360, 1110, 20)):
            s.paint(blob(X(x), y, r, n=20, wob=0), (250, 214, 120), 40, bulge=14, stroke=(16, 4), line=4)
        for x, y, r in ((380, 330, 34), (560, 420, 26), (300, 850, 24)):
            s.paint(dense(star(X(x), y, r, inner=0.36), 8), (255, 252, 226), 40, bulge=10, stroke=(14, 3), line=3, lit=0.3, relief=0.4)
    s.paint(blob(850, 622, 34, 92, n=20, wob=0), lilac, 86, bulge=22, stroke=(26, 4), relief=1.3)
    return fit(trim(s.cut_out(26)), 512)


def cape_leaf_cloak():
    s = Fine(1400, 1240, seed=41)

    def leaf(x, y, long, wide, lean, c):
        a = math.radians(90 + lean)
        at = lambda u, v: (x + math.cos(a) * u * long - math.sin(a) * v * wide, y + math.sin(a) * u * long + math.cos(a) * v * wide)
        edge = [at(0, 0), at(0.16, 0.34), at(0.42, 0.5), at(0.7, 0.36), at(0.9, 0.12), at(1.02, 0), at(0.9, -0.12), at(0.7, -0.36), at(0.42, -0.5), at(0.16, -0.34)]
        s.paint(curve(edge, steps=10), c, lambda px, py: 90 + lean + (38 if (px - x) * math.sin(a) - (py - y) * math.cos(a) < 0 else -38), bulge=38, stroke=(38, 5), line=5, folds=[([at(0.05, 0.05), at(0.92, 0.05)], 14, -0.25)])
        rib = darker(c, 0.62)
        s.trace([at(u, 0) for u in np.linspace(0.02, 0.94, 12)], 5, rib, press=210)
        for u in (0.24, 0.42, 0.6):
            for side in (-1, 1):
                s.trace(curve([at(u, 0), at(u + 0.1, side * 0.17), at(u + 0.17, side * 0.31)], False, 6), 3, rib, press=160)

    s.paint(curve([(560, 130), (700, 100), (840, 130), (1000, 520), (1230, 1010), (960, 1060), (700, 1070), (440, 1060), (170, 1010), (400, 520)]), (62, 120, 64), 80, line=0)
    greens = [(104, 178, 84), (128, 194, 92), (84, 160, 88), (150, 200, 88)]
    for y, half, n, long, wide in ((850, 520, 8, 320, 200), (640, 430, 7, 320, 200), (430, 330, 6, 310, 190), (240, 230, 5, 290, 170), (92, 190, 5, 250, 150)):
        order = sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2))
        for i in order:
            u = i / (n - 1) * 2 - 1
            leaf(700 + u * half, y + 26 * abs(u) + random.uniform(-8, 8), long * random.uniform(0.94, 1.04), wide, -u * 20 + random.uniform(-3, 3), greens[(i * 3 + y // 100) % 4])
    for sx in (-1, 1):  # collar
        for d, lean in ((210, 74), (120, 84)):
            leaf(700 + sx * 18, 118, d, 104, -sx * lean, greens[1 if d > 150 else 3])
    s.paint(blob(700, 122, 56, wob=0.01), (248, 196, 62), 50, dark=(186, 116, 30), bulge=26, stroke=(22, 4), relief=1.4)
    s.line(curve([(672, 110), (682, 92), (700, 84)], False), (255, 252, 236), 9, 1, 1, press=215)
    return fit(trim(s.cut_out(26)), 480)


def hair_pigtails():
    """Drawn round an empty face: 700 px is one head width and (750, 400) the middle of the hairline, see `hair` in src/heroRig.ts"""
    s = Fine(1500, 1080, seed=51)
    P = lambda x, y: (750 + 700 * x, 400 + 700 * y)
    pink, deep, strand = (244, 150, 188), (176, 74, 128), (178, 82, 132)
    for sx in (-1, 1):
        tail = curve([P(sx * x, y) for x, y in ((0.58, 0.06), (0.70, -0.07), (0.86, -0.03), (0.965, 0.14), (0.985, 0.36), (0.93, 0.58), (0.83, 0.76), (0.80, 0.62), (0.70, 0.66), (0.71, 0.46), (0.64, 0.26))])
        locks = [curve([P(sx * x, y) for x, y in pts], False, 16) for pts in (((0.62, 0.07), (0.78, 0.10), (0.89, 0.32), (0.84, 0.70)), ((0.62, 0.09), (0.73, 0.18), (0.80, 0.38), (0.78, 0.58)), ((0.63, 0.05), (0.80, 0.02), (0.94, 0.24), (0.91, 0.54)))]
        s.paint(tail, pink, lambda x, y, sx=sx: 90 - sx * (52 - 0.17 * (y - 380)), dark=deep, bulge=60, stroke=(62, 5), relief=1.2, folds=[(locks[0], 24, -0.24), (locks[1], 20, -0.2), (curve([P(sx * 0.74, 0.02), P(sx * 0.88, 0.12), P(sx * 0.93, 0.32)], False), 34, 0.28)])
        for lock in locks:
            s.trace(lock[4:], 4, strand, press=180)
    face = [(0.565, 0.40), (0.47, 0.27), (0.43, 0.14), (0.38, 0.105), (0.27, 0.10), (0.15, 0.065), (0.05, -0.01), (0.0, -0.035), (-0.05, 0.0), (-0.15, 0.07), (-0.27, 0.10), (-0.38, 0.105), (-0.43, 0.14), (-0.47, 0.27), (-0.565, 0.40)]
    cap = curve([P(x, y) for x, y in face + [(-0.60, 0.22), (-0.59, 0.02), (-0.53, -0.18), (-0.39, -0.33), (-0.2, -0.405), (0, -0.425), (0.2, -0.405), (0.39, -0.33), (0.53, -0.18), (0.59, 0.02), (0.60, 0.22)]])
    shine = curve([P(x, y) for x, y in ((-0.5, -0.06), (-0.36, -0.2), (-0.18, -0.27), (0.02, -0.285), (0.2, -0.27), (0.38, -0.19), (0.5, -0.06))], False)
    s.paint(cap, pink, away_from(*P(0, -0.5)), dark=deep, bulge=70, stroke=(64, 5), folds=[(shine, 46, 0.34), ([P(0, -0.4), P(0, -0.05)], 20, -0.3)])
    for x0, x1, y1 in ((0.03, 0.11, 0.035), (0.07, 0.21, 0.075), (0.12, 0.32, 0.09), (0.17, 0.43, 0.10), (0.22, 0.51, 0.24), (0.27, 0.56, 0.30)):
        for sx in (-1, 1):
            s.trace(curve([P(sx * x0, -0.405 + x0 * 0.12), P(sx * (x0 * 0.35 + x1 * 0.72), -0.16), P(sx * x1, y1)], False, 20)[3:], 4, strand, press=165)
    s.trace([P(0.004 * math.sin(i), -0.41 + 0.37 * i / 12) for i in range(13)], 4, strand)
    for sx in (-1, 1):  # ties
        for turn in (-1, 1):
            s.paint(curve([P(sx * 0.615, 0.075), P(sx * (0.615 + turn * 0.05), 0.075 - 0.075), P(sx * (0.615 + turn * 0.12), 0.075 - 0.06), P(sx * (0.615 + turn * 0.125), 0.075 + 0.05), P(sx * (0.615 + turn * 0.05), 0.075 + 0.06)]), (250, 206, 78), away_from(*P(sx * 0.615, 0.075)), dark=(196, 126, 36), bulge=26, stroke=(24, 4), relief=1.2)
        s.paint(blob(*P(sx * 0.615, 0.075), 25, wob=0.01), (250, 206, 78), 40, dark=(196, 126, 36), bulge=14, stroke=(16, 4))
    return fit(s.cut_out(24), 512)


def wand_flower():
    s = Sheet(420, 1200, seed=14)
    s.shape(dense([(190, 380), (226, 380), (232, 1170), (188, 1172)]), BROWN, angle=86, line=11, gap=8)
    s.shape(curve([(212, 560), (110, 540), (40, 590), (120, 640)]), GREEN, angle=20, line=11)
    s.shape(curve([(212, 520), (310, 480), (386, 520), (310, 585)]), GREEN, angle=160, line=11)
    for i in range(6):
        a = math.radians(60 * i + 8)
        s.shape(blob(210 + 108 * math.cos(a), 215 + 108 * math.sin(a), 84, 66, rot=a), PINK, angle=60 * i + 20, line=11, dark=RED)
    s.shape(blob(210, 215, 62), YELLOW, line=11, dark=ORANGE)
    return drop_shadow(fit(trim(s.image(), 12), 300))


def shoes_rainboots():
    s = Sheet(seed=17)
    s.shape(curve([(470, 130), (800, 130), (818, 420), (850, 720), (840, 850), (500, 868), (200, 866), (110, 800), (130, 690), (260, 620), (420, 590), (462, 440)]), YELLOW, angle=65, line=20, dark=ORANGE, gap=13)
    s.shape(dense([(96, 818), (858, 818), (862, 905), (690, 912), (680, 890), (560, 890), (548, 914), (110, 912)]), TEAL, angle=10, line=18)
    s.shape(dense([(452, 100), (822, 100), (826, 200), (456, 204)]), TEAL, angle=80, line=18)
    return drop_shadow(fit(trim(s.image(), 12), 300))



def hat_wizard():
    s = Sheet(1000, 1000, seed=9)
    s.shape(curve([(30, 850), (180, 770), (500, 735), (820, 765), (970, 840), (850, 915), (500, 950), (150, 922)]), PURPLE, angle=14, line=13)
    s.shape(curve([(255, 815), (330, 600), (430, 300), (520, 120), (640, 40), (770, 110), (840, 230), (730, 205), (660, 260), (700, 480), (752, 810), (500, 858)]), PURPLE, angle=64, line=13, dark=(84, 44, 122))
    s.shape(curve([(262, 740), (500, 790), (738, 735), (756, 822), (500, 872), (240, 826)]), YELLOW, angle=20, line=11, dark=ORANGE)
    for x, y, r, rot in ((470, 420, 66, -80), (590, 610, 74, -100), (400, 640, 50, -60), (610, 200, 48, -90), (170, 850, 42, -90), (840, 845, 44, -70), (560, 906, 34, -90)):
        s.shape(dense(star(x, y, r, rot), 8), YELLOW, shade=False, line=8, gap=8)
    return drop_shadow(fit(trim(s.image(), 12), 300))


# ---- roadside things: four per biome, each on a 700 x 700 sheet ----

def tree(s, x, y, leaf, r, trunk=BROWN, fruit=None):
    s.shape(curve([(x - 34, 690), (x - 24, y), (x + 26, y), (x + 40, 690)]), trunk, angle=84, line=8)
    s.shape(curve([(x + r * k * math.cos(a), y - r * 0.35 + r * 0.92 * k * math.sin(a)) for a, k in ((i * 6.283 / 18, 1.06 if i % 2 else 0.9) for i in range(18))], steps=8), leaf, angle=50, line=9)
    for fx, fy in fruit or ():
        s.shape(blob(x + fx * r, y + fy * r, 23), RED, line=7, gap=8, shade=False)


def pine(s, green, snow=False):
    s.shape(dense([(322, 560), (380, 560), (384, 690), (318, 690)]), BROWN, angle=85, line=8)
    for y, w, h in ((400, 230, 210), (240, 180, 200), (90, 120, 190)):
        s.shape(dense([(350, y - 60), (350 + w, y + h), (350 + w * 0.4, y + h - 26), (350, y + h + 8), (350 - w * 0.45, y + h - 24), (350 - w, y + h - 6)]), green, angle=66, line=9)
        if snow:
            s.shape(dense([(350, y - 60), (350 + w * 0.42, y + h * 0.34), (350 + w * 0.12, y + h * 0.24), (350 - w * 0.12, y + h * 0.4), (350 - w * 0.44, y + h * 0.32)]), WHITE, line=7, gap=40, shade=False)


def flower(s, x, y, r, petals, colour, stem_to, eye=YELLOW):
    s.line(curve([(x, y), (x - 10, (y + stem_to) / 2), (x + 6, stem_to)], False), GREEN, max(11, r * 0.2), 2, 3)
    for i in range(petals):
        a = 2 * math.pi * i / petals + 0.2
        s.shape(blob(x + r * 0.66 * math.cos(a), y + r * 0.66 * math.sin(a), r * 0.42, r * 0.27, rot=a), colour, angle=math.degrees(a) + 20, line=7, shade=False, gap=9)
    s.shape(blob(x, y, r * 0.4), eye, line=8, gap=8)


def rock(s, x, y, rx, ry, colour=GREY):
    s.shape(curve([(x - rx, y), (x - rx * 0.8, y - ry * 0.7), (x - rx * 0.2, y - ry), (x + rx * 0.5, y - ry * 0.85), (x + rx, y - ry * 0.2), (x + rx * 0.9, y + 8), (x, y + 14)]), colour, angle=38, line=10)


def crystal(s, x, top, w, colour, lean=0.0):
    b, dx = 680, lean * 200
    s.shape(dense([(x - w, b), (x - w + dx, top + 80), (x + dx, top), (x + w + dx, top + 90), (x + w, b)]), colour, angle=74, line=9)
    s.line([(x - w * 0.2, b - 10), (x - w * 0.1 + dx * 0.5, (b + top) / 2), (x + dx, top + 8)], INK, 6, 1, 2)


def palm(s, x=350, top=210, k=1.0):
    s.shape(curve([(x - 36, 690), (x - 6, 460), (x + 22, top), (x + 58, top), (x + 40, 460), (x + 34, 690)]), BROWN, angle=8, line=8)
    for a in (-168, -128, -88, -46, -8, 34, 150):
        r = math.radians(a)
        ex, ey = x + 40 + 255 * k * math.cos(r), top + 165 * k * math.sin(r) + 70
        mx, my = (x + 40 + ex) / 2, (top + ey) / 2
        s.shape(curve([(x + 40, top), (mx, my - 72), (ex, ey), (mx, my - 14)]), GREEN if a % 4 else TEAL, angle=a, line=8, gap=10)


def volcano(s):
    s.shape(curve([(300, 210), (250, 130), (300, 60), (380, 40), (450, 90), (440, 170), (400, 215)]), GREY, line=8)
    s.shape(curve([(30, 690), (170, 470), (260, 240), (430, 235), (520, 470), (670, 690), (350, 696)]), (124, 84, 92), angle=70, line=10)
    s.shape(curve([(262, 245), (430, 240), (455, 330), (410, 420), (380, 330), (345, 500), (315, 350), (270, 390), (242, 320)]), ORANGE, angle=82, line=9, dark=RED)


def lava_rock(s):
    rock(s, 350, 660, 270, 330, (98, 92, 100))
    for pts in ([(180, 520), (290, 470), (340, 560), (300, 660)], [(290, 470), (380, 380), (470, 460), (560, 440)], [(340, 560), (460, 590), (540, 660)]):
        s.line(curve(pts, False), ORANGE, 20, 2, 4)


def fire_flower(s):
    s.line(curve([(350, 330), (338, 520), (352, 690)], False), GREEN, 22, 2, 3)
    for sx in (-1, 1):
        s.shape(curve([(350, 610), (350 + sx * 90, 520), (350 + sx * 190, 510), (350 + sx * 110, 600)]), GREEN, angle=20, line=8)
        s.shape(dense([(350, 400), (350 + sx * 190, 330), (350 + sx * 205, 150), (350 + sx * 110, 230)]), ORANGE, angle=60 * sx, line=9)
    s.shape(dense([(210, 390), (240, 190), (300, 260), (350, 60), (402, 260), (462, 190), (490, 390), (350, 430)]), RED, angle=80, line=10, dark=ORANGE)


def bare_tree(s):
    s.shape(curve([(280, 690), (310, 520), (300, 380), (390, 380), (384, 520), (440, 690)]), (112, 84, 72), angle=84, line=9)
    for pts, w in (([(330, 400), (250, 290), (130, 230)], 34), ([(360, 400), (440, 260), (580, 190)], 34), ([(345, 400), (340, 230), (300, 70)], 30), ([(250, 290), (210, 170)], 20), ([(450, 255), (470, 110)], 20)):
        s.limb(pts, (126, 96, 82), w + 10)


def lamp(s):
    s.shape(dense([(326, 240), (374, 240), (380, 690), (320, 690)]), (92, 100, 130), angle=85, line=8)
    s.shape(dense([(270, 660), (430, 660), (440, 694), (262, 694)]), (92, 100, 130), line=8)
    s.shape(blob(350, 165, 100), YELLOW, line=10, dark=ORANGE)
    s.shape(dense([(270, 62), (430, 58), (400, 24), (300, 28)]), TEAL, line=8)


def gear_wheel(s):
    pts = []
    for i in range(10):
        a = 2 * math.pi * i / 10
        for da, r in ((-0.2, 200), (-0.14, 262), (0.14, 262), (0.2, 200)):
            pts.append((350 + r * math.cos(a + da), 370 + r * math.sin(a + da)))
    s.shape(dense([(300, 480), (400, 480), (450, 692), (250, 692)]), BROWN, line=9)
    s.shape(dense(pts), ORANGE, angle=48, holes=[blob(350, 370, 78)], line=11)


def windmill(s):
    s.shape(dense([(270, 300), (430, 300), (490, 690), (210, 690)]), (250, 226, 180), angle=78, line=9)
    s.shape(dense([(300, 560), (400, 560), (404, 690), (296, 690)]), BROWN, angle=85, line=8)
    s.shape(dense([(245, 304), (350, 190), (456, 304)]), RED, line=9)
    for i, c in enumerate((RED, YELLOW, TEAL, SKY)):
        a = math.radians(38 + i * 90)
        u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        s.shape(dense([(350 + u[0] * r + v[0] * o, 290 + u[1] * r + v[1] * o) for r, o in ((40, -8), (262, -14), (262, 64), (70, 52))]), c, angle=38 + i * 90, line=8)
    s.shape(blob(350, 290, 28), INK, line=6, shade=False, gap=7)


def robot(s):
    s.line([(350, 130), (356, 40)], INK, 12)
    s.shape(blob(356, 40, 24), RED, line=7, gap=8)
    for x in (270, 430):
        s.shape(dense([(x - 34, 560), (x + 34, 560), (x + 40, 692), (x - 40, 692)]), (110, 140, 190), line=9)
    for sx in (-1, 1):
        s.shape(dense([(350 + sx * 160, 360), (350 + sx * 240, 420), (350 + sx * 236, 520), (350 + sx * 196, 520), (350 + sx * 190, 440), (350 + sx * 156, 420)]), GREY, line=8)
    s.shape(dense([(190, 330), (510, 326), (516, 580), (186, 584)]), SKY, angle=48, line=10)
    s.shape(dense([(220, 130), (480, 126), (484, 320), (218, 324)]), SKY, angle=64, line=10)
    s.eye(292, 210, 40, (0.1, 0))
    s.eye(410, 208, 40, (0.1, 0))
    s.line(curve([(284, 276), (350, 296), (420, 272)], False), INK, 10)
    s.shape(dense(star(350, 450, 70)), YELLOW, line=8, shade=False)


def column(s):
    s.shape(dense([(210, 640), (490, 636), (500, 692), (200, 692)]), (226, 212, 184), angle=10, line=9)
    s.shape(dense([(240, 200), (300, 130), (340, 190), (400, 110), (458, 180), (466, 640), (234, 640)]), (236, 222, 194), angle=84, line=10, dark=(170, 150, 124))
    for x in (300, 352, 404):
        s.line([(x, 240), (x + 3, 420), (x, 620)], (150, 132, 110), 9, 1, 3)


def arch(s):
    pts = [(110, 690), (110, 330)] + [(350 - 240 * math.cos(a), 330 - 240 * math.sin(a)) for a in np.linspace(0.1, 3.04, 14)] + [(590, 330), (590, 690), (470, 690), (470, 350)] + [(350 + 120 * math.cos(a), 340 - 120 * math.sin(a)) for a in np.linspace(0.1, 3.04, 10)] + [(230, 350), (230, 690)]
    s.shape(dense(pts), (232, 208, 166), angle=52, line=10, dark=(168, 136, 100))
    for y in (440, 550):
        for x0, x1 in ((114, 226), (474, 586)):
            s.line([(x0, y), ((x0 + x1) / 2, y + 4), (x1, y)], INK, 7, 1, 2)
    for a in (0.55, 1.1, 1.57, 2.05, 2.6):
        s.line([(350 - r * math.cos(a), 335 - r * math.sin(a)) for r in (124, 180, 236)], INK, 7, 1, 2)


def pot(s):
    s.shape(curve([(240, 190), (460, 190), (440, 260), (560, 400), (520, 580), (430, 690), (270, 690), (180, 580), (142, 400), (262, 260)]), ORANGE, angle=62, line=11, dark=BROWN)
    s.shape(curve([(150, 380), (350, 420), (552, 380), (556, 450), (350, 494), (146, 450)]), TEAL, angle=16, line=8)
    s.shape(curve([(180, 540), (350, 580), (520, 540), (500, 600), (350, 636), (200, 600)]), YELLOW, angle=16, line=8, shade=False)
    s.shape(curve([(222, 150), (350, 170), (478, 150), (474, 210), (350, 228), (226, 210)]), ORANGE, angle=10, line=9)


def fern(s):
    for a in (-172, -148, -118, -90, -62, -32, -8):
        r = math.radians(a)
        ex, ey = 350 + 300 * math.cos(r), 680 + 430 * math.sin(r) + 60
        mx, my = (350 + ex) / 2, (680 + ey) / 2
        s.shape(curve([(338, 690), (mx - 34, my - 40), (ex, ey), (mx + 34, my)]), GREEN if a % 3 else TEAL, angle=a, line=9, gap=10)


def stall(s):
    for x in (130, 570):
        s.shape(dense([(x - 18, 240), (x + 18, 240), (x + 18, 690), (x - 18, 690)]), BROWN, angle=86, line=8)
    s.shape(dense([(90, 470), (610, 470), (600, 690), (100, 690)]), (214, 160, 92), angle=6, line=10)
    for x, c in ((180, ORANGE), (270, RED), (360, GREEN), (450, ORANGE), (530, YELLOW)):
        s.shape(blob(x, 450, 42), c, line=8, gap=9)
    for i in range(6):
        x0 = 60 + i * 97
        s.shape(curve([(x0 + 40 - i * 2, 100), (x0 + 118 - i * 12, 100), (x0 + 97, 270), (x0 + 48, 316), (x0, 270)], steps=9), RED if i % 2 == 0 else WHITE, angle=80, line=8, shade=i % 2 == 0)


def barrel(s):
    s.shape(curve([(190, 200), (510, 200), (570, 440), (510, 690), (190, 690), (130, 440)]), BROWN, angle=86, line=10)
    for y, k in ((290, 0), (590, 0)):
        s.shape(curve([(150, y), (350, y + 26), (550, y), (556, y + 46), (350, y + 74), (146, y + 46)]), GREY, angle=8, line=8)
    s.shape(blob(350, 200, 164, 44), (206, 150, 96), angle=8, line=9, shade=False)


def crate(s):
    for x, y in ((180, 400), (280, 360), (390, 356), (500, 396), (340, 420), (440, 430), (240, 440)):
        s.shape(blob(x, y, 66), ORANGE, line=9, gap=9)
    for y in (440, 528, 612):
        s.shape(dense([(90, y), (610, y - 4), (606, y + 76), (94, y + 78)]), (214, 160, 92), angle=5, line=9)


def lantern(s):
    s.shape(dense([(150, 60), (192, 60), (200, 692), (146, 692)]), BROWN, angle=86, line=8)
    s.shape(dense([(130, 90), (480, 84), (480, 120), (130, 126)]), BROWN, angle=4, line=8)
    s.line([(440, 122), (442, 190)], INK, 9)
    s.shape(blob(442, 320, 128, 140), RED, angle=70, line=10, dark=ORANGE)
    for y in (260, 320, 380):
        s.line(curve([(324, y), (442, y + 20), (560, y)], False), YELLOW, 15, 1, 3)
    s.shape(dense([(390, 176), (494, 176), (490, 208), (394, 208)]), YELLOW, line=8, shade=False)


def lighthouse(s):
    s.shape(dense([(260, 210), (440, 210), (510, 690), (190, 690)]), WHITE, angle=80, line=10, dark=GREY)
    for k in range(3):
        y0, y1 = 270 + k * 150, 346 + k * 150
        w = lambda y: 90 + (y - 210) * 0.146
        s.shape(dense([(350 - w(y0), y0), (350 + w(y0), y0), (350 + w(y1), y1), (350 - w(y1), y1)]), RED, angle=15, line=8)
    s.shape(dense([(280, 116), (420, 116), (420, 210), (280, 210)]), YELLOW, line=9)
    s.shape(dense([(250, 118), (350, 26), (452, 118)]), RED, line=10)


def signpost(s):
    s.shape(dense([(324, 330), (380, 330), (386, 690), (318, 690)]), BROWN, angle=85, line=9)
    s.shape(dense([(130, 170), (500, 156), (610, 256), (504, 362), (134, 350)]), (214, 160, 92), angle=8, line=11)
    s.shape(dense(star(330, 262, 66)), YELLOW, line=8, shade=False)


def anchor(s):
    s.shape(curve([(110, 440), (170, 420), (210, 560), (350, 620), (490, 560), (530, 420), (590, 440), (560, 610), (350, 696), (140, 610)]), GREY, angle=30, line=10)
    s.shape(dense([(318, 180), (382, 180), (388, 640), (312, 640)]), GREY, angle=85, line=9)
    s.shape(dense([(210, 250), (490, 246), (490, 300), (210, 304)]), BROWN, line=9)
    s.shape(blob(350, 110, 72), GREY, holes=[blob(350, 110, 34)], line=9, shade=False)


def boat(s):
    s.shape(dense([(338, 60), (366, 60), (368, 470), (336, 470)]), BROWN, angle=86, line=8)
    s.shape(dense([(376, 80), (590, 400), (380, 410)]), WHITE, angle=60, line=10, dark=SKY)
    s.shape(dense([(326, 130), (326, 410), (170, 400)]), YELLOW, angle=70, line=9)
    s.shape(curve([(60, 460), (350, 490), (650, 450), (590, 640), (350, 694), (150, 640)]), SKY, angle=12, line=11)


PROPS = {
    "meadow": [lambda s: flower(s, 350, 210, 200, 13, YELLOW, 690, BROWN), lambda s: [flower(s, x, y, r, 6, c, 690) for x, y, r, c in ((180, 330, 110, PINK), (500, 360, 105, ORANGE), (340, 200, 130, PINK))], lambda s: tree(s, 350, 320, GREEN, 250, fruit=((-0.5, -0.5), (0.3, -0.85), (0.55, -0.15), (-0.1, -0.1), (-0.65, 0.05))), lambda s: rock(s, 350, 670, 250, 280)],
    "grove": [lambda s: pine(s, TEAL), lambda s: tree(s, 350, 330, (74, 150, 84), 270), lambda s: [s.shape(curve([(270, 690), (296, 400), (410, 400), (436, 690)]), (246, 232, 206), angle=80, line=10, dark=GREY), s.shape(curve([(70, 420), (140, 200), (350, 100), (560, 200), (632, 420), (350, 456)]), RED, angle=40, line=12)] + [s.shape(blob(x, y, r), WHITE, line=8, shade=False, gap=60) for x, y, r in ((230, 290, 46), (380, 200, 40), (500, 330, 50), (350, 370, 30))], lambda s: [s.shape(curve([(170, 420), (530, 420), (540, 580), (640, 690), (60, 690), (160, 580)]), BROWN, angle=82, line=11), s.shape(blob(350, 410, 186, 66), (224, 176, 116), angle=8, line=10, shade=False), s.line(blob(350, 410, 100, 34), BROWN, 9, 1, closed=True)]],
    "reef": [palm, lambda s: [s.limb(p, PINK, w) for p, w in (([(210, 410), (140, 390), (80, 330)], 56), ([(490, 335), (570, 330), (630, 270)], 56), ([(350, 560), (200, 420), (150, 200)], 74), ([(350, 480), (490, 350), (540, 130)], 74), ([(350, 690), (345, 420), (350, 90)], 92))], lambda s: [s.shape(blob(350, 420, 290, 262), (250, 206, 160), angle=60, line=12, dark=PINK), s.line([(350 + (250 * (1 - i / 200) ** 0.8 + 6) * math.cos(i * 0.09), 420 + (226 * (1 - i / 200) ** 0.8 + 6) * math.sin(i * 0.09)) for i in range(200)], PINK, 22, 2, 5)], lambda s: [s.shape(dense([(90, 690), (90, 380), (150, 380), (150, 420), (210, 420), (210, 380), (270, 380), (270, 240), (320, 240), (320, 280), (380, 280), (380, 240), (430, 240), (430, 380), (490, 380), (490, 420), (550, 420), (550, 380), (610, 380), (610, 690)]), (244, 200, 120), angle=56, line=11, dark=(200, 140, 74)), s.shape(curve([(300, 690), (300, 580), (350, 530), (400, 580), (400, 690)]), BROWN, line=9), s.line([(350, 270), (352, 90)], INK, 11), s.shape(dense([(356, 90), (480, 130), (358, 176)]), RED, line=9)]],
    "volcano": [volcano, lava_rock, fire_flower, bare_tree],
    "crystal": [lambda s: [crystal(s, 190, 380, 66, SKY, -0.4), crystal(s, 520, 330, 70, (120, 200, 226), 0.35), crystal(s, 350, 60, 96, SKY)], lambda s: [crystal(s, 520, 420, 64, PURPLE, 0.4), crystal(s, 200, 330, 72, (176, 132, 206), -0.3), crystal(s, 360, 150, 84, PURPLE, 0.1)], lambda s: pine(s, (70, 150, 150), True), lambda s: [rock(s, 350, 670, 260, 290, (150, 158, 186)), s.shape(curve([(120, 500), (180, 420), (320, 370), (480, 400), (580, 520), (480, 500), (400, 560), (300, 500), (210, 560)]), WHITE, line=10, gap=50, dark=SKY)]],
    "circuit": [lamp, gear_wheel, windmill, robot],
    "ruins": [column, arch, pot, fern],
    "market": [stall, barrel, crate, lantern],
    "lighthouse": [lighthouse, signpost, anchor, boat],
}


def prop(biome, i):
    s = Sheet(700, 720, seed=100 + 10 * list(PROPS).index(biome) + i)
    PROPS[biome][i - 1](s)
    return fit(trim(s.image()), 280)


# ---- scene layers ----

def sky():
    s = Sheet(1440, 720, seed=51, opaque=True)
    page = [(-30, -30), (1470, -30), (1470, 750), (-30, 750)]
    s.scribble(page, (150, 206, 240), 148, 17, 20, strength=0.8)
    s.scribble(page, (112, 184, 232), 140, 30, 17, strength=0.7)
    s.scribble(page, (120, 190, 235), 25, 90, 12, strength=0.45)
    sun = (1130, 300)
    for i in range(14):
        a = 2 * math.pi * i / 14
        r0, r1 = 118, random.uniform(160, 205)
        s.line([(sun[0] + r * math.cos(a), sun[1] + r * math.sin(a)) for r in (r0, (r0 + r1) / 2, r1)], (246, 180, 40), 14, 2, 3)
    s.shape(blob(*sun, 92), YELLOW, angle=40, line=9, dark=ORANGE, gap=9)
    return s.image().convert("RGB").resize((1080, 540), Image.Resampling.LANCZOS)


def cloud(i):
    s = Sheet(900, 560, seed=60 + i)
    # Union of circles, walked from left to right along its top edge
    n = 4 + i % 2
    puffs = [(170 + 560 * k / (n - 1), 380 - 150 * math.sin(math.pi * k / (n - 1)) + random.uniform(-25, 25), random.uniform(105, 150)) for k in range(n)]
    top = []
    for x in range(40, 861, 6):
        ys = [cy - math.sqrt(r * r - (x - cx) ** 2) for cx, cy, r in puffs if abs(x - cx) < r]
        if ys:
            top.append((x, min(ys)))
    base = [(top[-1][0] - 20, 440), (640, 470), (450, 455), (260, 472), (top[0][0] + 20, 440)]
    s.shape([*top, *curve(base, False)], (214, 230, 244), angle=24, line=9, dark=(140, 170, 204), gap=30)
    return fit(trim(s.image()), 260)


def far():
    s = Sheet(1800, 330, seed=71)
    for x, w, h, c in ((260, 230, 96, (150, 200, 170)), (880, 300, 130, (172, 160, 212)), (1010, 180, 84, (150, 200, 170)), (1500, 260, 112, (150, 196, 196))):
        s.shape(curve([(x - w, 215), (x - w * 0.5, 215 - h * 0.7), (x, 215 - h), (x + w * 0.45, 215 - h * 0.75), (x + w, 215)]), c, angle=50, line=5)
    s.shape(dense([(-20, 200), (1820, 200), (1820, 350), (-20, 350)]), (112, 190, 206), angle=3, line=5, shade=False)
    for _ in range(26):
        x, y = random.uniform(20, 1780), random.uniform(225, 315)
        s.line(curve([(x - 26, y), (x - 9, y - 8), (x + 9, y), (x + 26, y - 8)], False), (52, 140, 170), 6, 1, 1)
    im = s.image()
    return im.crop((0, im.getbbox()[1], 1800, 330)).resize((1440, round((330 - im.getbbox()[1]) * 0.8)), Image.Resampling.LANCZOS)


def mid():
    s = Sheet(1800, 480, seed=31)
    x = 20
    for tx, k in ((250, 1.0), (1130, 1.15), (1640, 0.9)):  # palms behind the hedge
        s.shape(curve([(tx - 12, 380), (tx + 20, 380), (tx + 42 * k, 150), (tx + 22 * k, 145)]), BROWN, angle=80, line=6, gap=8)
        for a in (-170, -140, -100, -55, -20, 15, 165):
            r = math.radians(a)
            cx, cy = tx + 32 * k, 140
            ex, ey = cx + 125 * k * math.cos(r), cy + 90 * k * math.sin(r) + 30
            s.shape(curve([(cx, cy), ((cx + ex) / 2, (cy + ey) / 2 - 34), (ex, ey), ((cx + ex) / 2, (cy + ey) / 2 - 4)]), TEAL, angle=a, line=5, gap=9)
    for row, (base, tone) in enumerate((((60, 120), (86, 164, 104)), ((44, 84), GREEN))):
        x = -40
        while x < 1840:
            r = random.uniform(*base)
            y = 330 + row * (92 - r * 0.75 + random.uniform(-9, 9))
            s.shape(blob(x, y, r * 1.1, r, wob=0.07), random.choice((tone, darker(tone, 0.88), TEAL)), angle=random.randint(30, 120), line=6, gap=10)
            x += r * 1.35
    im = s.image()
    im = im.crop((0, im.getbbox()[1], 1800, im.getbbox()[3]))
    return im.resize((1440, round(im.height * 0.8)), Image.Resampling.LANCZOS)


def ground(colours, ticks):
    s = Sheet(760, 760, seed=41, opaque=True)
    page = [(-30, -30), (790, -30), (790, 790), (-30, 790)]
    for c, angle, gap, width, strength in zip(colours, (62, 100, 28), (12, 17, 60), (18, 14, 9), (1, 0.8, 0.5)):
        s.scribble(page, c, angle, gap, width, strength=strength)
    for _ in range(80):
        x, y = random.uniform(20, 740), random.uniform(20, 740)
        s.line([(x, y), (x + random.uniform(-8, 8), y - random.uniform(6, 30))], ticks, 7, 1, 1)
    return mirror_y(s.image().convert("RGB").resize((384, 384), Image.Resampling.LANCZOS))


def path():
    """Boardwalk tile: the cut runs through the middle of a board, where the strokes lie flat, so it repeats"""
    s = Sheet(900, 900, seed=81)
    left, right = 16, 884
    tones = ((244, 206, 140), (236, 190, 118), (246, 212, 152), (232, 184, 112))
    for i in range(-1, 5):
        y = 112 + i * 225
        s.shape(dense([(left, y), (right, y), (right, y + 225), (left, y + 225)]), tones[i % 4], angle=2, line=0, gap=12, dark=(204, 146, 84))
        for _ in range(3):
            gx, gy = random.uniform(80, 560), y + random.uniform(45, 180)
            s.line(curve([(gx, gy), (gx + 90, gy - 9), (gx + 190, gy + 7), (gx + 260, gy)], False), (176, 122, 72), 7, 1, 2)
        for x in (56, 844):
            s.shape(blob(x, y + 112, 9), INK, line=0, shade=False, gap=5)
    for i in range(4):
        s.line(dense([(left, 112 + i * 225), (right, 112 + i * 225)])[:63], (96, 68, 52), 13, 2, 3)
    for x in (left, right):
        s.line([(x, y) for y in range(-20, 921, 20)], INK, 13, 1, 0)
    return s.image().resize((512, 512), Image.Resampling.LANCZOS)


def gate(colour):
    s = Sheet(960, 800, seed=91)
    outer = curve([(30, 60), (60, 26), (480, 20), (900, 28), (932, 62), (936, 400), (930, 744), (898, 776), (480, 782), (58, 774), (26, 740), (22, 400)], steps=20)
    inner = curve([(92, 112), (118, 92), (480, 86), (846, 92), (868, 116), (872, 400), (866, 688), (842, 710), (480, 716), (116, 708), (94, 686), (88, 400)], steps=20)
    s.shape(outer, colour, angle=58, line=10, gap=10)
    win, x0, y0, w, h = s._window(inner, 2)
    m = (np.asarray(s._area(x0, y0, w, h, inner), np.float32) / 255)[..., None]
    s.rgb[win] = s.rgb[win] * (1 - m) + np.array(PAPER) * m
    s.line(inner, width=8, closed=True)
    return fit(s.image(), 460)


JOBS = {
    "monster-snail": monster_snail,
    **{f"gear/{f.__name__}": f for f in (hat_wizard, glasses_heart, makeup_butterfly, makeup_rainbow, cape_hero, cape_fairy, cape_leaf_cloak, hair_pigtails, wand_flower, shoes_rainboots)},
    **{f"scene/prop-{b}-{i}": partial(prop, b, i) for b in PROPS for i in (1, 2, 3, 4)},
    "scene/sky": sky, "scene/far": far, "scene/mid": mid, "scene/path": path,
    **{f"scene/cloud-{i}": partial(cloud, i) for i in (1, 2, 3, 4)},
    "scene/grass": partial(ground, ((172, 218, 112), (136, 200, 100), (104, 178, 88)), (70, 146, 74)),
    "scene/sand": partial(ground, ((252, 226, 162), (244, 206, 130), (222, 176, 104)), (196, 148, 88)),
    "scene/lilac": partial(ground, ((214, 206, 244), (184, 176, 228), (150, 146, 210)), (120, 116, 186)),
    "scene/ember": partial(ground, ((250, 196, 130), (238, 160, 96), (206, 116, 76)), (150, 80, 60)),
    **{f"scene/gate-{n}": partial(gate, c) for n, c in {"blue": SKY, "orange": ORANGE, "green": GREEN, "amber": (232, 164, 36), "purple": PURPLE, "red": RED}.items()},
}


def run(name):
    save(JOBS[name](), name, 80 if name.startswith("scene/") else 88)


if __name__ == "__main__":
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(run, sys.argv[1:] or list(JOBS)))

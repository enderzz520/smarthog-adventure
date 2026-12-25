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
    rose, deep = (230, 66, 130), (140, 16, 78)
    s.paint(curve([(520, 262), (560, 226), (600, 214), (640, 226), (680, 262), (672, 300), (636, 268), (600, 258), (564, 268), (528, 300)]), rose, 8, dark=deep, bulge=22, stroke=(26, 4))
    for sx in (-1, 1):
        s.paint(curve([(600 + sx * 520, 200), (600 + sx * 566, 196), (600 + sx * 574, 238), (600 + sx * 520, 262)]), rose, 80, dark=deep, bulge=18, stroke=(24, 4))
        cx = 600 + sx * 292
        s.paint(heart(cx, 300, 214), (255, 120, 176), 60, line=0, solid=0.36, relief=0.3)
        s.paint(heart(cx, 300, 276), rose, away_from(cx, 290, 78), holes=[heart(cx, 298, 186)], dark=deep, bulge=34, stroke=(34, 4), relief=1.3, line=10)
        # Light catching the rim
        s.line(curve([(cx - 212, 210), (cx - 176, 140), (cx - 112, 112)], False), (255, 246, 248), 13, 1, 1, press=205)
        s.line(curve([(cx + 62, 126), (cx + 108, 112)], False), (255, 246, 248), 11, 1, 1, press=190)
    return fit(trim(s.cut_out(20)), 360)


def specs(seed, rim, hole, frame, deep, glass, see=0.42, bridge=(250, 40), arm=230, line=11):
    """A pair of glasses. rim and hole: outlines of one lens round (0, 0), x pointing outwards. Lens centres land on the pupils."""
    s = Fine(1300, 760, seed=seed)
    y, thick = bridge
    s.paint(curve([(500, y + 24), (570, y - thick * 0.5), (650, y - thick * 0.75), (730, y - thick * 0.5), (800, y + 24), (790, y + 24 + thick), (720, y + thick * 0.5), (650, y + thick * 0.3), (580, y + thick * 0.5), (510, y + 24 + thick)]), frame, 8, dark=deep, bulge=20, stroke=(26, 4))
    for sx in (-1, 1):
        cx = 650 + sx * 292
        at = lambda pts: [(cx + sx * x, 340 + v) for x, v in pts]
        s.paint(curve(at([(180, arm - 340), (282, arm - 346), (296, arm - 300), (180, arm - 282)])), frame, 80, dark=deep, bulge=18, stroke=(24, 4))
        win, wx, wy, w, h = s._window(at(rim), 0)
        s.alpha[win] *= 1 - np.asarray(s._area(wx, wy, w, h, at(rim)), np.float32) / 255  # nothing shows through the glass but the hero
        s.paint(at(hole), glass, 60, line=0, solid=see, relief=0.4)
        s.paint(at(rim), frame, away_from(cx, 340, 78), holes=[at(hole)], dark=deep, bulge=30, stroke=(32, 4), relief=1.3, line=line)
        x0, y0 = min(p[0] for p in at(hole)), min(p[1] for p in at(hole))
        s.line([(x0 + 46, y0 + 128), (x0 + 112, y0 + 56)], (255, 255, 255), 12, 1, 1, press=150)
        s.line([(x0 + 84, y0 + 138), (x0 + 128, y0 + 90)], (255, 255, 255), 8, 1, 1, press=130)
    return s


def finish(s, size=360, border=20):
    return fit(trim(s.cut_out(border)), size)


def ring(r, n=60, sy=1.0):
    return [(r * math.cos(2 * math.pi * i / n), r * sy * math.sin(2 * math.pi * i / n)) for i in range(n)]


def glasses_round():
    return finish(specs(61, ring(236), ring(160), (142, 76, 42), (72, 34, 26), (150, 206, 238)))


def glasses_star():
    big = curve([(x * 1.02, y + 22) for x, y in star(0, 0, 312, inner=0.62)], steps=5)
    small = curve([(x, y + 22) for x, y in star(0, 0, 206, inner=0.66)], steps=5)
    return finish(specs(62, big, small, (255, 204, 16), (128, 50, 6), (255, 250, 150), see=0.5, bridge=(290, 40), arm=296, line=17))


def glasses_cat():
    lens = [(-206, -70), (-90, -118), (60, -128), (180, -176), (262, -212), (250, -90), (206, 60), (110, 146), (-30, 162), (-150, 112), (-206, 20)]
    hole = [(-152, -44), (-70, -78), (60, -84), (150, -112), (186, -118), (184, -50), (152, 40), (76, 98), (-28, 110), (-116, 74), (-154, 16)]
    s = specs(63, curve(lens), curve(hole), (132, 86, 210), (66, 34, 132), (194, 166, 246), bridge=(290, 40), arm=250)
    for sx in (-1, 1):
        for x, y, r in ((214, -164, 17), (176, -138, 11)):
            s.paint(blob(650 + sx * (292 + x), 340 + y, r, n=16, wob=0), (255, 240, 200), 40, bulge=10, stroke=(12, 3), line=3)
    return finish(s)


def glasses_aviator():
    drop = lambda k: curve([(x * k, y * k + 6) for x, y in ((-206, -120), (-60, -146), (110, -146), (232, -118), (246, -10), (196, 120), (84, 184), (-50, 168), (-160, 78), (-214, -30))])
    s = specs(64, drop(1.04), drop(0.78), (168, 92, 18), (78, 38, 10), (72, 156, 220), see=0.5, bridge=(290, 26), arm=240)
    s.paint(curve([(500, 214), (650, 196), (800, 214), (800, 240), (650, 222), (500, 240)]), (168, 92, 18), 4, dark=(78, 38, 10), bulge=14, stroke=(26, 4), line=9)
    return finish(s)


def glasses_pixel():
    def block(w, h, c):  # a rectangle with stairs for corners
        q = [(w, h - 2 * c), (w - c, h - 2 * c), (w - c, h - c), (w - 2 * c, h - c), (w - 2 * c, h)]
        return dense([*q, *[(-x, y) for x, y in q[::-1]], *[(-x, -y) for x, y in q], *[(x, -y) for x, y in q[::-1]]], 10)

    s = specs(65, block(240, 188, 36), block(164, 112, 30), (48, 152, 66), (14, 78, 48), (140, 226, 140), bridge=(330, 44), arm=290)
    for sx in (-1, 1):
        for i, (x, y) in enumerate(((-150, -152), (-60, -152), (30, -152), (120, -152), (-105, 152), (-15, 152), (75, 152))):
            c = ((158, 222, 130), (72, 156, 92))[i % 2]
            s.paint(dense([(650 + sx * 292 + x - 20, 340 + y - 17), (650 + sx * 292 + x + 20, 340 + y - 17), (650 + sx * 292 + x + 20, 340 + y + 17), (650 + sx * 292 + x - 20, 340 + y + 17)], 8), c, 50, bulge=8, stroke=(14, 3), line=2)
    return finish(s)


def glasses_sun_shades():
    box = lambda w, h: [(w * math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)), h * math.copysign(abs(math.sin(a)) ** 0.55, math.sin(a))) for a in np.linspace(0, 2 * math.pi, 80, endpoint=False)]
    s = specs(66, box(240, 182), box(172, 114), (28, 108, 184), (10, 44, 104), (26, 84, 146), see=0.36, bridge=(300, 44), arm=270)
    return finish(s)


def glasses_crystal_visor():
    s = Fine(1300, 760, seed=67)
    half = [(0, 176), (250, 160), (470, 176), (590, 236), (566, 420), (470, 520), (250, 538), (110, 480), (0, 420)]
    inner = [(0, 246), (250, 232), (430, 242), (510, 282), (492, 392), (428, 450), (268, 464), (150, 414), (0, 344)]
    both = lambda pts: dense([(650 + x, y) for x, y in pts] + [(650 - x, y) for x, y in pts[-2:0:-1]], 12)
    ice, deep = (48, 158, 212), (20, 74, 142)
    s.paint(both(inner), (120, 210, 240), 60, line=0, solid=0.42, relief=0.4)
    # Facets of the crystal, faint so the eyes show through
    for sx in (-1, 1):
        for a, b in (((250, 212), (190, 330)), ((190, 330), (136, 432)), ((190, 330), (0, 300)), ((440, 224), (470, 340)), ((470, 340), (440, 470)), ((470, 340), (534, 268))):
            s.trace([(650 + sx * a[0], a[1]), (650 + sx * b[0], b[1])], 4, (96, 164, 202), press=120)
        s.line([(650 + sx * 330 - 70, 300), (650 + sx * 330 - 10, 244)], (255, 255, 255), 13, 1, 1, press=150)
    s.paint(both(half), ice, away_from(650, 340, 78), holes=[both(inner)], light=(190, 238, 252), dark=deep, bulge=30, stroke=(32, 4), relief=1.3, line=11)
    for sx in (-1, 1):
        for x, y, r in ((555, 250, 34), (250, 188, 20)):
            s.paint([(650 + sx * x, y - r * 1.2), (650 + sx * x + r, y), (650 + sx * x, y + r * 1.2), (650 + sx * x - r, y)], (188, 166, 238), 60, bulge=12, stroke=(16, 3), line=4)
    return finish(s)


# Face paint: one cheek each, mirrored onto the other cheek


def makeup_rainbow():
    s = Fine(1000, 700, seed=8)
    for r, c in zip((440, 354, 268, 182), ((232, 70, 84), (252, 196, 52), (92, 184, 96), (66, 146, 220))):
        arc = lambda q: [(500 + q * math.cos(a), 540 - q * math.sin(a)) for a in np.linspace(0.02, math.pi - 0.02, 60)]
        s.paint(arc(r) + arc(r - 88)[::-1], c, away_from(500, 540, 90), bulge=24, line=0 if r < 440 else 7, stroke=(40, 5), relief=0.7)
    s.trace([(500 + 94 * math.cos(a), 540 - 94 * math.sin(a)) for a in np.linspace(0, math.pi, 30)], 7)
    for sx in (-1, 1):
        s.paint(curve([(500 + sx * x, y) for x, y in ((96, 590), (110, 520), (180, 500), (236, 440), (330, 450), (366, 500), (440, 510), (470, 570), (420, 620), (280, 630), (150, 628))]), (226, 236, 248), 30, light=(255, 255, 253), dark=(158, 180, 214), bulge=40, stroke=(34, 5), lit=0.18)
    return finish(s, 256, 26)


def makeup_blush():
    s = Fine(1000, 720, seed=71)
    s.paint(blob(500, 360, 420, 268, n=24, wob=0), (250, 152, 170), 58, light=(255, 214, 218), dark=(232, 92, 128), bulge=110, stroke=(60, 6), line=0, lit=0.08)
    s.trace(blob(500, 360, 420, 268, n=24, wob=0), 6, (190, 84, 112), closed=True)
    for x in (330, 470, 610):  # blush strokes, as children draw them
        s.trace([(x + 40, 270), (x - 10, 440)], 15, (222, 82, 118), press=170)
    return finish(s, 220, 26)


def makeup_stars():
    s = Fine(1000, 860, seed=72)
    for x, y, r, rot, c, d in ((430, 440, 330, -98, (252, 206, 62), (206, 130, 30)), (820, 250, 150, -78, (246, 146, 176), (186, 74, 122)), (800, 650, 120, -96, (126, 196, 232), (58, 118, 180))):
        s.paint(dense(star(x, y, r, rot, 0.5), 10), c, 56, dark=d, bulge=int(r * 0.24), stroke=(34, 5), relief=1.2, line=7)
    return finish(s, 220, 26)


def makeup_butterfly():
    s = Fine(1000, 900, seed=8)
    orange, teal = (246, 152, 66), (72, 176, 168)
    for sx in (-1, 1):
        side = lambda pts: [(500 + sx * x, y) for x, y in pts]
        s.paint(curve(side([(20, 520), (120, 520), (290, 590), (290, 740), (170, 800), (60, 690)])), teal, away_from(500, 520), dark=(26, 98, 118), bulge=60, stroke=(40, 5), line=7)
        s.paint(curve(side([(20, 490), (100, 270), (280, 120), (430, 170), (420, 390), (240, 540)])), orange, away_from(500, 510), dark=(206, 72, 60), bulge=80, stroke=(44, 5), line=7, wash=[(side([(300, 60), (500, 60), (500, 420), (380, 330)]), (236, 92, 120), 40, 0.8)])
        for x, y, r in ((290, 290, 56), (180, 670, 40)):
            s.paint(blob(500 + sx * x, y, r, n=18, wob=0), (255, 226, 130), 40, bulge=16, stroke=(18, 4), line=4)
        for end in ((210, 170), (400, 420)):
            s.trace(curve(side([(40, 480), (end[0] * 0.6, 480 + (end[1] - 480) * 0.5), end]), False, 14), 4, (168, 84, 48), press=170)
        s.trace(curve(side([(6, 330), (36, 220), (100, 150)]), False), 9)
    s.paint(blob(500, 520, 34, 200, n=20, wob=0), (118, 84, 74), 86, bulge=20, stroke=(24, 4), line=6)
    return finish(s, 220, 26)


def makeup_whiskers():
    s = Fine(1000, 700, seed=73)
    for y0, bend, end in ((250, -60, 130), (350, -20, 350), (450, 30, 580)):
        c = curve([(720, y0), (400, (y0 + end) / 2 + bend), (60, end)], False, 24)
        n = len(c) - 1
        up = [(x, y - 18 * (1 - i / n) - 12) for i, (x, y) in enumerate(c)]
        low = [(x, y + 18 * (1 - i / n) + 12) for i, (x, y) in enumerate(c)]
        s.paint(up + low[::-1], (112, 96, 104), 6, dark=(60, 48, 62), bulge=16, stroke=(36, 4), line=5)
    s.paint(blob(840, 350, 104, 96, n=20, wob=0), (248, 150, 172), 50, dark=(196, 82, 124), bulge=34, stroke=(34, 5), line=7, relief=1.2)
    return finish(s, 240, 26)


def makeup_glitter():
    s = Fine(1080, 940, seed=74)
    for x, y, r, c, d in ((360, 350, 290, (246, 156, 204), (184, 82, 150)), (760, 250, 190, (250, 210, 84), (204, 136, 36)), (700, 640, 220, (126, 194, 236), (58, 116, 184))):
        s.paint(curve([(x + (r if i % 2 == 0 else r * 0.34) * math.cos(math.radians(45 * i - 90)), y + (r if i % 2 == 0 else r * 0.34) * math.sin(math.radians(45 * i - 90))) for i in range(8)], steps=6), c, 56, dark=d, bulge=36, stroke=(30, 5), line=7, relief=1.2)
    for x, y, r, c in ((330, 710, 62, (182, 150, 232)), (520, 90, 44, (142, 212, 170)), (920, 440, 44, (246, 156, 204))):
        s.paint(blob(x, y, r, n=18, wob=0), c, 40, bulge=22, stroke=(18, 4), line=6, relief=1.3)
    return finish(s, 220, 26)


def makeup_cloud_stamps():
    s = Fine(1000, 700, seed=75)
    s.paint(curve([(90, 500), (110, 370), (230, 320), (300, 170), (470, 100), (620, 170), (680, 270), (820, 260), (910, 370), (900, 520), (780, 590), (500, 600), (210, 595)]), (176, 214, 244), 30, light=(252, 254, 255), dark=(108, 146, 208), bulge=100, stroke=(48, 6), line=8, lit=0.05)
    for pts in ([(300, 330), (370, 280), (450, 300)], [(560, 370), (640, 320), (730, 350)]):
        s.trace(curve(pts, False), 7, (104, 140, 196), press=190)
    return finish(s, 220, 26)


def makeup_pearl_freckles():
    s = Fine(1000, 800, seed=76)
    for x, y, r, c, d in ((290, 330, 210, (246, 232, 214), (176, 150, 160)), (680, 230, 150, (178, 212, 240), (100, 134, 190)), (620, 590, 175, (246, 178, 204), (184, 104, 150))):
        s.paint(blob(x, y, r, n=28, wob=0), c, away_from(x, y, 90), light=(255, 254, 250), dark=d, bulge=int(r * 0.5), stroke=(34, 5), line=7, relief=1.3)
        s.paint(blob(x - r * 0.36, y - r * 0.4, r * 0.2, r * 0.15, rot=-0.7, wob=0), (255, 255, 255), 40, bulge=6, stroke=(12, 3), line=0, lit=0.4)
    return finish(s, 220, 26)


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
    save(leaf_collar(), "gear/cape_leaf_cloak_front")
    return fit(trim(s.cut_out(26)), 480)


# Hair is drawn round an empty face: 700 px is one head width and (750, 400) the middle of the hairline, see `hair` in src/heroRig.ts


def P(x, y):
    return 750 + 700 * x, 400 + 700 * y


def both_sides(half):
    """Outline from the middle of the forehead down one side, and back down the other"""
    return [P(-x, y) for x, y in half[:0:-1]] + [P(x, y) for x, y in half]


def head_of_hair(s, colour, deep, strand, face, crown, part=(0.0, -0.41), strands=((0.03, 0.11, 0.035), (0.07, 0.21, 0.075), (0.12, 0.32, 0.09), (0.17, 0.43, 0.10), (0.22, 0.51, 0.24), (0.27, 0.56, 0.30)), wash=()):
    """The part that hugs the head. face and crown: right half of the inner and outer edge, from the middle outwards."""
    edge = curve([P(x, y) for x, y in [*[(-x, y) for x, y in face[:0:-1]], *face, *crown[::-1], *[(-x, y) for x, y in crown[1:]]]])
    shine = curve([P(x, y) for x, y in ((-0.5, -0.06), (-0.36, -0.2), (-0.18, -0.27), (0.02, -0.285), (0.2, -0.27), (0.38, -0.19), (0.5, -0.06))], False)
    s.paint(edge, colour, away_from(*P(0, -0.5)), dark=deep, bulge=70, stroke=(64, 5), wash=wash, folds=[(shine, 46, 0.34), ([P(0, -0.4), P(0, -0.05)], 20, -0.3)])
    for x0, x1, y1 in strands:
        for sx in (-1, 1):
            s.trace(curve([P(sx * x0, part[1] + 0.005 + x0 * 0.12), P(sx * (x0 * 0.35 + x1 * 0.72), -0.16), P(sx * x1, y1)], False, 20)[3:], 4, strand, press=165)
    s.trace([P(0.004 * math.sin(i), part[1] + 0.37 * i / 12) for i in range(13)], 4, strand)


FRINGE = [(0.0, -0.035), (0.05, -0.01), (0.15, 0.065), (0.27, 0.10), (0.38, 0.105), (0.43, 0.14), (0.47, 0.27), (0.565, 0.40)]
CROWN = [(0, -0.425), (0.2, -0.405), (0.39, -0.33), (0.53, -0.18), (0.59, 0.02), (0.60, 0.22)]


def bow(s, x, y, size, colour, deep, lean=0.0):
    for turn in (-1, 1):
        at = lambda u, v: P(x + size * (turn * u * math.cos(lean) - v * math.sin(lean)), y + size * (turn * u * math.sin(lean) + v * math.cos(lean)))
        s.paint(curve([at(0, 0), at(0.4, -0.6), at(0.96, -0.48), at(1.0, 0.4), at(0.4, 0.48)]), colour, away_from(*P(x, y)), dark=deep, bulge=26, stroke=(24, 4), relief=1.2)
    s.paint(blob(*P(x, y), size * 200, wob=0.01), colour, 40, dark=deep, bulge=14, stroke=(16, 4))


def done(s):
    return fit(s.cut_out(24), 512)


def hair_pigtails():
    s = Fine(1500, 1080, seed=51)
    pink, deep, strand = (244, 150, 188), (176, 74, 128), (178, 82, 132)
    for sx in (-1, 1):
        tail = curve([P(sx * x, y) for x, y in ((0.58, 0.06), (0.70, -0.07), (0.86, -0.03), (0.965, 0.14), (0.985, 0.36), (0.93, 0.58), (0.83, 0.76), (0.80, 0.62), (0.70, 0.66), (0.71, 0.46), (0.64, 0.26))])
        locks = [curve([P(sx * x, y) for x, y in pts], False, 16) for pts in (((0.62, 0.07), (0.78, 0.10), (0.89, 0.32), (0.84, 0.70)), ((0.62, 0.09), (0.73, 0.18), (0.80, 0.38), (0.78, 0.58)), ((0.63, 0.05), (0.80, 0.02), (0.94, 0.24), (0.91, 0.54)))]
        s.paint(tail, pink, lambda x, y, sx=sx: 90 - sx * (52 - 0.17 * (y - 380)), dark=deep, bulge=60, stroke=(62, 5), relief=1.2, folds=[(locks[0], 24, -0.24), (locks[1], 20, -0.2), (curve([P(sx * 0.74, 0.02), P(sx * 0.88, 0.12), P(sx * 0.93, 0.32)], False), 34, 0.28)])
        for lock in locks:
            s.trace(lock[4:], 4, strand, press=180)
    head_of_hair(s, pink, deep, strand, FRINGE, CROWN)
    for sx in (-1, 1):
        bow(s, sx * 0.615, 0.075, 0.125, (250, 206, 78), (196, 126, 36))
    return done(s)


def hair_braids():
    s = Fine(1500, 1240, seed=52)
    nut, deep, strand = (196, 124, 70), (104, 54, 38), (112, 62, 42)
    for sx in (-1, 1):
        mid = lambda k: P(sx * (0.60 + 0.10 * math.sin(k * 2.2)), 0.14 + 0.74 * k)
        x, y = mid(1.0)
        s.paint(curve([(x - 40, y - 10), (x + 40, y - 10), (x + 58, y + 70), (x + 22, y + 128), (x, y + 96), (x - 26, y + 130), (x - 56, y + 66)]), nut, 88, dark=deep, bulge=30, stroke=(40, 5))
        # Plaited strands: each one crosses over the middle and tucks under the next
        for i in range(9, -1, -1):
            k, side = i / 9 * 0.93, 1 if i % 2 else -1
            x, y = mid(k)
            w = 76 - 22 * k
            lock = curve([(x - side * w * 0.55, y + 74), (x - side * w * 0.62, y + 26), (x, y - 26), (x + side * w * 0.8, y - 62), (x + side * w * 1.06, y - 18), (x + side * w * 0.78, y + 34), (x + side * w * 0.1, y + 74)])
            s.paint(lock, nut, 90 + side * 52, dark=deep, bulge=36, stroke=(40, 5), relief=1.35)
            for d in (-16, 12):
                s.trace(curve([(x - side * w * 0.42, y + 48 + d * 0.6), (x + side * w * 0.1, y + 4 + d), (x + side * w * 0.72, y - 26 + d)], False), 3, strand, press=170)
        x, y = mid(1.0)
        s.paint(curve([(x - 46, y - 24), (x, y - 14), (x + 46, y - 24), (x + 46, y + 14), (x, y + 24), (x - 46, y + 14)]), (240, 116, 164), 4, dark=(172, 50, 110), bulge=16, stroke=(20, 4))
    head_of_hair(s, nut, deep, strand, FRINGE, CROWN)
    return done(s)


def hair_spacebuns():
    s = Fine(1500, 1080, seed=53)
    lilac, deep, strand = (186, 154, 236), (98, 70, 170), (106, 78, 176)
    for sx in (-1, 1):
        x, y = P(sx * 0.48, -0.28)
        s.paint(blob(x, y, 156, 148, n=20, wob=0.012), lilac, away_from(x, y, 90), dark=deep, bulge=86, stroke=(46, 5), relief=1.3)
        spiral = lambda a0, r0, turns: [(x + (r0 * (1 - q)) * math.cos(a0 + sx * q * turns * 6.283), y + (r0 * (1 - q)) * 0.95 * math.sin(a0 + sx * q * turns * 6.283)) for q in np.linspace(0.02, 0.94, 60)]
        for a0 in (0.4, 2.5, 4.6):
            s.trace(spiral(a0, 146, 0.9), 4, strand, press=180)
    head_of_hair(s, lilac, deep, strand, FRINGE, CROWN)
    for sx in (-1, 1):
        s.paint(dense(star(*P(sx * 0.36, -0.215), 62, -90 + sx * 14, 0.5), 8), (250, 210, 84), 50, dark=(200, 130, 36), bulge=16, stroke=(20, 4), relief=1.2)
    return done(s)


def hair_rainbow_bob():
    """Six bands that follow the hair from one tip over the head to the other"""
    s = Fine(1500, 1080, seed=54)
    n = 90
    even = lambda pts: [tuple(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(pts)), [q[i] for q in pts])) for i in (0, 1)]
    inner = curve(both_sides([(0.0, 0.02), (0.13, 0.055), (0.27, 0.08), (0.38, 0.09), (0.43, 0.15), (0.455, 0.29), (0.44, 0.42), (0.40, 0.53)]), False, 14)
    outer = curve(both_sides([(0.0, -0.43), (0.21, -0.405), (0.41, -0.32), (0.55, -0.16), (0.625, 0.04), (0.66, 0.26), (0.65, 0.44), (0.56, 0.56)]), False, 14)
    (ix, iy), (ox, oy) = even(inner), even(outer)
    ring_at = lambda k: [(a + (b - a) * k, c + (d - c) * k) for a, b, c, d in zip(ix, ox, iy, oy)]
    colours = ((238, 96, 112), (248, 160, 76), (250, 212, 88), (124, 196, 116), (96, 170, 226), (168, 134, 222))
    s.paint(ring_at(1) + ring_at(0)[::-1], (240, 200, 210), 90, line=0)
    for i, c in enumerate(colours):
        a, b = ring_at(1 - i / 6), ring_at(1 - (i + 1) / 6)
        # Hatching runs along the hair
        s.paint(a + b[::-1], c, away_from(*P(0, 0.1), 90), bulge=30, line=0, stroke=(56, 5), relief=0.9, folds=[(curve([P(-0.36, -0.3 + i * 0.07), P(0.0, -0.4 + i * 0.075), P(0.36, -0.3 + i * 0.07)], False), 30, 0.22)])
        if i:
            s.trace(a, 3, darker(c, 0.62), press=170)
        for q in (0.35, 0.7):
            s.trace([(u[0] + (v[0] - u[0]) * q, u[1] + (v[1] - u[1]) * q) for u, v in zip(a, b)][4 + 7 * i:-4 - 5 * i], 2, darker(c, 0.7), press=110)
    s.trace(ring_at(1) + ring_at(0)[::-1], 6, closed=True)
    return done(s)


def hair_curly_puff():
    s = Fine(1500, 1080, seed=55)
    ginger, deep, strand = (236, 132, 62), (136, 56, 32), (128, 54, 32)
    s.paint(curve(both_sides([(0.0, -0.45), (0.24, -0.42), (0.44, -0.30), (0.56, -0.10), (0.58, 0.12), (0.54, 0.28), (0.47, 0.22), (0.40, 0.03), (0.2, 0.0), (0.02, -0.02)])[::-1], False), deep, 60, line=0)
    spots = [(q * math.sin(a), 0.06 - q * 1.0 * math.cos(a), r) for q, count, r, reach in ((0.51, 15, 0.108, 2.05), (0.40, 12, 0.105, 1.8), (0.28, 9, 0.10, 1.5), (0.15, 5, 0.10, 1.0)) for a in np.linspace(-reach, reach, count)]
    spots = [q for q in spots if not (abs(q[0]) < 0.42 and q[1] > 0.0)]
    spots += [(x, 0.0 + 0.03 * abs(x) / 0.36, 0.085) for x in (-0.36, -0.22, -0.075, 0.075, 0.22, 0.36)]
    for x, y, r in spots:
        cx, cy = P(x + random.uniform(-0.012, 0.012), y + random.uniform(-0.012, 0.012))
        r *= 700 * random.uniform(0.94, 1.06)
        way, a0 = random.choice((-1, 1)), random.uniform(0, 6.28)
        s.paint(blob(cx, cy, r, r * 0.95, n=16, wob=0.03), ginger, away_from(cx, cy, 90), dark=deep, bulge=int(r * 0.62), stroke=(30, 5), relief=1.35, line=5)
        s.trace([(cx + r * 0.94 * (1 - q) * math.cos(a0 + way * q * 9.4), cy + r * 0.9 * (1 - q) * math.sin(a0 + way * q * 9.4)) for q in np.linspace(0.0, 0.9, 50)], 4, strand, press=190)
    return done(s)


def hair_mermaid_wave():
    s = Fine(1500, 1300, seed=56)
    sea, deep, strand = (94, 204, 192), (34, 110, 140), (36, 116, 140)
    violet = (156, 134, 226)
    for sx in (-1, 1):
        wave = lambda x, y: P(sx * (x + 0.05 * math.sin(y * 10)), y)
        ys = np.linspace(-0.02, 0.98, 22)
        out = [wave(0.60 + 0.27 * min(1, (y + 0.02) * 2.2), y) for y in ys]
        back = [wave(0.44 + 0.06 * min(1, max(0, y) * 1.4), y) for y in ys[::-1]]
        tips = [P(sx * 0.80, 1.06), P(sx * 0.71, 1.15), P(sx * 0.68, 1.04), P(sx * 0.60, 1.14), P(sx * 0.55, 1.03), P(sx * 0.47, 1.08)]
        s.paint(curve(out[:-1] + tips + back[1:], steps=6), sea, lambda x, y, sx=sx: 90 - sx * 28 * math.cos((y - 400) / 700 * 11.5), dark=deep, bulge=70, stroke=(60, 5), relief=1.1,
                wash=[([P(sx * 0.3, 0.62), P(sx * 1.1, 0.55), P(sx * 1.1, 1.3), P(sx * 0.3, 1.3)], violet, 90, 0.85)],
                folds=[([wave(0.50 + 0.10 * min(1, max(0, y) * 1.4) + k * 0.24 * min(1, y + 0.25), y) for y in np.linspace(0.06, 0.92, 24)], 26, d) for k, d in ((0.25, -0.3), (0.55, 0.3), (0.85, -0.24))])
        for k in (0.18, 0.38, 0.6, 0.8):
            s.trace([wave(0.47 + 0.10 * min(1, max(0, y) * 1.4) + k * 0.28 * min(1, y + 0.3), y) for y in np.linspace(0.02, 0.96 - 0.1 * abs(k - 0.5), 40)], 4, strand, press=175)
    head_of_hair(s, sea, deep, strand, FRINGE[:-2] + [(0.47, 0.22), (0.54, 0.26)], CROWN[:-1] + [(0.60, 0.16)])
    # A shell and two pearls hold it back
    x, y = P(0.40, -0.13)
    fan = lambda k: curve([(x, y + 52 * k)] + [(x + 96 * k * math.cos(a), y + 30 * k + 104 * k * math.sin(a)) for a in np.linspace(math.radians(-172), math.radians(-8), 9)])
    s.paint(fan(1), (250, 178, 190), away_from(x, y + 52), dark=(206, 96, 132), bulge=40, stroke=(34, 5), relief=1.3)
    for a in np.linspace(-150, -30, 5):
        s.trace([(x, y + 44), (x + 84 * math.cos(math.radians(a)), y + 30 + 92 * math.sin(math.radians(a)))], 4, (190, 84, 122), press=170)
    for dx, dy in ((-92, 62), (92, 66)):
        s.paint(blob(x + dx, y + dy, 24, n=16, wob=0), (248, 244, 236), 40, dark=(160, 156, 186), bulge=14, stroke=(14, 3), line=4, relief=1.3)
    return done(s)


def hair_ribbon_pony():
    s = Fine(1500, 1080, seed=57)
    gold, deep, strand = (248, 200, 96), (186, 112, 40), (184, 116, 46)
    tail = curve([P(x, y) for x, y in ((0.30, -0.38), (0.46, -0.50), (0.68, -0.49), (0.88, -0.32), (0.985, -0.04), (0.98, 0.24), (0.90, 0.48), (0.78, 0.68), (0.775, 0.52), (0.67, 0.58), (0.72, 0.34), (0.73, 0.08), (0.66, -0.14), (0.52, -0.26), (0.36, -0.28))])
    locks = [curve([P(x, y) for x, y in pts], False, 16) for pts in (((0.42, -0.38), (0.66, -0.36), (0.83, -0.12), (0.86, 0.18), (0.78, 0.60)), ((0.42, -0.35), (0.62, -0.27), (0.76, -0.04), (0.79, 0.22), (0.72, 0.52)), ((0.42, -0.42), (0.70, -0.42), (0.90, -0.16), (0.93, 0.16), (0.86, 0.48)))]
    s.paint(tail, gold, lambda x, y: 40 + 0.09 * (y - 60), dark=deep, bulge=70, stroke=(62, 5), relief=1.2, folds=[(locks[0], 26, -0.24), (locks[1], 20, -0.2), (curve([P(0.62, -0.44), P(0.82, -0.26), P(0.91, 0.02)], False), 36, 0.3)])
    for lock in locks:
        s.trace(lock[4:], 4, strand, press=180)
    head_of_hair(s, gold, deep, strand, FRINGE, CROWN)
    for dx, end in ((-0.03, (0.27, -0.06)), (0.05, (0.47, -0.04))):
        x, y = 0.40 + dx, -0.31
        s.paint(curve([P(x - 0.03, y), P(x + 0.04, y), P(end[0] + 0.05, end[1] - 0.03), P(end[0], end[1] - 0.06), P(end[0] - 0.05, end[1])]), (240, 112, 164), 80, dark=(172, 48, 108), bulge=24, stroke=(30, 4))
    bow(s, 0.40, -0.33, 0.185, (240, 112, 164), (172, 48, 108), 0.35)
    return done(s)


def hair_star_clips():
    """Clips on a band: the hero's own hair stays"""
    s = Fine(1500, 800, seed=58)
    arc = lambda r: curve([P(x, y) for x, y in ((-0.60, 0.06 + r), (-0.50, -0.11 + r), (-0.27, -0.215 + r), (0, -0.25 + r), (0.27, -0.215 + r), (0.50, -0.11 + r), (0.60, 0.06 + r))], False)
    s.paint(arc(-0.045) + arc(0.045)[::-1], (180, 152, 234), away_from(*P(0, 0.5), 90), dark=(98, 72, 168), bulge=34, stroke=(40, 5), relief=1.3)
    for x, y, r, turn, c, d in ((-0.42, -0.14, 128, -100, (250, 208, 74), (204, 130, 32)), (0.42, -0.14, 128, -80, (246, 146, 180), (190, 74, 124)), (0.0, -0.25, 84, -90, (128, 200, 236), (54, 118, 178)), (-0.22, -0.215, 46, -80, (255, 244, 214), (200, 160, 110)), (0.22, -0.215, 46, -100, (255, 244, 214), (200, 160, 110))):
        s.paint(dense(star(*P(x, y), r, turn, 0.52), 10), c, 52, dark=d, bulge=int(r * 0.28), stroke=(28, 4), relief=1.25)
    return done(s)


# ---- capes, hats, wands and shields ----


def small_leaf(s, x, y, long, wide, lean, c):
    a = math.radians(90 + lean)
    at = lambda u, v: (x + math.cos(a) * u * long - math.sin(a) * v * wide, y + math.sin(a) * u * long + math.cos(a) * v * wide)
    s.paint(curve([at(0, 0), at(0.2, 0.36), at(0.45, 0.5), at(0.75, 0.32), at(1, 0), at(0.75, -0.32), at(0.45, -0.5), at(0.2, -0.36)], steps=8), c, 90 + lean + 34, bulge=30, stroke=(30, 5), line=6)
    s.trace([at(0.04, 0), at(0.9, 0)], 4, darker(c, 0.6), press=200)


def leaf_collar():
    s = Fine(1300, 560, seed=42)
    greens = [(104, 178, 84), (150, 200, 88), (84, 160, 88), (128, 194, 92)]
    for sx in (-1, 1):
        for i, (d, y, lean) in enumerate(((400, 120, 50), (290, 170, 34), (170, 206, 20), (60, 224, 7))):
            small_leaf(s, 650 + sx * d, y, 250, 170, -sx * lean, greens[i])
    s.paint(blob(650, 226, 62, wob=0.01), (248, 196, 62), 50, dark=(186, 116, 30), bulge=28, stroke=(22, 4), relief=1.4)
    return finish(s, 280, 26)


def cape_butterfly():
    s = Fine(1700, 1320, seed=32)
    pink, plum, gold = (246, 158, 200), (158, 112, 214), (250, 212, 92)
    for sx in (-1, 1):
        side = lambda pts: [(850 + sx * x, y) for x, y in pts]
        lower = curve(side([(20, 660), (180, 650), (400, 690), (560, 800), (570, 950), (480, 1060), (420, 1200), (330, 1240), (270, 1110), (120, 900)]))
        upper = curve(side([(20, 620), (70, 380), (210, 180), (420, 70), (650, 60), (790, 150), (780, 290), (800, 430), (710, 560), (560, 660), (360, 720), (160, 710)]))
        for shape, wash in ((lower, [(300, 860), (700, 760), (700, 1320), (240, 1320)]), (upper, [(560, -40), (900, -40), (900, 640), (690, 640), (610, 330)])):
            s.paint(shape, pink, away_from(850, 650), dark=(196, 78, 146), bulge=100, stroke=(58, 5), lit=0.05, line=8, wash=[(side(wash), plum, 60, 0.95)])
        for end in ((640, 130), (740, 300), (700, 490), (480, 640), (400, 110)):
            s.trace(curve(side([(40, 620), (end[0] * 0.55, 620 + (end[1] - 620) * 0.6), end]), False, 20), 5, (128, 66, 142), press=185)
        for end in ((500, 850), (440, 1040), (330, 1150)):
            s.trace(curve(side([(40, 670), (end[0] * 0.5, 670 + (end[1] - 670) * 0.4), end]), False, 20), 5, (128, 66, 142), press=180)
        for x, y, r in ((500, 300, 92), (370, 880, 70)):  # eyes on the wings
            s.paint(blob(850 + sx * x, y, r, n=24, wob=0), gold, away_from(850 + sx * x, y, 90), dark=(212, 138, 40), bulge=30, stroke=(24, 4), line=6)
            s.paint(blob(850 + sx * x, y, r * 0.5, n=20, wob=0), (104, 178, 226), 50, dark=(48, 96, 170), bulge=18, stroke=(18, 4), line=5)
        for x, y, r in ((700, 190, 28), (722, 320, 24), (690, 440, 28), (480, 960, 26), (420, 1100, 24)):
            s.paint(blob(850 + sx * x, y, r, n=16, wob=0), (255, 244, 220), 40, bulge=12, stroke=(14, 3), line=4)
    s.paint(blob(850, 660, 40, 130, n=20, wob=0), plum, 86, bulge=24, stroke=(26, 4), relief=1.3)
    return finish(s, 512, 26)


def cape_nebula_wings():
    s = Fine(1760, 1260, seed=33)
    night, sky, rose, mint = (122, 104, 214), (82, 178, 236), (242, 128, 192), (128, 232, 214)
    for sx in (-1, 1):
        side = lambda pts: [(880 + sx * x, y) for x, y in pts]
        # Four long crystal feathers, the lowest first
        for pts, wash in (
            ([(20, 640), (170, 700), (330, 860), (420, 1080), (400, 1200), (270, 1090), (110, 880)], [(rose, [(200, 900), (520, 900), (520, 1260), (200, 1260)])]),
            ([(20, 610), (230, 640), (460, 760), (640, 960), (650, 1070), (460, 980), (190, 800)], [(sky, [(120, 600), (420, 660), (420, 900), (120, 860)]), (mint, [(500, 820), (760, 820), (760, 1200), (500, 1120)])]),
            ([(20, 580), (280, 540), (560, 590), (790, 740), (830, 850), (590, 800), (240, 700)], [(rose, [(120, 500), (430, 500), (430, 760), (120, 740)]), (sky, [(600, 560), (900, 640), (900, 960), (600, 860)])]),
            ([(20, 560), (120, 350), (330, 160), (610, 60), (800, 50), (760, 200), (800, 330), (690, 430), (640, 560), (440, 640), (180, 680)], [(sky, [(330, 0), (640, -40), (560, 330), (260, 420)]), (rose, [(620, -40), (900, -40), (900, 420), (640, 460), (560, 260)]), (mint, [(420, 480), (660, 400), (700, 640), (400, 700)])]),
        ):
            s.paint(curve(side(pts)), night, away_from(880, 610), dark=(62, 48, 150), light=(226, 214, 255), bulge=80, stroke=(56, 5), lit=0.06, line=7, wash=[(side(shape), c, 70, 0.9) for c, shape in wash])
        for end in ((700, 130), (720, 330), (560, 540), (400, 200), (700, 780), (540, 960), (340, 1080)):
            s.trace([(880 + sx * end[0] * k, 610 + (end[1] - 610) * k) for k in (0.12, 0.5, 0.94)], 4, (84, 70, 176), press=150)
        for x, y, r in ((560, 200, 44), (360, 380, 34), (690, 270, 24), (560, 690, 32), (400, 820, 26), (300, 980, 24), (220, 520, 22)):
            s.paint(curve([(880 + sx * x + (r if i % 2 == 0 else r * 0.3) * math.cos(math.radians(45 * i - 90)), y + (r if i % 2 == 0 else r * 0.3) * math.sin(math.radians(45 * i - 90))) for i in range(8)], steps=4), (255, 252, 226), 40, bulge=10, stroke=(12, 3), line=3, lit=0.35, relief=0.3)
        for _ in range(26):  # star dust
            x, y = random.uniform(120, 720), random.uniform(180, 1040)
            if s.alpha[int(y), int(880 + sx * x)] > 0.9:
                s.line([(880 + sx * x, y), (880 + sx * x + 2, y + 2)], (255, 255, 255), random.choice((7, 9, 12)), 1, 0, press=215)
    s.paint(dense(star(880, 610, 104, inner=0.5), 10), (252, 206, 110), 50, dark=(206, 122, 60), bulge=26, stroke=(24, 4), relief=1.3)
    return finish(s, 512, 26)


def cape_silk_cloak():
    s = Fine(1400, 1260, seed=34)
    violet, rose, sun, sea = (178, 134, 226), (244, 136, 182), (250, 212, 102), (92, 176, 226)
    hem = [(1330, 1040), (1230, 1130), (1100, 1080), (980, 1040), (870, 1130), (700, 1180), (540, 1090), (420, 1050), (300, 1130), (170, 1140), (70, 1040)]
    cape = curve([(430, 130), (560, 76), (700, 64), (840, 76), (970, 130), (1080, 220), (1150, 380), (1220, 580), (1290, 820), *hem, (110, 820), (180, 580), (250, 380), (320, 220)])
    band = lambda y0, y1: curve([(-60, y0 + 40), (360, y0 + 10), (700, y0 + 70), (1040, y0 + 10), (1460, y0 + 40)], False) + curve([(1460, y1 + 40), (1040, y1 + 10), (700, y1 + 70), (360, y1 + 10), (-60, y1 + 40)], False)
    valleys = [curve(v, False, 20) for v in ([(540, 150), (420, 460), (320, 800), (250, 1100)], [(620, 150), (580, 500), (530, 820), (500, 1060)], [(780, 150), (830, 500), (860, 820), (930, 1050)], [(860, 150), (980, 460), (1080, 800), (1160, 1090)])]
    ridges = [curve(v, False, 20) for v in ([(480, 160), (330, 480), (220, 800), (170, 1060)], [(580, 150), (500, 480), (430, 800), (390, 1060)], [(700, 150), (705, 520), (700, 820), (730, 1140)], [(820, 150), (900, 480), (970, 800), (1040, 1050)], [(920, 160), (1070, 480), (1180, 800), (1240, 1080)])]
    s.paint(cape, violet, away_from(700, -700), dark=(92, 56, 150), bulge=80, stroke=(64, 5), line=7, wash=[(band(330, 560), rose, 34, 0.95), (band(560, 790), sun, 34, 0.95), (band(790, 1300), sea, 34, 0.95)], folds=[(v, 60, -0.32) for v in valleys] + [(r, 50, 0.27) for r in ridges])
    for v in valleys:
        s.trace(v[8:], 4, (112, 76, 140), press=140)
    for x, y, r in ((520, 330, 40), (900, 460, 46), (360, 700, 42), (720, 690, 34), (1050, 760, 40), (560, 950, 40), (880, 960, 34)):
        s.paint(dense(star(x, y, r, random.uniform(-110, -70), 0.42), 8), (255, 250, 224), 40, bulge=10, stroke=(14, 3), line=4, lit=0.3, relief=0.4)
    s.paint(curve([(400, 150), (540, 90), (700, 74), (860, 90), (1000, 150), (985, 214), (850, 160), (700, 146), (550, 160), (415, 214)]), sun, 6, dark=(190, 120, 34), bulge=28, stroke=(34, 5), relief=1.2)
    save(silk_clasp(), "gear/cape_silk_cloak_front")
    return finish(s, 480, 26)


def silk_clasp():
    s = Fine(1300, 560, seed=35)
    for sx in (-1, 1):  # the silk comes over both shoulders in its four colours
        for i, c in enumerate(((178, 134, 226), (244, 136, 182), (250, 212, 102), (92, 176, 226))):
            up, low = 60 + i * 62, 122 + i * 62
            edge = lambda y, k: curve([(650 + sx * 40, 236 + (y - 184) * 0.42), (650 + sx * 240, y + 30), (650 + sx * (560 - 24 * k), y - 20)], False, 12)
            s.paint(edge(up, i) + edge(low, i + 1)[::-1], c, 6 * sx, bulge=26, stroke=(40, 5), line=5, relief=1.1)
    s.paint(blob(650, 250, 92, wob=0.01), (250, 204, 74), 50, dark=(190, 116, 32), bulge=36, stroke=(26, 4), relief=1.4)
    s.paint(dense(star(650, 250, 58, inner=0.5), 8), (255, 246, 214), 40, dark=(214, 170, 90), bulge=14, stroke=(16, 3), line=4)
    return finish(s, 280, 26)


def cape_jetpack():
    s = Fine(1700, 1400, seed=36)
    steel, slate, red, wine = (178, 194, 214), (84, 98, 134), (232, 88, 84), (142, 34, 56)
    for sx in (-1, 1):
        side = lambda pts: [(850 + sx * x, y) for x, y in pts]
        # Flame in three tongues, hot in the middle
        for w, long, c, d in ((104, 340, (248, 134, 60), (214, 66, 44)), (68, 240, (252, 196, 72), (242, 128, 44)), (34, 140, (255, 246, 190), (252, 206, 110))):
            s.paint(curve(side([(380 - w, 1000), (380 + w, 1000), (380 + w * 1.08, 1000 + long * 0.4), (380 + w * 0.4, 1000 + long * 0.72), (380 + w * 0.1, 1000 + long), (380 - w * 0.4, 1000 + long * 0.66), (380 - w * 1.05, 1000 + long * 0.36)])), c, 88, dark=d, bulge=36, stroke=(44, 5), line=6 if w > 100 else 0)
        # Stubby wing
        s.paint(curve(side([(440, 470), (560, 440), (700, 500), (800, 640), (810, 780), (700, 770), (560, 800), (440, 830)])), red, sx * 24, dark=wine, bulge=70, stroke=(52, 5), line=8)
        s.trace(curve(side([(470, 760), (620, 730), (770, 726)]), False), 5, wine, press=170)
        s.paint(dense(star(850 + sx * 630, 620, 72, -90 + sx * 8, 0.48), 10), (252, 208, 80), 50, dark=(200, 124, 34), bulge=20, stroke=(22, 4), line=5)
        # Nozzle, tank, nose cone
        s.paint(side([(290, 930), (470, 930), (506, 1036), (254, 1036)]), slate, 4, dark=(44, 50, 84), bulge=34, stroke=(34, 5), line=8)
        s.paint(curve(side([(240, 330), (380, 316), (520, 330), (532, 640), (520, 930), (380, 950), (240, 930), (228, 640)])), steel, 88, light=(250, 253, 255), dark=(92, 108, 150), bulge=84, stroke=(60, 5), line=8, relief=1.3, folds=[([(850 + sx * 380 - 62, 400), (850 + sx * 380 - 62, 880)], 40, 0.34)])
        for y in (430, 850):
            s.trace(curve(side([(236, y), (380, y + 20), (524, y)]), False), 5, slate, press=190)
            for x in (270, 490):
                s.paint(blob(850 + sx * x, y + 34, 11, n=12, wob=0), slate, 40, bulge=6, stroke=(8, 3), line=3)
        s.paint(curve(side([(236, 340), (258, 216), (380, 80), (502, 216), (524, 340), (380, 362)])), red, away_from(850 + sx * 380, 60), dark=wine, bulge=56, stroke=(44, 5), line=8, relief=1.2)
    s.paint(curve([(590, 430), (850, 410), (1110, 430), (1124, 640), (1110, 850), (850, 868), (590, 850), (576, 640)]), (150, 168, 196), 6, light=(236, 242, 250), dark=(76, 90, 130), bulge=70, stroke=(54, 5), line=8)
    s.paint(blob(850, 600, 128, n=24, wob=0), (250, 208, 88), away_from(850, 600, 90), dark=(196, 124, 38), bulge=24, stroke=(26, 4), line=7)
    s.paint(blob(850, 600, 92, n=24, wob=0), (104, 184, 236), 58, dark=(42, 96, 170), bulge=46, stroke=(34, 5), line=6, relief=1.2)
    s.line(curve([(796, 590), (812, 552), (848, 534)], False), (255, 255, 255), 13, 1, 1, press=205)
    for x, c in ((730, (236, 98, 98)), (850, (252, 208, 84)), (970, (116, 194, 112))):
        s.paint(blob(x, 790, 30, n=16, wob=0), c, 40, bulge=16, stroke=(16, 3), line=5, relief=1.3)
    save(jetpack_straps(), "gear/cape_jetpack_front")
    return finish(s, 512, 26)


def jetpack_straps():
    s = Fine(1300, 620, seed=37)
    for sx in (-1, 1):
        s.paint(curve([(650 + sx * x, y) for x, y in ((60, 250), (260, 150), (520, 50), (570, 130), (330, 250), (90, 370))]), (92, 112, 156), sx * -26, dark=(44, 56, 96), bulge=36, stroke=(40, 5), line=8)
        for a, b in (((110, 262), (520, 76)), ((120, 330), (540, 126))):
            s.trace([(650 + sx * a[0], a[1]), (650 + sx * b[0], b[1])], 4, (196, 208, 228), press=150)
    s.paint(curve([(530, 190), (650, 176), (770, 190), (786, 310), (770, 430), (650, 446), (530, 430), (514, 310)]), (252, 206, 80), 50, dark=(196, 122, 34), bulge=36, stroke=(30, 5), line=8, relief=1.3)
    s.paint(blob(650, 310, 74, n=20, wob=0), (232, 88, 84), 50, dark=(142, 34, 56), bulge=34, stroke=(24, 4), line=6, relief=1.3)
    return finish(s, 280, 26)


def hat_sunhat():
    s = Fine(1300, 860, seed=78)
    straw, deep, line = (248, 218, 140), (196, 140, 62), (184, 134, 66)
    s.paint(curve([(50, 590), (230, 500), (640, 450), (1070, 500), (1250, 590), (1120, 700), (650, 770), (180, 700)]), straw, 4, dark=deep, bulge=80, stroke=(50, 5), line=8)
    for k in (0.93, 0.85, 0.77, 0.69):
        s.trace([(650 + 590 * k * math.cos(a), 606 + 156 * k * math.sin(a)) for a in np.linspace(0.02 * math.pi, 0.98 * math.pi, 60)], 4, line, press=165)
    for a in np.linspace(0.08, 0.92, 24):
        c, d = math.cos(a * math.pi), math.sin(a * math.pi)
        s.trace([(650 + 590 * 0.70 * c, 606 + 156 * 0.70 * d), (650 + 590 * 0.96 * c, 606 + 156 * 0.96 * d)], 3, line, press=120)
    dome = curve([(310, 590), (322, 400), (400, 210), (530, 120), (650, 104), (770, 120), (900, 210), (978, 400), (990, 590), (650, 650)])
    s.paint(dome, straw, away_from(650, 1100), dark=deep, bulge=110, stroke=(56, 5), line=8)
    for y, w in ((230, 238), (310, 288), (390, 318)):
        s.trace(curve([(650 - w, y + 14), (650, y + 56), (650 + w, y + 14)], False, 20), 4, line, press=160)
    s.paint(curve([(306, 470), (480, 520), (650, 534), (820, 520), (994, 470), (1000, 600), (820, 650), (650, 664), (480, 650), (300, 600)]), (240, 118, 146), 5, dark=(176, 50, 96), bulge=50, stroke=(46, 5), line=7)
    for x, y, r, c, d in ((860, 540, 92, (252, 250, 240), (178, 172, 200)), (980, 470, 62, (250, 176, 96), (204, 96, 44))):
        for i in range(7):
            a = 2 * math.pi * i / 7
            s.paint(blob(x + r * 0.72 * math.cos(a), y + r * 0.72 * math.sin(a), r * 0.46, r * 0.32, n=12, rot=a, wob=0), c, away_from(x, y), dark=d, bulge=18, stroke=(20, 4), line=5)
        s.paint(blob(x, y, r * 0.36, n=14, wob=0), (250, 204, 70), 40, dark=(200, 124, 34), bulge=14, stroke=(14, 3), line=5)
    for x, y, lean in ((760, 610, 74), (1030, 560, -60)):
        small_leaf(s, x, y, 120, 70, lean, (116, 184, 92))
    return finish(s, 320, 26)


def scallop(s, x, y, r, colour, deep):
    s.paint(curve([(x - r * 0.24, y + r * 0.5), (x + r * 0.24, y + r * 0.5), *[(x + r * k * math.cos(a), y - r * k * math.sin(a)) for a, k in zip(np.linspace(0, math.pi, 13), [0.94, 1.03] * 7)]], steps=6), colour, away_from(x, y + r * 0.5), dark=deep, bulge=int(r * 0.36), stroke=(38, 5), line=7, relief=1.25)
    for a in np.linspace(24, 156, 6):
        s.trace([(x + r * 0.1 * math.cos(math.radians(a)), y + r * 0.42), (x + r * 0.9 * math.cos(math.radians(a)), y - r * 0.9 * math.sin(math.radians(a)))], 4, deep, press=165)


def pearl(s, x, y, r, colour=(250, 244, 234), deep=(164, 152, 184)):
    s.paint(blob(x, y, r, n=20, wob=0), colour, away_from(x, y, 90), light=(255, 255, 252), dark=deep, bulge=max(8, int(r * 0.5)), stroke=(18, 4), line=5, relief=1.3)


def hat_shell_tiara():
    s = Fine(1200, 860, seed=79)
    gold, amber = (248, 204, 92), (190, 124, 40)
    for sx in (-1, 1):
        scallop(s, 600 + sx * 330, 470, 132, (184, 160, 232), (108, 82, 172))
        scallop(s, 600 + sx * 178, 430, 158, (250, 192, 160), (212, 110, 92))
    scallop(s, 600, 360, 206, (248, 164, 190), (198, 84, 130))
    s.paint(curve([(110, 470), (330, 510), (600, 524), (870, 510), (1090, 470), (1110, 600), (870, 658), (600, 674), (330, 658), (90, 600)]), gold, 5, dark=amber, bulge=46, stroke=(44, 5), line=8, relief=1.2)
    for x in (-420, -280, -140, 0, 140, 280, 420):
        pearl(s, 600 + x, 600 - 26 * (x / 420) ** 2, 44 if x else 56)
    for x, y in ((-262, 496), (262, 496), (-98, 498), (98, 498)):
        pearl(s, 600 + x, y, 28, (190, 226, 246), (90, 132, 190))
    return finish(s, 300, 26)


def gem(s, x, y, w, h, colour, deep):
    pts = [(x, y - h), (x + w, y), (x, y + h), (x - w, y)]
    s.paint(dense(pts, 8), colour, 58, light=(246, 252, 255), dark=deep, bulge=max(10, int(w * 0.4)), stroke=(20, 4), line=6, relief=1.4)
    s.trace([(x - w * 0.44, y - h * 0.1), (x, y - h * 0.4), (x + w * 0.44, y - h * 0.1), (x, y + h * 0.3), (x - w * 0.44, y - h * 0.1)], 3, deep, press=160)
    s.line([(x - w * 0.36, y - h * 0.22), (x - w * 0.1, y - h * 0.46)], (255, 255, 255), 7, 1, 0, press=210)


def hat_platinum_tiara():
    s = Fine(1300, 940, seed=80)
    ice, deep = (206, 222, 240), (106, 124, 172)
    s.paint(curve([(170, 610), (380, 560), (650, 548), (920, 560), (1130, 610), (920, 660), (650, 674), (380, 660)]), (150, 166, 204), 4, dark=(82, 96, 146), bulge=30, stroke=(40, 5), line=6)
    spikes = [(110, 330), (230, 520), (340, 220), (480, 480), (650, 90), (820, 480), (960, 220), (1070, 520), (1190, 330)]
    s.paint(curve([(150, 790), (128, 560), *spikes[:1]], False)[:-1] + dense(spikes, 14)[:-(1080 // 14)] + curve([spikes[-1], (1172, 560), (1150, 790)], False) + curve([(1150, 790), (900, 850), (650, 866), (400, 850), (150, 790)], False), ice, away_from(650, 1500), light=(255, 255, 255), dark=deep, bulge=70, stroke=(56, 5), line=8, relief=1.25)
    for x, y, r in ((110, 316, 38), (340, 206, 42), (960, 206, 42), (1190, 316, 38)):
        pearl(s, x, y, r)
    s.paint(dense(star(650, 104, 92, inner=0.5), 8), (252, 212, 92), 50, dark=(200, 128, 38), bulge=24, stroke=(22, 4), line=6, relief=1.3)
    s.paint(curve([(138, 660), (400, 716), (650, 730), (900, 716), (1162, 660), (1152, 800), (900, 858), (650, 874), (400, 858), (148, 800)]), (176, 198, 230), 5, light=(250, 252, 255), dark=(84, 102, 156), bulge=40, stroke=(44, 5), line=8, relief=1.2)
    gem(s, 650, 500, 88, 128, (92, 176, 236), (34, 84, 168))
    gem(s, 380, 540, 54, 78, (246, 142, 188), (180, 58, 122))
    gem(s, 920, 540, 54, 78, (252, 212, 96), (200, 124, 40))
    for x in (-420, -280, -140, 0, 140, 280, 420):
        gem(s, 650 + x, 796 - 52 * (x / 420) ** 2, 34, 36, ((92, 176, 236), (184, 154, 236))[abs(x) // 140 % 2], (60, 70, 160))
    return finish(s, 320, 26)


def stick(s, colour, deep, top=420):
    s.paint(dense([(236, top), (284, top), (288, 1186), (234, 1190)], 20), colour, 88, dark=deep, bulge=22, stroke=(50, 5), line=7)


def wand_coral_wand():
    s = Fine(520, 1240, seed=81)
    coral, deep = (248, 128, 126), (186, 48, 86)
    stick(s, (240, 190, 116), (170, 104, 50))
    limbs = [((260, 480), (196, 380), (112, 330), (70, 230)), ((262, 480), (330, 380), (410, 340), (452, 240)), ((150, 356), (150, 270), (186, 200)), ((374, 366), (372, 280), (338, 214)), ((260, 500), (256, 360), (264, 220), (256, 80))]
    for pts in limbs:
        c = curve(pts, False, 12)
        edge = []
        for sgn in (1, -1):
            row = []
            for i, (x, y) in enumerate(c):
                (ax, ay), (bx, by) = c[max(0, i - 1)], c[min(len(c) - 1, i + 1)]
                n, r = math.hypot(bx - ax, by - ay) or 1, 40 - 12 * i / len(c)
                row.append((x - sgn * (by - ay) / n * r, y + sgn * (bx - ax) / n * r))
            edge.append(row)
        x, y = c[-1]
        a = math.atan2(c[-1][1] - c[-3][1], c[-1][0] - c[-3][0])
        cap = [(x + 30 * math.cos(a + b), y + 30 * math.sin(a + b)) for b in np.linspace(1.4, -1.4, 7)]
        s.paint(edge[0] + cap + edge[1][::-1], coral, 70, dark=deep, bulge=28, stroke=(30, 5), line=6, relief=1.25)
        for i in range(5, len(c) - 2, 6):
            s.paint(blob(c[i][0], c[i][1], 7, n=10, wob=0), (255, 226, 214), 40, bulge=4, stroke=(6, 2), line=2)
    s.paint(blob(260, 486, 74, 46, n=16, wob=0), coral, 10, dark=deep, bulge=28, stroke=(26, 4), line=6, relief=1.2)
    for x, y, r in ((160, 110, 50), (360, 116, 42), (68, 150, 26), (456, 150, 30)):
        pearl(s, x, y, r, (166, 220, 246), (74, 138, 200))
    return finish(s, 300, 26)


def wand_honey_scepter():
    s = Fine(520, 1240, seed=82)
    honey, amber = (250, 192, 62), (190, 108, 24)
    stick(s, (206, 142, 72), (118, 68, 34), 460)
    six = lambda r: [(260 + r * math.sin(math.radians(60 * i)), 260 - r * math.cos(math.radians(60 * i))) for i in range(6)]
    s.paint(curve([(150, 420), (260, 456), (370, 420), (374, 500), (344, 520), (326, 470), (300, 486), (286, 570), (254, 584), (240, 500), (212, 480), (196, 536), (160, 530)]), honey, 86, dark=amber, bulge=30, stroke=(30, 5), line=6, relief=1.3)
    s.paint(dense(six(228), 12), honey, 58, dark=amber, bulge=46, stroke=(40, 5), line=8, relief=1.3)
    s.paint(dense(six(166), 12), (255, 226, 130), 40, dark=(232, 164, 52), bulge=50, stroke=(36, 5), line=6)
    s.paint(dense(star(260, 268, 124, inner=0.52), 8), (255, 248, 216), 50, dark=(236, 178, 72), bulge=34, stroke=(28, 5), line=6, relief=1.3)
    for i in range(6):
        x, y = six(198)[i]
        s.paint(blob(x, y, 17, n=12, wob=0), (232, 132, 50), 40, bulge=8, stroke=(10, 3), line=4)
    return finish(s, 300, 26)


def wand_platinum_nova():
    s = Fine(560, 1240, seed=83)
    ice, deep = (196, 214, 238), (94, 112, 166)
    s.paint(dense([(254, 440), (306, 440), (310, 1186), (250, 1190)], 20), ice, 88, light=(255, 255, 255), dark=deep, bulge=24, stroke=(50, 5), line=7, relief=1.3)
    for y in (560, 1100):
        s.paint(curve([(238, y), (280, y + 10), (322, y), (322, y + 40), (280, y + 50), (238, y + 40)]), (250, 206, 88), 5, dark=(190, 120, 36), bulge=16, stroke=(22, 4), line=5)
    burst = lambda r, k, turn: curve([(280 + (r if i % 2 == 0 else r * k) * math.cos(math.radians(22.5 * i + turn)), 270 + (r if i % 2 == 0 else r * k) * math.sin(math.radians(22.5 * i + turn))) for i in range(16)], steps=4)
    s.paint(burst(244, 0.7, -90), (176, 152, 236), away_from(280, 270), dark=(96, 70, 178), bulge=50, stroke=(40, 5), line=7)
    s.paint(blob(280, 270, 172, n=26, wob=0), (150, 206, 244), away_from(280, 270, 90), dark=(62, 104, 188), bulge=80, stroke=(44, 5), line=7, relief=1.2, wash=[([(280, 270), (480, 200), (480, 480), (240, 480)], (240, 144, 200), 50, 0.8)])
    s.paint(dense([(280 + (150 if i % 2 == 0 else 58) * math.cos(math.radians(45 * i - 90)), 270 + (150 if i % 2 == 0 else 58) * math.sin(math.radians(45 * i - 90))) for i in range(8)], 10), (254, 214, 90), 50, dark=(208, 130, 36), bulge=30, stroke=(28, 5), line=6, relief=1.3)
    pearl(s, 280, 270, 38, (250, 178, 208), (196, 80, 140))
    s.paint(curve([(196, 430), (280, 452), (364, 430), (350, 490), (280, 510), (210, 490)]), (250, 206, 88), 5, dark=(190, 120, 36), bulge=20, stroke=(26, 4), line=6)
    return finish(s, 300, 26)


def shield_bamboo_buckler():
    s = Fine(1100, 1100, seed=84)
    green, deep, rope = (138, 192, 92), (58, 116, 58), (226, 188, 120)
    round_ = lambda r: ring_round(550, 550, r)
    s.paint(round_(480), (70, 110, 64), 60, line=0)
    for i in range(9):  # bamboo canes, side by side
        x = 550 + (i - 4) * 104
        h = math.sqrt(max(0, 468 ** 2 - (abs(x - 550) + 30) ** 2)) - 34
        cane = green if i % 2 else (164, 206, 104)
        s.paint(curve([(x - 48, 550 - h), (x, 550 - h - 12), (x + 48, 550 - h), (x + 50, 550), (x + 48, 550 + h), (x, 550 + h + 12), (x - 48, 550 + h), (x - 50, 550)], steps=10), cane, 88, dark=deep, bulge=40, stroke=(52, 5), line=6, relief=1.35)
        for y in np.arange(550 - h + 70 + (i * 67) % 110, 550 + h - 30, 190):
            s.trace(curve([(x - 46, y), (x, y + 12), (x + 46, y)], False), 7, deep, press=210)
            s.trace(curve([(x - 44, y + 14), (x, y + 26), (x + 44, y + 14)], False), 4, (222, 238, 176), press=170)
    s.paint(round_(500), rope, away_from(550, 550, 90), holes=[round_(420)], dark=(146, 92, 46), bulge=34, stroke=(34, 5), line=8, relief=1.3)
    for i in range(44):  # twist of the rope
        a = 2 * math.pi * i / 44
        s.trace([(550 + 424 * math.cos(a), 550 + 424 * math.sin(a)), (550 + 496 * math.cos(a + 0.12), 550 + 496 * math.sin(a + 0.12))], 4, (150, 98, 52), press=175)
    s.paint(round_(150), rope, away_from(550, 550, 90), dark=(146, 92, 46), bulge=50, stroke=(34, 5), line=8, relief=1.3)
    s.paint(dense(star(550, 552, 112, inner=0.52), 8), (252, 206, 78), 50, dark=(200, 124, 34), bulge=30, stroke=(26, 4), line=6, relief=1.3)
    return finish(s, 300, 26)


def ring_round(cx, cy, r):
    return [(cx + x, cy + y) for x, y in ring(r, 90)]


def shield_storm_buckler():
    s = Fine(1100, 1240, seed=85)
    heater = lambda k: curve([(550 + x * k, 580 + (y - 580) * k) for x, y in ((0, 80), (170, 130), (330, 160), (460, 170), (470, 480), (420, 760), (270, 990), (0, 1150), (-270, 990), (-420, 760), (-470, 480), (-460, 170), (-330, 160), (-170, 130))])
    s.paint(heater(1), (190, 200, 222), 60, light=(255, 255, 255), dark=(88, 98, 142), bulge=60, stroke=(50, 5), line=9, relief=1.3)
    s.paint(heater(0.85), (108, 112, 214), away_from(550, -200), dark=(48, 44, 130), bulge=110, stroke=(56, 5), line=8, wash=[([(0, 720), (1100, 640), (1100, 1240), (0, 1240)], (86, 160, 226), 110, 0.8)])
    for sx, x, y, k in ((1, 440, 350, 1.0), (-1, 690, 420, 0.8)):
        s.paint(curve([(x + sx * k * u, y + k * v) for u, v in ((-230, 60), (-220, -10), (-130, -40), (-80, -130), (40, -150), (120, -80), (210, -60), (240, 20), (190, 80), (0, 92), (-160, 90))]), (214, 224, 242), 24, light=(255, 255, 255), dark=(122, 134, 188), bulge=60, stroke=(40, 5), line=7)
    s.paint(dense([(590, 430), (370, 720), (520, 730), (450, 990), (740, 640), (590, 636), (680, 430)], 12), (254, 212, 72), 64, dark=(214, 130, 30), bulge=44, stroke=(40, 5), line=8, relief=1.3)
    for x, y in ((290, 640), (330, 800), (770, 760), (700, 900), (800, 600)):
        s.paint(curve([(x, y - 44), (x + 24, y + 8), (x, y + 32), (x - 24, y + 8)]), (150, 214, 248), 80, dark=(58, 120, 196), bulge=14, stroke=(18, 4), line=5)
    for x, y in ((140, 220), (960, 220), (130, 520), (970, 520), (550, 1090)):
        pearl(s, x, y, 24, (226, 230, 240), (96, 104, 146))
    return finish(s, 320, 26)


def wand_flower():
    s = Fine(520, 1240, seed=14)
    leafy, deep = (112, 186, 92), (44, 112, 66)
    s.paint(dense([(236, 400), (282, 400), (290, 1186), (238, 1190)], 20), (176, 122, 78), 88, dark=(98, 60, 42), bulge=22, stroke=(50, 5), line=7)
    for pts, turn in (([(258, 640), (160, 660), (62, 600), (40, 520), (140, 520), (230, 570)], 40), ([(264, 560), (350, 580), (450, 530), (482, 450), (384, 440), (296, 490)], -40)):
        s.paint(curve(pts), leafy, turn, dark=deep, bulge=34, stroke=(34, 5), line=6)
        s.trace([pts[0], ((pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2 - 6), pts[3]], 4, deep, press=180)
    for i in range(6):
        a = math.radians(60 * i + 8)
        x, y = 260 + 118 * math.cos(a), 230 + 118 * math.sin(a)
        s.paint(blob(x, y, 96, 74, n=16, rot=a, wob=0), (244, 128, 168), away_from(260, 230), dark=(190, 58, 116), bulge=44, stroke=(36, 5), line=6, relief=1.1)
        for turn in (-0.22, 0, 0.22):
            s.trace([(260 + q * math.cos(a + turn), 230 + q * math.sin(a + turn)) for q in (74, 110, 150)], 3, (190, 66, 120), press=150)
    s.paint(blob(260, 230, 66, n=18, wob=0.01), (250, 204, 74), 50, dark=(204, 126, 34), bulge=28, stroke=(20, 4), line=6, relief=1.4)
    return finish(s, 300, 26)


def shoes_rainboots():
    s = Fine(1000, 1040, seed=17)
    sun, deep, sea = (250, 204, 70), (206, 128, 34), (62, 160, 158)
    s.paint(curve([(470, 150), (800, 150), (818, 420), (850, 720), (850, 880), (500, 896), (200, 894), (100, 830), (130, 700), (260, 630), (420, 590), (462, 440)]), sun, 70, dark=deep, bulge=90, stroke=(60, 5), line=9, folds=[(curve([(440, 600), (540, 610), (620, 560)], False), 30, -0.25), (curve([(200, 720), (280, 680), (380, 670)], False), 44, 0.3), ([(560, 230), (570, 500)], 50, 0.2)])
    s.trace(curve([(430, 600), (530, 616), (610, 566)], False), 6, (176, 104, 34), press=180)
    s.paint(dense([(86, 846), (866, 846), (870, 936), (694, 946), (684, 922), (560, 922), (548, 948), (104, 946)], 12), sea, 8, dark=(22, 90, 108), bulge=30, stroke=(44, 5), line=8)
    s.paint(dense([(446, 104), (826, 104), (830, 212), (450, 216)], 12), sea, 84, dark=(22, 90, 108), bulge=36, stroke=(40, 5), line=8)
    return finish(s, 300, 26)



def hat_wizard():
    s = Fine(1100, 1100, seed=9)
    violet, deep, gold, amber = (142, 98, 196), (70, 40, 122), (250, 204, 72), (198, 126, 32)
    s.paint(curve([(70, 900), (220, 820), (540, 785), (860, 815), (1030, 890), (890, 965), (540, 1000), (190, 972)]), violet, 6, dark=deep, bulge=60, stroke=(56, 5), line=8)
    cone = curve([(295, 865), (370, 650), (470, 350), (560, 170), (680, 90), (810, 160), (880, 280), (770, 255), (700, 310), (740, 530), (792, 860), (540, 908)])
    s.paint(cone, violet, away_from(640, -300), dark=deep, bulge=90, stroke=(60, 5), line=8, folds=[(curve([(620, 330), (560, 560), (520, 850)], False), 50, -0.26), (curve([(500, 420), (430, 640), (400, 840)], False), 54, 0.26), (curve([(690, 330), (700, 560), (730, 800)], False), 40, -0.2)])
    for pts in ([(560, 330), (620, 320), (700, 312)], [(570, 380), (610, 366), (650, 368)]):
        s.trace(curve(pts, False), 5, deep, press=180)
    s.paint(curve([(302, 790), (540, 840), (778, 785), (796, 872), (540, 922), (280, 876)]), gold, 8, dark=amber, bulge=34, stroke=(36, 5), line=7)
    for x, y, r, rot in ((520, 500, 74, -80), (650, 690, 76, -100), (440, 710, 58, -60), (670, 200, 50, -90), (190, 900, 42, -90), (900, 895, 44, -70), (600, 955, 34, -90)):
        s.paint(dense(star(x, y, r, rot), 8), gold, 50, dark=amber, bulge=16, stroke=(20, 4), line=5, relief=1.2)
    return finish(s, 300, 26)


def hat_helmet():
    """Real glass, so the hero's face shows"""
    s = Fine(1300, 1240, seed=77)
    box = lambda w, h, p: [(650 + w * math.copysign(abs(math.cos(a)) ** p, math.cos(a)), 650 + h * math.copysign(abs(math.sin(a)) ** p, math.sin(a))) for a in np.linspace(0, 2 * math.pi, 100, endpoint=False)]
    white, grey, blue = (232, 235, 241), (138, 148, 176), (74, 142, 212)
    for sx in (-1, 1):
        s.paint(curve([(650 + sx * x, y) for x, y in ((520, 520), (600, 530), (622, 620), (600, 730), (520, 740))]), (190, 198, 214), 84, dark=(104, 114, 146), bulge=30, stroke=(34, 5), line=8)
    window, glass = box(424, 318, 0.62), box(384, 278, 0.62)
    s.paint([(650 + x, 610 + y) for x, y in ring(556, 90, 0.98)], white, away_from(650, 610, 90), holes=[window], light=(255, 255, 255), dark=grey, bulge=150, stroke=(64, 5), line=8, lit=0.12)
    s.paint(glass, (120, 180, 232), 58, line=0, solid=0.16, relief=0.4)
    s.paint(window, blue, away_from(650, 650, 90), holes=[glass], dark=(34, 74, 140), bulge=26, stroke=(36, 4), line=7, relief=1.2)
    s.line(curve([(340, 560), (370, 470), (450, 420)], False), (255, 255, 255), 22, 1, 1, press=190)
    s.line(curve([(850, 420), (900, 436)], False), (255, 255, 255), 16, 1, 1, press=170)
    return finish(s, 340, 26)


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
    **{f"gear/{f.__name__}": f for f in (hat_wizard, hat_helmet, glasses_heart, glasses_round, glasses_star, glasses_cat, glasses_aviator, glasses_pixel, glasses_sun_shades, glasses_crystal_visor, makeup_rainbow, makeup_blush, makeup_stars, makeup_butterfly, makeup_whiskers, makeup_glitter, makeup_cloud_stamps, makeup_pearl_freckles, cape_hero, cape_fairy, cape_leaf_cloak, hair_pigtails, hair_braids, hair_spacebuns, hair_rainbow_bob, hair_curly_puff, hair_mermaid_wave, hair_ribbon_pony, hair_star_clips, cape_butterfly, cape_nebula_wings, cape_silk_cloak, cape_jetpack, hat_sunhat, hat_shell_tiara, hat_platinum_tiara, wand_coral_wand, wand_honey_scepter, wand_platinum_nova, shield_bamboo_buckler, shield_storm_buckler, wand_flower, shoes_rainboots)},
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

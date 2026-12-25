#!/usr/bin/env python3
"""
Cuts a guest hero out of a photo of a child's paper drawing: hand-traced outline (photo pixels),
white balance, thin white paper rim, 384px tall transparent PNG. The drawing itself is not redrawn.

Run with: uv run --with pillow --with numpy python3 scripts/cutout-photo.py lucy <photo.jpg>

Monsters need no tracing. Draw on plain white paper with a dark outline, photograph it from above
so the paper fills the picture, then:
  uv run --with pillow --with numpy --with scipy python3 scripts/cutout-photo.py monster <id> <photo> [x0,y0,x1,y1]
The four optional numbers (percent of the photo) crop to one drawing when a page has several.
Writes public/assets/pencil/monster-<id>.webp and prints the line for src/game/monsterArt.ts.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

HEIGHT = 384
RIM = 1.6  # photo pixels

# name -> outline, gaps where the table shows through, photo colour that should become paper white
HEROES = {
    "lucy": {
        "outline": [
            # left hair, flower, top of head, right hair
            (120, 206), (119.5, 200), (121, 180), (121, 160), (120, 155), (117, 150), (117, 141), (122, 132),
            (129, 126), (135, 123), (137, 121), (137, 115), (135, 109), (135, 106), (142, 103), (148, 100.5),
            (152, 104), (155, 104), (165, 101), (180, 98.5), (190, 99), (197, 103), (203, 107), (210, 111),
            (213, 117), (215, 122), (219, 130), (223, 140), (225, 148), (230, 155), (235, 164), (236, 168),
            (242, 174), (250, 180), (253, 184), (251, 187), (252, 191), (250, 192), (243, 185), (236, 177),
            (231, 175), (238, 187), (243, 198), (241, 203), (238, 203), (237, 206), (232, 211), (229, 209),
            (226, 203), (223, 190), (221, 192), (214, 186), (207, 178),
            # chin, neck, right arm, shield
            (203, 184), (195, 191), (187, 196), (181, 198), (180, 203), (180, 207), (188, 205), (194, 207),
            (199, 209), (203, 218), (206, 230), (206.5, 245), (206, 252), (218, 241), (224, 234.5), (230, 233),
            (237, 226), (241, 223), (244, 225), (245, 228.5), (239, 234), (248, 234.5), (251, 235), (254, 242),
            (253, 246), (250, 255), (245, 265), (236, 278), (225, 292), (212, 304), (206, 308), (201, 307.5),
            (200, 311), (196, 313),
            # right leg and shoe, skirt hem, left leg and shoe
            (197.5, 330), (199.5, 340), (200, 357), (200.5, 361), (197, 366), (188, 369), (182, 369), (177, 366),
            (175, 360.5), (175, 358), (187.5, 357), (187, 336), (186, 320), (184, 314), (179, 313), (172, 312),
            (162, 319), (160, 320), (158, 337), (155.5, 340), (155, 356), (154, 361), (149, 366), (140, 368),
            (129.5, 365), (128, 362), (131, 355), (140, 352), (145, 352), (146, 340), (149, 337), (148.5, 320),
            (147, 320), (141, 312), (136, 312),
            # staff, cape edge, left shoulder, neck, chin
            (131, 320), (124, 327), (115, 337), (106, 348), (98, 353.5), (95, 357), (90, 357.5), (85.5, 354),
            (86, 348), (91, 340), (95, 329), (100, 313), (105, 304), (112, 286), (115, 274), (119, 264),
            (124, 245), (129, 230), (136, 218), (141, 212), (148, 209), (160, 208), (162, 207), (162, 198),
            (155, 196), (147, 190), (141, 183), (137, 177), (134, 174), (131, 186), (131, 198), (128, 204),
            (125, 205), (123, 207),
        ],
        "gaps": [
            [(124.5, 281), (127, 293), (128.5, 304), (122, 313), (109, 326), (103, 332), (107, 322), (111, 310),
             (115, 300), (119.5, 293)],
        ],
        "white": (222, 221, 212),
    },
}


def monster(name: str, photo: str, crop: str = "0,0,100,100") -> None:
    from scipy import ndimage as nd

    im = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    im = im.crop([round(float(v) / 100 * im.size[i % 2]) for i, v in enumerate(crop.split(","))])
    im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
    px = np.asarray(im, dtype=np.float32) / 255
    h, w = px.shape[:2]

    # Paper colour under uneven light: a smooth surface fitted to whatever looks like bare paper
    yy, xx = np.mgrid[-1:1:h * 1j, -1:1:w * 1j].astype(np.float32)
    basis = np.stack([np.ones_like(xx), xx, yy, xx * yy, xx * xx, yy * yy], -1)
    thin = (slice(None, None, 6), slice(None, None, 6))
    b, p = basis[thin].reshape(-1, 6), px[thin].reshape(-1, 3)
    light = p.min(1)
    keep = light > np.percentile(light, 55)
    for _ in range(8):
        fit = np.linalg.lstsq(b[keep], p[keep], rcond=None)[0]
        off = np.abs(p - b @ fit).max(1)
        keep = off < max(0.03, 2 * np.median(off[keep]))
    paper = np.clip(basis @ fit, 0.05, None)

    # Pencil = differs from the paper. Close small gaps in the outline, then fill what it encloses.
    white = px / paper
    ink = np.abs(nd.gaussian_filter(1 - white, (1.2, 1.2, 0))).max(2) > 0.13
    disk = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r
    gap = max(3, round(max(h, w) * 0.007))
    room = np.pad(ink, gap * 2)
    solid = nd.binary_fill_holes(nd.binary_closing(room, disk(gap)))
    solid = nd.binary_opening(solid, disk(2))[gap * 2:-gap * 2, gap * 2:-gap * 2]
    labels, n = nd.label(solid)
    if not n:
        sys.exit("No drawing found: use plain paper and press harder on the outline")
    sizes = np.bincount(labels.ravel())[1:]
    shape = labels == 1 + sizes.argmax()
    if shape[0].any() or shape[-1].any() or shape[:, 0].any() or shape[:, -1].any():
        print("WARNING: the drawing touches the edge of the photo; crop closer or retake it with paper all round")

    ys, xs = np.nonzero(shape)
    rim = max(4, round((ys.max() - ys.min()) * 0.014))
    pad = rim + 3
    grown = nd.binary_dilation(np.pad(shape, pad), disk(rim))
    art = np.pad(np.clip(white, 0, 1), ((pad, pad), (pad, pad), (0, 0)), constant_values=1)
    inside = nd.gaussian_filter(np.pad(shape, pad).astype(np.float32), 1)[..., None]
    art = art * inside + np.array([0.99, 0.985, 0.97]) * (1 - inside)
    rgba = np.dstack([art, nd.gaussian_filter(grown.astype(np.float32), 1)])
    out = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), "RGBA")
    out = out.crop(out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    foot = 1 - rim / out.height
    out.thumbnail((340, 340), Image.Resampling.LANCZOS)
    r, g, b_, a = out.split()
    rgb = ImageEnhance.Color(Image.merge("RGB", (r, g, b_))).enhance(1.2)
    out = Image.merge("RGBA", (*rgb.split(), a))
    dst = Path(__file__).resolve().parent.parent / "public" / "assets" / "pencil" / f"monster-{name}.webp"
    out.save(dst, quality=88)
    print(f"OK {dst.name}: {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB). Add to MONSTERS in src/game/monsterArt.ts:")
    print(f"  {{ id: '{name}', file: './assets/pencil/monster-{name}.webp', tier: 1, height: 78, foot: {foot:.2f} }},")


def main() -> None:
    if sys.argv[1] == "monster":
        return monster(*sys.argv[2:])
    name, photo = sys.argv[1], sys.argv[2]
    hero = HEROES[name]
    ss = 8  # supersampling for the outline
    im = Image.open(photo).convert("RGB")
    xs, ys = zip(*hero["outline"])
    pad = RIM * 2
    box = (min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)
    scale = HEIGHT / (box[3] - box[1])
    size = (round((box[2] - box[0]) * scale), HEIGHT)

    mask = Image.new("L", (round((box[2] - box[0]) * ss), round((box[3] - box[1]) * ss)))
    draw = ImageDraw.Draw(mask)
    local = lambda pts: [((x - box[0]) * ss, (y - box[1]) * ss) for x, y in pts]
    draw.polygon(local(hero["outline"]), fill=255)
    for gap in hero["gaps"]:
        draw.polygon(local(gap), fill=0)
    # Round the traced corners, then grow the same shape for the paper rim
    mask = mask.filter(ImageFilter.GaussianBlur(ss * 0.7)).point(lambda v: 255 if v > 127 else 0)
    rim = mask.filter(ImageFilter.GaussianBlur(ss * RIM)).point(lambda v: 255 if v > 14 else 0)
    ink = np.array(mask.resize(size, Image.Resampling.LANCZOS), dtype=np.float32)[..., None] / 255
    alpha = rim.resize(size, Image.Resampling.LANCZOS)

    art = im.resize(size, Image.Resampling.LANCZOS, box=box)
    art = art.filter(ImageFilter.UnsharpMask(radius=2.2, percent=90, threshold=2))
    art = ImageEnhance.Color(art).enhance(1.2)  # the photo's grey light dulls the pencils
    rgb = np.clip(np.array(art, dtype=np.float32) / np.array(hero["white"], dtype=np.float32), 0, 1)
    rgb = rgb * ink + np.array([0.99, 0.985, 0.97]) * (1 - ink)

    out = Image.fromarray((rgb * 255).astype(np.uint8)).convert("RGBA")
    out.putalpha(alpha)
    dst = Path(__file__).resolve().parent.parent / "public" / "assets" / "art" / f"hero-{name}.png"
    out.save(dst, optimize=True)
    print(f"OK {dst.name}: {size[0]}x{size[1]} ({dst.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()

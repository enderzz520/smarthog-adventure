#!/usr/bin/env python3
"""
Cuts a guest hero out of a photo of a child's paper drawing: hand-traced outline (photo pixels),
white balance, thin white paper rim, 384px tall transparent PNG. The drawing itself is not redrawn.

Run with: uv run --with pillow --with numpy python3 scripts/cutout-photo.py lucy <photo.jpg>
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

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


def main() -> None:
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

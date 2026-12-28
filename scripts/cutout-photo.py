#!/usr/bin/env python3
"""
Cuts a guest hero out of a photo of a child's paper drawing: hand-traced outline (photo pixels),
white balance, thin white paper rim, 384px tall transparent PNG. The drawing itself is not redrawn.

Run with: uv run --with pillow --with numpy python3 scripts/cutout-photo.py lucy <photo.jpg>

Monsters need no tracing. Draw on plain white paper with a dark outline, photograph it from above
so the paper fills the picture, then:
  uv run --with pillow --with numpy --with scipy python3 scripts/cutout-photo.py monster <id> <photo> [x0,y0,x1,y1]
The four optional numbers (percent of the photo) crop to one drawing when a page has several.
Already cut out with scissors? Lay it on something plain and grey and put `cut` in place of `monster`:
  uv run --with pillow --with numpy --with scipy python3 scripts/cutout-photo.py cut <id> <photo> [trim]
It keeps the paper just as it was cut and drops the table, its shadows and a hand at the edge of the photo.
Add `trim` when wide strips of blank paper were left round the drawing.
Both write public/assets/pencil/monster-<id>.webp and print the line for src/game/monsterArt.ts.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

HEIGHT = 384
RIM = 1.6  # photo pixels, for a drawing about 270 of them tall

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
    "rook": {
        "outline": [
            # big flame, small flame
            (753.5, 641), (761, 653), (771, 671), (779, 695), (786, 719), (796, 737), (807, 727), (820, 715),
            (829, 724), (836, 738), (839, 760), (839, 795), (838, 832),
            # right ear, cheek, chin
            (862, 834), (880, 838), (902, 844), (921, 857), (934, 871), (932, 885), (920, 910), (907, 936),
            (894, 953), (877, 972), (862, 988), (850, 1007), (840, 1014), (833, 1018),
            # right side, base
            (834.5, 1035), (834.5, 1065), (833, 1090), (833, 1140), (834, 1190), (840, 1195), (846, 1202), (846, 1215),
            (850, 1230), (849, 1265), (847, 1302), (842, 1335), (830, 1355), (810, 1373), (790, 1375), (740, 1370),
            (690, 1363), (652, 1356), (627, 1353), (595, 1354), (565, 1345), (535, 1332), (520, 1322), (493, 1294),
            (470, 1275), (466, 1255), (467, 1230), (470, 1207), (495, 1185), (524, 1164), (528, 1152), (536, 1140),
            (545, 1102), (560, 1067), (575, 1041), (590, 1007), (597, 990),
            # left cheek and ear, back to the flame
            (600, 977), (606, 966), (592, 950), (575, 937), (559, 929), (551, 910), (547, 882), (550, 842),
            (565, 820), (572, 802), (595, 789), (612, 783), (627, 785), (641, 794), (648, 798), (666, 794),
            (668, 780), (675, 762), (677, 742), (687, 720), (705, 691), (727, 662),
        ],
        "gaps": [],
        "white": (210, 202, 186),
        "rim": 4.3,
        "turn": 8,  # degrees anticlockwise: the drawing lay crooked in the photo
    },
}


def monster(name: str, photo: str, crop: str = "0,0,100,100", cut: bool = False, trim: bool = False) -> None:
    from scipy import ndimage as nd

    im = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    im = im.crop([round(float(v) / 100 * im.size[i % 2]) for i, v in enumerate(crop.split(","))])
    im.thumbnail((2000, 2000) if cut else (1400, 1400), Image.Resampling.LANCZOS)
    px = np.asarray(im, dtype=np.float32) / 255
    h, w = px.shape[:2]

    def from_edge(mask):
        """The parts of a mask that run out of the picture"""
        parts, _ = nd.label(mask)
        edge = np.concatenate([parts[0], parts[-1], parts[:, 0], parts[:, -1]])
        return np.isin(parts, edge[edge > 0])

    # Paper colour under uneven light: a smooth surface fitted to whatever looks like bare paper
    yy, xx = np.mgrid[-1:1:h * 1j, -1:1:w * 1j].astype(np.float32)
    basis = np.stack([np.ones_like(xx), xx, yy, xx * yy, xx * xx, yy * yy], -1)
    thin = (slice(None, None, 6), slice(None, None, 6))
    b, p = basis[thin].reshape(-1, 6), px[thin].reshape(-1, 3)
    light = p.min(1)
    if cut:
        # White shows between the strokes and along the cut: the brightest uncoloured spots close to colour
        grey = px.mean(2)
        rough = np.sqrt(np.maximum(nd.uniform_filter(grey ** 2, 9) - nd.uniform_filter(grey, 9) ** 2, 0))
        calm = nd.gaussian_filter(px, (1, 1, 0))
        sat = calm.max(2) - calm.min(2)
        # A hand in the picture: smooth, skin-coloured and coming in from the edge
        r_, g_, b_ = np.moveaxis(calm, 2, 0)
        skin = nd.binary_opening((r_ > g_) & (g_ > b_ * 0.95) & (sat > 0.13) & (sat < 0.5) & (rough < 0.05), np.ones((7, 7)))
        hand = nd.binary_dilation(from_edge(skin), np.ones((5, 5)))
        spots = nd.binary_dilation(sat > 0.25, np.ones((9, 9))) & (sat < 0.12) & ~hand
        best = nd.maximum_filter(np.where(spots, grey, 0), 41)
        keep = (spots & (grey >= best - 0.01) & (grey > 0.6)).ravel()
        # One tint for the light, and a flat slope for its strength
        b, p = basis.reshape(-1, 6)[keep, :3], calm.reshape(-1, 3)[keep]
        tint = np.median(p / p.mean(1, keepdims=True), axis=0)
        p, keep = p.mean(1), np.ones(len(b), bool)
        for _ in range(12):  # shaded spots fall out; the whitest stay
            fit = np.linalg.lstsq(b[keep], p[keep], rcond=None)[0]
            keep &= p - b @ fit > -0.012
        paper = np.clip((basis[..., :3] @ fit)[..., None] * tint, 0.05, None)
    else:
        keep = light > np.percentile(light, 55)
        for _ in range(8):
            fit = np.linalg.lstsq(b[keep], p[keep], rcond=None)[0]
            off = np.abs(p - b @ fit).max(1)
            keep = off < max(0.03, 2 * np.median(off[keep]))
        paper = np.clip(basis @ fit, 0.05, None)

    # Pencil = differs from the paper. Close small gaps in the outline, then fill what it encloses.
    white = px / paper
    disk = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r
    soft = nd.gaussian_filter(white, (1.2, 1.2, 0))
    if cut:
        # First the cut paper: flood from what is surely table and surely drawing, and let them meet at the edges
        tone, hue = soft.mean(2), soft.max(2) - soft.min(2)
        cool = nd.binary_opening((hue > 0.09) & (tone > 0.68) & (soft[..., 0] < soft[..., 2]), disk(1))  # pale blue or purple is never a shadow
        drawn = ((hue > 0.2) | cool | (tone < 0.35)) & ~hand
        around = from_edge(drawn) | hand  # the desk beyond the mat, a hand
        table = (hue < 0.075) & (tone > 0.4) & (tone < 0.82) & (rough > 0.015) & (rough < 0.1)
        table = nd.binary_opening(table, disk(4))
        parts, _ = nd.label(table)
        table &= np.bincount(parts.ravel())[parts] > 1500
        sure = np.zeros((h, w), np.int8)
        sure[drawn | (tone > 0.94)] = 1
        sure[table | around] = 2
        slope = np.sqrt(sum(nd.gaussian_gradient_magnitude(white[..., c], 1.5) ** 2 for c in range(3)))
        sheet = nd.watershed_ift((np.clip(slope * 4, 0, 1) * 255).astype(np.uint8), sure) == 1
        sheet = nd.binary_opening(sheet, disk(2))
        ink = sheet
        if trim:
            # Only colour, black and pencil lines stay, and white they surround. The paper's own edge
            # and folds are a little grey too, hence `inner`.
            inner = nd.binary_erosion(sheet, disk(5))
            line = nd.grey_closing(tone, footprint=disk(12)) - tone > 0.12
            ink = sheet & ((hue > 0.08) | (tone < 0.6) | (inner & line))
            parts, _ = nd.label(ink)
            ink &= np.bincount(parts.ravel())[parts] > 80
            ink = sheet & nd.binary_fill_holes(nd.binary_closing(np.pad(ink, 10), disk(10)))[10:-10, 10:-10]
        gap = 3
    else:
        ink = np.abs(1 - soft).max(2) > 0.13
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
    rim = max(4, round((ys.max() - ys.min()) * (0.011 if cut else 0.014)))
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
    if sys.argv[1] in ("monster", "cut"):
        args = [a for a in sys.argv[2:] if a != "trim"]
        return monster(*args, cut=sys.argv[1] == "cut", trim="trim" in sys.argv)
    name, photo = sys.argv[1], sys.argv[2]
    hero = HEROES[name]
    ss = 8  # supersampling for the outline
    im = Image.open(photo).convert("RGB")
    rim_px, turn = hero.get("rim", RIM), hero.get("turn", 0)
    if turn:
        im = im.rotate(turn, Image.Resampling.BICUBIC)
        cx, cy = im.width / 2, im.height / 2
        c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        hero = {**hero, "outline": [(cx + (x - cx) * c + (y - cy) * s, cy - (x - cx) * s + (y - cy) * c) for x, y in hero["outline"]]}
    xs, ys = zip(*hero["outline"])
    pad = rim_px * 2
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
    rim = mask.filter(ImageFilter.GaussianBlur(ss * rim_px)).point(lambda v: 255 if v > 14 else 0)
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

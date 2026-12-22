#!/usr/bin/env python3
"""
Processes hand-drawn colored-pencil paper-cutout craft assets into public/assets/art/:
- Transparent paper-sticker sprites: border flood-fill + strict pure-blue enclosed
  hole detection + edge-band unmixing/blue despill + soft edge feathering +
  tight crop + Lanczos resize.
- Craft-paper panoramas: Lanczos resize to 1600x900 WebP (quality 84), plus
  horizontally mirrored & cool lavender/sapphire crystal-graded bg-crystal.webp.

Run with: uv run --with pillow --with numpy python3 scripts/process-art.py
"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

RAW_DIR = Path(
    "/Users/zhengzeng/Library/Application Support/orca/agy-sessions/"
    "c09b93142ae317cfe00e02b22503f84d/brain/022e9dec-b4df-4be4-bf39-afdafb474e14"
)
OUT_DIR = Path.cwd() / "public" / "assets" / "art"

SPRITES = [
    ("hero_smarthog_exact_1797899635510.jpg", "hero-smarthog.png", 280),
    ("hero_marble_craft_1797899645328.jpg", "hero-marble.png", 280),
    ("buddy_craft_1797899635993.jpg", "buddy-pebble.png", 200),
    ("monster_t1_craft_1797899638985.jpg", "monster-t1.png", 240),
    ("monster_t2_craft_1797899636526.jpg", "monster-t2.png", 280),
    ("monster_t3_craft_1797899632657.jpg", "monster-t3.png", 360),
    ("boss_king_craft_1797899649443.jpg", "boss-storm-king.png", 380),
]

BACKGROUNDS = [
    ("bg_archipelago_craft_1797899636850.jpg", "bg-archipelago.webp", 1600, 84, None),
    ("bg_volcano_craft_1797899635805.jpg", "bg-volcano.webp", 1600, 84, None),
    ("bg_archipelago_craft_1797899636850.jpg", "bg-crystal.webp", 1600, 84, "crystal_mirror"),
]


def dilate_mask(mask: np.ndarray, radius: int) -> np.ndarray:
    img = Image.fromarray((mask.astype(np.uint8) * 255), mode="L")
    for _ in range(radius):
        img = img.filter(ImageFilter.MaxFilter(3))
    return np.array(img) > 127


def flood_fill_bg(candidate: np.ndarray, extra_seeds: np.ndarray | None = None) -> np.ndarray:
    h, w = candidate.shape
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    def seed(y: int, x: int) -> None:
        if not visited[y, x] and candidate[y, x]:
            visited[y, x] = True
            q.append((y, x))

    for x in range(w):
        seed(0, x)
        seed(h - 1, x)
    for y in range(h):
        seed(y, 0)
        seed(y, w - 1)

    if extra_seeds is not None:
        ys, xs = np.nonzero(extra_seeds & candidate)
        for y, x in zip(ys.tolist(), xs.tolist()):
            seed(y, x)

    while q:
        y, x = q.popleft()
        if y > 0 and not visited[y - 1, x] and candidate[y - 1, x]:
            visited[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and not visited[y + 1, x] and candidate[y + 1, x]:
            visited[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and not visited[y, x - 1] and candidate[y, x - 1]:
            visited[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and not visited[y, x + 1] and candidate[y, x + 1]:
            visited[y, x + 1] = True
            q.append((y, x + 1))

    return visited


def process_sprite(src_path: Path, dst_path: Path, max_dim: int) -> tuple[int, int, int]:
    rgb = np.array(Image.open(src_path).convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]

    # Sample actual corner electric-blue key color (~[0, 0, 0.996])
    corners = np.stack([rgb[4, 4], rgb[4, -5], rgb[-5, 4], rgb[-5, -5]])
    key = np.median(corners, axis=0)

    dist = np.sqrt((r - key[0]) ** 2 + (g - key[1]) ** 2 + (b - key[2]) ** 2)
    blue_excess = b - np.maximum(r, g)

    # Border flood-fill removes pure electric-blue background + JPEG-blended blue-white rim
    bg_candidate = (dist < 0.48) & (blue_excess > 0.22)
    # Strict interior pure-blue seeds catch enclosed holes without touching crayon blues/teals
    strict_holes = (dist < 0.26) & (blue_excess > 0.62)

    bg_mask = flood_fill_bg(bg_candidate, extra_seeds=strict_holes)

    # Soft matte & despill ONLY inside narrow outer edge band around bg_mask
    edge_near = dilate_mask(bg_mask, 3) & ~bg_mask
    edge_wide = dilate_mask(bg_mask, 6) & ~bg_mask

    alpha = np.ones(r.shape, dtype=np.float32)
    alpha[bg_mask] = 0.0

    # Smooth alpha transition on outer paper-cutout edge pixels carrying blue blend
    edge_key = edge_near & (blue_excess > 0.06) & (dist < 0.85)
    t = np.clip((dist - 0.36) / 0.42, 0.0, 1.0)
    alpha = np.where(edge_key, t, alpha)

    # Unmix electric-blue key from semi-transparent outer edge pixels -> crisp white paper rim
    out_rgb = rgb.copy()
    semi = edge_wide & (alpha > 0.01) & (alpha < 0.999)
    for c in range(3):
        unmixed = (out_rgb[..., c] - (1.0 - alpha) * key[c]) / np.maximum(alpha, 0.08)
        out_rgb[..., c] = np.where(semi, np.clip(unmixed, 0.0, 1.0), out_rgb[..., c])

    # Clamp residual blue spill ONLY on the narrow outer 6px edge band
    er, eg, eb = out_rgb[..., 0], out_rgb[..., 1], out_rgb[..., 2]
    spill = np.clip(eb - np.maximum(er, eg), 0.0, 1.0)
    out_rgb[..., 2] = np.where(edge_wide, np.clip(eb - spill * 0.96, 0.0, 1.0), eb)

    # Zero RGB on fully transparent pixels so Lanczos downscaling never bleeds blue
    out_rgb[alpha < 0.02] = 0.0
    alpha[alpha < 0.02] = 0.0

    # Subtle 1px anti-aliased feather on boundary alpha before downscaling
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8), mode="L")
    feathered = np.array(alpha_img.filter(ImageFilter.GaussianBlur(radius=0.7)), dtype=np.float32) / 255.0
    alpha = np.where(edge_near | bg_mask, np.minimum(alpha, feathered), alpha)

    rgba = np.dstack([(out_rgb * 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])
    im = Image.fromarray(rgba, mode="RGBA")

    # Tight bounding-box crop on visible pixels
    mask_vis = np.array(im.getchannel("A")) > 12
    ys, xs = np.nonzero(mask_vis)
    pad = 8
    y0, y1 = max(0, int(ys.min()) - pad), min(im.height, int(ys.max()) + 1 + pad)
    x0, x1 = max(0, int(xs.min()) - pad), min(im.width, int(xs.max()) + 1 + pad)
    im = im.crop((x0, y0, x1, y1))

    # Crisp Lanczos resize preserving aspect ratio
    scale = min(1.0, max_dim / max(im.width, im.height))
    new_w = max(1, round(im.width * scale))
    new_h = max(1, round(im.height * scale))
    im = im.resize((new_w, new_h), Image.Resampling.LANCZOS)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst_path, format="PNG", optimize=True)
    return new_w, new_h, dst_path.stat().st_size


def grade_crystal_mirror(im: Image.Image) -> Image.Image:
    im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    arr = np.array(im, dtype=np.float32) / 255.0
    h, _, _ = arr.shape
    y_grad = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    # Upper sky: cool lavender-crystal tint; lower ocean/islands: crisp sparkling sapphire tint
    sky_w = np.clip(1.0 - y_grad * 1.65, 0.0, 1.0)
    sea_w = 1.0 - sky_w

    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    r_out = r * (0.97 + 0.05 * sky_w[..., 0]) + 0.035 * sky_w[..., 0] - 0.03 * sea_w[..., 0]
    g_out = g * (0.95 + 0.02 * sea_w[..., 0]) - 0.015 * sky_w[..., 0] + 0.01 * sea_w[..., 0]
    b_out = b * 1.06 + 0.055 * sky_w[..., 0] + 0.04 * sea_w[..., 0]

    graded = np.stack([r_out, g_out, b_out], axis=-1)
    # Gentle dreamy crystal contrast pop while preserving hand-drawn craft paper texture
    graded = np.clip((graded - 0.5) * 1.05 + 0.505, 0.0, 1.0)
    return Image.fromarray((graded * 255).astype(np.uint8), mode="RGB")


def process_bg(
    src_path: Path, dst_path: Path, target_w: int, quality: int, variant: str | None
) -> tuple[int, int, int]:
    im = Image.open(src_path).convert("RGB")
    if variant == "crystal_mirror":
        im = grade_crystal_mirror(im)
    target_h = round(im.height * (target_w / im.width))
    im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst_path, format="WEBP", quality=quality, method=6)
    return target_w, target_h, dst_path.stat().st_size


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for raw_name, out_name, max_dim in SPRITES:
        w, h, size = process_sprite(RAW_DIR / raw_name, OUT_DIR / out_name, max_dim)
        print(f"OK {out_name}: {w}x{h} ({size / 1024:.1f} KB)")

    for raw_bg, out_bg, w_bg, q_bg, variant in BACKGROUNDS:
        w, h, size = process_bg(RAW_DIR / raw_bg, OUT_DIR / out_bg, w_bg, q_bg, variant)
        print(f"OK {out_bg}: {w}x{h} ({size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()

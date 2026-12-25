"""Fine coloured-pencil backgrounds: prompts for the picture tool, then sizing for the game.

  python3 scripts/bg-art.py prompt grove land|props           print the prompt for one picture
  python3 scripts/bg-art.py finish grove <png>                crop, resize, save bg-grove.webp (<= 300 KB)
  python3 scripts/bg-art.py keep grove <webp>                 use the picture byte for byte, with its AI marks (<= 1.5 MB)
  python3 scripts/bg-art.py props grove <png>                 cut a 3-item sheet into prop-1..3.webp
  python3 scripts/bg-art.py cards                             small copies for the island cards: bg/card-6..9.webp (<= 60 KB each)
  python3 scripts/bg-art.py homes                             small copies for the pet pages: bg/home-*.webp (<= 150 KB each)
  python3 scripts/bg-art.py sheet <out.png> <img> <img> ...   pictures side by side for checking

Needs pillow, numpy, scipy (props only). The reference is a PNG copy of bg-archipelago.webp.
After `finish` or `keep`, measure the horizon and enter it in BACKDROPS (src/biomes.ts). One wide picture serves both ways up.
"""
import io
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public/assets/art"
WORK = "/tmp/bgart"
MAX_BYTES = 300_000
KEEP_MAX_BYTES = 1_500_000
CARD_MAX_BYTES = 60_000
CARDS = {6: "grove", 7: "reef", 8: "market", 9: "ruins"}  # island: its picture
HOMES = ("meadow", "volcano")
HOME_MAX_BYTES = 150_000
SIZE = (1600, 900)

TOOL = f"Use your image generation tool exactly once, with {WORK}/ref/archipelago.png as the only reference image, wide 16:9. Do not write code, do not make several versions, do not retry. Prompt:"

# Agreed wording: never change it for one picture only, or that picture falls out of the book
STYLE = """STYLE, identical to the reference picture: a simple, cheerful children's picture-book drawing made by hand with coloured pencils. Shapes are simple and rounded with few details, like the palms, bushes and rocks in the reference. Every object has a clear hand-drawn dark-brown pencil outline, slightly wobbly, about as thick as the outlines of the palms in the reference. Colours are bright, clean and saturated, coloured in with loose, clearly visible diagonal pencil strokes in two or three tones, with the paper grain showing through; sky and ground are fully covered with pencil colour. Leaves are drawn as one simple bumpy outline filled with green hatching, and ground as broad horizontal pencil strokes. A few near objects are paper cut-outs with a white paper edge and a small soft shadow; clouds are plain white cut paper. LAYOUT, identical to the reference picture: the straight level horizon stays exactly where the sea meets the sky in the reference, at 42% of the page height from the top, so the ground fills the rest."""

GONE = "The palms, lighthouse, volcano, boats, sand, waterfall and sparkles are gone."

# Upright screens keep only the two sides of the picture, so wide things there would meet in the middle.
# The last sentence came after the woodland picture was drawn.
PLACEMENT = """PLACEMENT, more important than the reference picture: everything taller than the horizon stays inside the outer 15% of the page width at the left and at the right, and may touch the page edge. Tall things are slim and small, each at most 13% of the page width. Small things on the ground stay inside the outer 18%. Across the whole middle 70% of the page there is only open sky, the low far horizon and empty ground, down to the bottom edge. The ground or sea begins exactly at 42% of the page height from the top: far things stand on that line and rise above it by at most 5% of the page height, and nothing but ground or sea lies below it in the middle."""

# scene, then its three roadside things
SCENES = {
    "meadow": (
        "from a tropical sea to a flower meadow with a windmill. The sea becomes a flat meadow of bright fresh green grass that reaches to the horizon, with low simple green hills behind. The sky stays bright blue. The islands at the left and right become flowery banks: at the right a white windmill with a red cap on a small green hill, at the left one round tree and a yellow hay stack, and on both sides a short wooden fence with simple red poppies, white daisies, blue cornflowers and a few sunflowers. " + GONE,
        "a clump of three sunflowers; a short piece of wooden fence with red poppies and white daisies; a round yellow hay bale",
    ),
    "grove": (
        "from a tropical sea to an old oak woodland. The sea becomes a flat clearing of bright fresh green grass that reaches to the horizon, and all along the horizon, also in the centre, runs a low band of small simple blue-green distant trees. The sky stays bright blue. The islands at the left and right become narrow woodland edges: one slim friendly oak tree with a brown trunk and a small round bumpy crown at each side, one smaller tree close behind it, one trunk with a small round wooden door, red mushrooms with white spots, a few ferns, a log, and two small yellow lanterns hanging from branches. " + GONE,
        "a group of three red mushrooms with white spots; a mossy tree stump with a tiny round wooden door; a small round oak tree with a yellow lantern",
    ),
    "crystal": (
        "from a tropical sea to the inside of a big ice cave. The sea becomes a flat floor of pale blue ice that reaches to the horizon, where the wide cave mouth opens to a soft pink and lilac morning sky. A thin arch of light blue ice with short icicles runs along the very top edge and down both side edges, and never hangs into the middle. The islands at the left and right become banks of rounded white snow with slim simple pointed crystals in turquoise, lilac and rose. The clouds and the sun are gone. " + GONE,
        "a cluster of three tall pointed crystals in turquoise and lilac; a rounded snow drift with small rose crystals; a block of light blue ice with icicles",
    ),
    "circuit": (
        "from a tropical sea to a friendly town of machines. The sea becomes a flat square of pale lilac paving that reaches to the horizon, with a low row of small simple blue-violet roofs and cog wheels far away. The sky becomes soft violet at the top and warm peach at the horizon. The islands at the left and right become slim rounded copper and teal workshop towers with cog wheels, pipes, round windows glowing yellow, and lamp posts shaped like small trees with round light bulbs; little chimneys puff white cut-paper steam. " + GONE,
        "a lamp post shaped like a small tree with round yellow light bulbs; two copper cog wheels leaning on a short pipe; a small teal boiler with a round window glowing yellow",
    ),
    "reef": (
        "from palm islands to a coral beach at low tide. The front half of the sea becomes flat pale yellow sand; a band of turquoise sea stays behind it up to the horizon. The sky stays bright blue. The islands at the left and right become groups of slim simple branching corals in pink, orange and purple, round sponges, giant shells, starfish and green sea grass standing on the sand and in small turquoise pools. The palms, lighthouse, volcano, boats, cliffs, waterfall and sparkles are gone.",
        "a big pink branching coral on a small rock; an open giant shell with a pearl; a purple fan coral with an orange starfish",
    ),
    "ruins": (
        "from a tropical sea to ancient sunny ruins. The sea becomes a flat field of pale golden dry grass that reaches to the horizon, with a small far stepped temple and low hills behind. The sky is light blue at the top and warm yellow at the horizon. The islands at the left and right become groups of slim honey-coloured stone columns, some broken, one stone arch, a few steps with simple carved suns and spirals, green vines with small flowers, and two big orange clay pots. " + GONE,
        "a broken honey-coloured stone column with green vines; a big orange clay pot with a spiral; a square stone block with a carved sun",
    ),
    "market": (
        "from a tropical sea to a cheerful market square. The sea becomes a flat square of pale warm paving stones that reaches to the horizon, with a low row of small simple pastel houses far away. The sky stays bright blue. The islands at the left and right become small narrow wooden market stalls with striped awnings in red, yellow and teal, baskets of apples, oranges, bread and flowers, a barrel and crates, with strings of coloured flags hanging only at the upper left and upper right. " + GONE,
        "a small wooden market stall with a red and white striped awning and fruit baskets; a wooden barrel full of red apples; a small flower cart with tulips",
    ),
}


def prompt(biome, kind):
    scene, props = SCENES[biome]
    if kind == "props":
        return f"{TOOL} Three separate things side by side on a plain pure white page with wide empty gaps, nothing touching, nothing cut off, no ground, no sky, no shadow: {props}. Drawn exactly like the palms and bushes in the reference picture, without a white paper edge.\n\n{STYLE.split(' LAYOUT,')[0]}\n\nSave the picture as {WORK}/out/{biome}-props.png and answer with only the path."
    return f"{TOOL} Keep this drawing's style, paper and pencil strokes, and change only the place: {scene} The horizon is at 42% of the picture height from the top. No people, no animals, no writing.\n\n{STYLE}\n\n{PLACEMENT}\n\nSave the picture as {WORK}/out/{biome}-land.png and answer with only the path."


def save_webp(img, path, max_bytes=MAX_BYTES, **extra):
    path.parent.mkdir(parents=True, exist_ok=True)
    for quality in range(88, 40, -4):
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=quality, method=6, **extra)
        if buf.tell() <= max_bytes:
            break
    path.write_bytes(buf.getvalue())
    print(f"{path}  {img.size[0]}x{img.size[1]}  {buf.tell() // 1000} KB  q{quality}")


def finish(biome, src):
    w, h = SIZE
    img = Image.open(src).convert("RGB")
    s = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    save_webp(img.crop((x, y, x + w, y + h)), OUT / f"bg-{biome}.webp")


def keep(biome, src):
    # Muse pictures: the embedded origin data must stay, so nothing is resized or saved again
    data = Path(src).read_bytes()
    img = Image.open(io.BytesIO(data))
    w, h = img.size
    assert biome in SCENES, f"unknown place {biome}"
    assert img.format == "WEBP", f"{img.format}, the game needs the original webp"
    assert w >= SIZE[0] and h >= SIZE[1] and abs(w / h - 16 / 9) < 0.02, f"{w}x{h}, need 16:9 and at least 1600x900"
    assert len(data) <= KEEP_MAX_BYTES, f"{len(data) // 1000} KB is over the limit"
    path = OUT / f"bg-{biome}.webp"
    path.write_bytes(data)
    print(f"{path}  {w}x{h}  {len(data) // 1000} KB  origin data: {'yes' if b'C2PA' in data else 'NO'}")


def cards():
    for age, biome in CARDS.items():
        img = Image.open(OUT / f"bg-{biome}.webp")
        # The note that says the picture is AI-made goes along
        save_webp(img.convert("RGB").resize((640, 360), Image.LANCZOS), OUT / f"bg/card-{age}.webp", CARD_MAX_BYTES, xmp=img.info.get("xmp", b""))


def homes():
    for biome in HOMES:
        img = Image.open(OUT / f"bg-{biome}.webp")
        save_webp(img.convert("RGB").resize((1120, 630), Image.LANCZOS), OUT / f"bg/home-{biome}.webp", HOME_MAX_BYTES, xmp=img.info.get("xmp", b""))


def cut_props(biome, src):
    import numpy as np
    from scipy import ndimage as nd

    rgb = np.asarray(Image.open(src).convert("RGB")).astype(float)
    ink = rgb.min(axis=2) < 238
    # Paper = the white that reaches the picture edge; white inside an object stays
    solid = nd.binary_closing(np.pad(ink, 6), iterations=3)[6:-6, 6:-6] | ink
    lab, _ = nd.label(~solid)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    solid = ~np.isin(lab, edge[edge > 0])
    lab, n = nd.label(nd.binary_dilation(solid, iterations=8))
    sizes = nd.sum(solid, lab, range(1, n + 1))
    keep = sorted(np.argsort(sizes)[-3:] + 1, key=lambda i: nd.center_of_mass(lab == i)[1])
    assert len(keep) == 3, f"found {n} objects, need 3"
    for k, i in enumerate(keep, 1):
        mask = nd.gaussian_filter((solid & (lab == i)).astype(float), 0.8)
        cut = Image.fromarray(np.dstack([rgb, mask * 255]).astype("uint8"))
        cut = cut.crop(cut.getchannel("A").getbbox())
        cut.thumbnail((360, 360), Image.LANCZOS)
        save_webp(cut, OUT / f"bg/prop-{biome}-{k}.webp")


def sheet(out, files):
    H = 450
    ims = [Image.open(f).convert("RGB") for f in files]
    ims = [i.resize((round(i.width * H / i.height), H), Image.LANCZOS) for i in ims]
    page = Image.new("RGB", (sum(i.width + 16 for i in ims) - 16, H), "white")
    x = 0
    for i in ims:
        page.paste(i, (x, 0))
        x += i.width + 16
    page.save(out)
    print(out, page.size)


if __name__ == "__main__":
    cmd, *a = sys.argv[1:] or ["help"]
    if cmd == "prompt":
        print(prompt(*a))
    elif cmd == "finish":
        finish(*a)
    elif cmd == "keep":
        keep(*a)
    elif cmd == "props":
        cut_props(*a)
    elif cmd == "cards":
        cards()
    elif cmd == "homes":
        homes()
    elif cmd == "sheet":
        sheet(a[0], a[1:])
    else:
        print(__doc__)

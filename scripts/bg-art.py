"""Fine coloured-pencil backgrounds: prompts for the picture tool, then sizing for the game.

  python3 scripts/bg-art.py prompt grove land|tall|props      print the prompt for one picture
  python3 scripts/bg-art.py finish grove land|tall <png>      crop, resize, save webp (<= 300 KB)
  python3 scripts/bg-art.py props grove <png>                 cut a 3-item sheet into prop-1..3.webp
  python3 scripts/bg-art.py sheet <out.png> <img> <img> ...   pictures side by side for checking

Needs pillow, numpy, scipy (props only). References must be PNG copies of bg-archipelago and bg-volcano.
"""
import io
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public/assets/art/bg"
WORK = "/tmp/bgart"
MAX_BYTES = 300_000
# width, height, horizon (share of the height). The runner's horizon is 34% on a landscape iPad, 24% upright.
SIZES = {"land": (1600, 900, 0.36), "tall": (1000, 1400, 0.26)}

STYLE = f"""Use your image generation tool exactly once, with {WORK}/ref/archipelago.png and {WORK}/ref/volcano.png as style reference images. Do not write code, do not make several versions, do not retry.

The new picture must look like another page of the same picture book, by the same hand as the references: fine coloured-pencil drawing on softly textured cream paper; many thin layered pencil strokes blended over each other, visible diagonal hatching; thin dark-brown outlines of delicate weight; warm natural colours; a few near objects are paper cut-outs with a narrow white paper edge and a small soft shadow. NOT thick black crayon lines, NOT flat vector art, NOT 3D, NOT watercolour, NOT photo. No people, no animals, no faces, no text, no letters, no logos, no frame or border.
"""

SCENE_RULES = """
It is the background of a children's running game. The game draws a road on top, from the bottom centre to a vanishing point at the centre of the horizon. So:
- Draw NO road, path, bridge, stream or river leading into the distance.
- The horizon line is straight, level and clearly visible in the centre, at {pct}% of the picture height from the top.
- Keep the middle third calm and low in contrast from the horizon to the bottom edge: only soft pencil texture. Interesting things stand at the left and right sides, large near the bottom and smaller toward the horizon.
- The outermost 8% at the sides may be cropped, so nothing important there. Paint right to the edges.
"""

SHAPE = {
    "land": "Wide 16:9 landscape picture.",
    "tall": f"Upright 3:4 portrait picture. The same place as {WORK}/ref/{{biome}}.png (third reference): same objects, colours and light, rearranged for a tall page, with much more ground below the horizon.",
}

# scene, then the three roadside things
SCENES = {
    "meadow": (
        "a sunny FLOWER MEADOW with a WINDMILL. Rolling pale green hills at the horizon; a white and red wooden windmill on a low hill at the right; at the left a round tree and a small hay stack; at both sides thick patches of poppies, daisies, cornflowers and sunflowers behind a short wooden fence. Open light green grass in the middle. Light blue sky, white cut-paper clouds, a small sun.",
        "a clump of tall sunflowers; a short piece of wooden fence with poppies and daisies; a round hay bale with a small pinwheel stuck in it",
    ),
    "crystal": (
        "inside a huge ICE AND CRYSTAL CAVE. An arch of pale blue ice frames the top and both sides, with icicles hanging; the cave opens in the centre to a soft pink and lilac dawn sky above a level frozen lake horizon. At the sides large clusters of faceted crystals in turquoise, lilac and rose, and rounded snow drifts. The floor is smooth pale blue ice with a few faint hatching lines.",
        "a cluster of three tall turquoise and lilac crystals; a rounded snow drift with small rose crystals; a frosted ice arch stump with icicles",
    ),
    "circuit": (
        "a friendly MACHINE TOWN of a tinkerer. At both sides rounded copper and teal workshop towers with big cogwheels, pipes, round windows glowing warm yellow, coiled wires and light bulbs shaped like tree crowns; small chimneys puff cut-paper steam. Far low roofs with cogs at the horizon. The ground is pale lilac-grey stone plates with very faint joints. Soft violet to peach evening sky.",
        "a lamp post shaped like a tree with round light bulbs; a stack of two copper cogwheels with a pipe; a small teal boiler with a round gauge without numbers and a steam puff",
    ),
    "reef": (
        "a CORAL BEACH at low tide. Turquoise sea with a level horizon; wide pale sand from the sea to the bottom edge. At both sides big branching corals in coral-pink, orange and purple, fan corals, sea sponges and giant shells stand on the sand and in shallow pools, with starfish and sea grass. No palm trees, no lighthouse, no volcano. Bright aqua sky with cut-paper clouds.",
        "a large pink branching coral on a small rock; an open giant shell with a pearl on sand; a purple fan coral with an orange starfish",
    ),
    "ruins": (
        "ancient overgrown RUINS in warm afternoon light. At both sides tall honey-coloured stone columns, some broken, a stone arch, carved steps with simple sun and spiral patterns, wrapped in green vines with small flowers; large clay pots. Far low stepped temple and soft hills at the horizon. The ground is pale dry grass and sand with a few flat stones near the sides. Golden to light blue sky with cut-paper clouds.",
        "a broken stone column wrapped in vines; a large painted clay pot with a spiral pattern; a carved stone block with a sun pattern and grass at its foot",
    ),
    "market": (
        "a cheerful open-air MARKET SQUARE. At both sides wooden stalls with striped awnings in red, yellow and teal, baskets of fruit, vegetables, bread and flowers, barrels and crates; strings of coloured bunting hang from the stalls across the upper corners only. Small gabled houses in pastel colours far away at the horizon. The ground is pale cobblestone with very faint joints. Clear light blue morning sky with cut-paper clouds.",
        "a small market stall with a red striped awning and fruit baskets; a wooden barrel full of apples with a crate; a flower cart with tulips",
    ),
    "grove": (
        "an enchanted old WOODLAND, clearly not a tropical island. At both sides big old oaks with thick trunks and round leafy crowns, a hollow trunk with a small round door, red spotted mushrooms and ferns at their feet, a mossy log, a few warm glowing lanterns in the branches. In the centre the horizon is open with a low band of pale blue-green far tree tops. Fresh green moss and grass with tiny flowers near the sides. Pale mint to light blue morning sky with light rays and two or three cut-paper clouds.",
        "a group of three red spotted mushrooms with ferns; a mossy tree stump with a tiny round door; a small round oak with a hanging lantern",
    ),
}


def prompt(biome, kind):
    scene, props = SCENES[biome]
    if kind == "props":
        return (
            STYLE
            + f"\nDraw three separate roadside objects from the scene in {WORK}/ref/{biome}.png (third reference), same colours and light, side by side in one row on a completely plain pure white background, wide empty gaps between them, nothing touching, nothing cut off, no ground, no shadow on the background, no white paper edge: {props}. Each stands upright on its own base and is seen slightly from above.\nSave the picture as {WORK}/out/{biome}-props.png and answer with only the path."
        )
    pct = round(SIZES[kind][2] * 100)
    return (
        STYLE
        + SCENE_RULES.format(pct=pct)
        + f"\n{SHAPE[kind].format(biome=biome)} Scene: {scene}\nSave the picture as {WORK}/out/{biome}-{kind}.png and answer with only the path."
    )


def save_webp(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    for quality in range(88, 40, -4):
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=quality, method=6)
        if buf.tell() <= MAX_BYTES:
            break
    path.write_bytes(buf.getvalue())
    print(f"{path}  {img.size[0]}x{img.size[1]}  {buf.tell() // 1000} KB  q{quality}")


def finish(biome, kind, src):
    w, h, _ = SIZES[kind]
    img = Image.open(src).convert("RGB")
    s = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    save_webp(img.crop((x, y, x + w, y + h)), OUT / f"{biome}-{kind}.webp")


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
        save_webp(cut, OUT / f"{biome}-prop-{k}.webp")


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
    elif cmd == "props":
        cut_props(*a)
    elif cmd == "sheet":
        sheet(a[0], a[1:])
    else:
        print(__doc__)

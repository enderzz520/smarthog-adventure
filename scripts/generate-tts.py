#!/usr/bin/env python3
"""
Generates offline human-like neural MP3 voice clips for every question in
questions/{4,6,7,8,9,10}.json plus bonus packs (questions/bonus-*.json) using
Edge Neural TTS -> public/audio/tts/{age}/{topicId}.mp3.

Islands 6-10 also get a clip for every version with other numbers ({topicId}.v1.mp3, .v2) and for both
orders of the options ({topicId}.s.mp3 = sides swapped), named like voiceClip() in src/game/adaptive.ts.
Run scripts/build-islands.mjs first: the versions are read from src/data/islands.

Tracks spoken-text SHA1 hashes in public/audio/tts/.hashes.json so future runs
automatically regenerate any clip whose prompt/options changed.

Run with:
  uvx --from edge-tts python3 scripts/generate-tts.py
  uvx --from edge-tts python3 scripts/generate-tts.py --force-islands 7,8 --force-ids 6/mt_gSBJxNBQh3
"""
import argparse
import asyncio
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import edge_tts

ROOT = Path.cwd()
QUESTIONS_DIR = ROOT / "questions"
OUT_BASE = ROOT / "public" / "audio" / "tts"
HASHES_PATH = OUT_BASE / ".hashes.json"
ISLANDS = [4, 6, 7, 8, 9, 10]
BONUS_FILES = [
    "bonus-au-nature.json",
    "bonus-physics.json",
    "bonus-abacus-mental.json",
]
VOICE = "en-AU-NatashaNeural"
CONCURRENCY = 20
MAX_RETRIES = 4


def normalize_speech(text: str) -> str:
    s = str(text or "").strip()
    s = re.sub(r"_{2,}", " blank ", s)
    s = s.replace("°C", " degrees Celsius ")
    s = s.replace("−", " minus ")
    s = re.sub(r"(?<=\d)\s*-\s*(?=\d)", " minus ", s)
    s = re.sub(r"(?<=\d)×(?=[\d×]*\d (m|cm|metres?|centimetres?)\b)", " by ", s)  # a size: 3×5 m
    s = s.replace("×", " times ")
    s = s.replace("÷", " divided by ")
    s = s.replace("+", " plus ")
    s = s.replace("=", " equals ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


PARTS = {2: "half", 3: "third", 4: "quarter", 5: "fifth", 6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth", 12: "twelfth"}
UNITS = {
    "cm²": "square centimetres", "m²": "square metres", "mL": "millilitres", "km": "kilometres", "cm": "centimetres",
    "min": "minutes", "m": "metres", "L": "litres", "h": "hours",
}


def fraction_words(m: re.Match) -> str:
    top, bottom = int(m[2]), int(m[3])
    name = PARTS[bottom]
    part = name if top == 1 else "halves" if name == "half" else f"{name}s"
    return f"{m[1]} and {top} {part}" if m[1] else f"{top} {part}"


def year5_speech(text: str) -> str:
    """How the Year 5 island (10) writes maths. The other islands do not use this, so their clips stay as they are."""
    s = text.replace("½", " and a half").replace("°C", " degrees Celsius").replace("× (", "times, open bracket ")
    s = re.sub(r"(?<!\d )\b(\d+/\d+) m\b", r"\1 of a metre", s)
    s = re.sub(r"(?:(\d+) )?\b(\d+)/(\d+)\b", fraction_words, s)
    # 24-hour times, digit pairs: a voice would turn 20:15 into 8:15 pm and give the answer away
    s = re.sub(
        r"\b(\d\d):(\d\d)\b(?! [ap]m)",
        lambda m: " ".join(f"oh {p[1]}" if p[0] == "0" else p for p in m.groups()),
        s,
    )
    s = re.sub(r"\((\d+), (\d+)\)", r"\1 comma \2", s)
    s = re.sub(r"(?<=\d)\)", ", close bracket", s)
    s = re.sub(r"\?(?= [×÷+=−])|(?<=[×÷+=−] )\?(?= )", "what number", s)
    s = re.sub(r"(?<=[×÷+=−] )\?$", "what number?", s)
    s = re.sub(r"°(?=.{0,2}angle)", " degree", s)
    s = s.replace("°", " degrees")
    s = re.sub(r"\b(\d+)c\b", r"\1 cent", s)
    unit = "|".join(UNITS)
    s = re.sub(rf"(?<=\d) ({unit})(?![\w²])", lambda m: f" {UNITS[m[1]]}", s)
    s = re.sub(rf"(?<=[a-z]) ({unit})(?![\w²'])", lambda m: f" {UNITS[m[1]]}", s)
    s = re.sub(r"(?<![\d.])1 (hour|litre|metre)s\b", r"1 \1", s)
    s = re.sub(r"(?<=tre)s(?= (cups|ribbon|bottle|sides|lawn|pond)\b)", "", s)
    s = re.sub(r"(\d+) hours (\d+) minutes (?=film|night)", r"\1-hour \2-minute ", s)
    # y5_lead_metal: the two sounds of "lead" are the question, so spell them the way they must be said
    s = s.replace("'lead'", "L, E, A, D,").replace("You lead", "You leed").replace("made of lead", "made of led")
    return re.sub(r"(?<!\w)-(?=[a-z])", "", s)


def build_spoken_text(q: dict, age: int = 0) -> str:
    if age == 10:
        q = {**q, **{k: year5_speech(q[k]).rstrip(",") for k in ("prompt", "left", "right")}}
    prompt = normalize_speech(q["prompt"])
    left = normalize_speech(q["left"]).rstrip(".?!")
    right = normalize_speech(q["right"]).rstrip(".?!")
    if prompt and prompt[-1] not in ".?!":
        prompt += "."
    # A list in an option has commas of its own, so a longer pause shows where the second option starts
    pause = " ..." if age == 10 and left.count(", ") >= 2 else ","
    return f"{prompt} ... {left}{pause} or {right}?"


def spoken_versions(q: dict, variants: list[dict]) -> list[dict]:
    """Every version of one question, each with the options in both orders."""
    out = []
    for n, change in enumerate([{}, *variants]):
        v = {**q, **change, "topicId": q["topicId"] + (f".v{n}" if n else "")}
        out.append(v)
        # A question with one of the children's names is not sent out again: its swapped side uses the system voice
        if not re.search(r"\b(Mia|Zoe)\b", build_spoken_text(v)):
            out.append({**v, "left": v["right"], "right": v["left"], "topicId": v["topicId"] + ".s"})
    return out


def text_sha1(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Generate Edge Neural TTS MP3s with SHA1 hash tracking.")
    p.add_argument(
        "--force-islands",
        default="",
        help="Comma-separated island ages to force-regenerate taxonomy (non-bonus) clips, e.g. 7,8",
    )
    p.add_argument(
        "--force-ids",
        default="",
        help="Comma-separated age/topicId keys to force-regenerate, e.g. 6/mt_gSBJxNBQh3",
    )
    return p.parse_args()


async def synth_one(
    sem: asyncio.Semaphore,
    age: int,
    q: dict,
    text: str,
    digest: str,
    forced: bool,
    hashes: dict[str, str],
    stats: dict,
) -> None:
    key = f"{age}/{q['topicId']}"
    out_path = OUT_BASE / str(age) / f"{q['topicId']}.mp3"
    exists_valid = out_path.exists() and out_path.stat().st_size > 500
    # Missing key = unknown provenance: an existing MP3 may be stale, so regenerate it.
    hash_changed = hashes.get(key) != digest

    if exists_valid and not forced and not hash_changed:
        stats["skipped"] += 1
        return

    rate = "-8%" if age == 4 else "-4%"
    tmp_path = out_path.with_suffix(".mp3.tmp")

    async with sem:
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                communicate = edge_tts.Communicate(text, VOICE, rate=rate, pitch="+0Hz")
                await communicate.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 500:
                    os.replace(tmp_path, out_path)
                    hashes[key] = digest
                    stats["generated"] += 1
                    if stats["generated"] % 50 == 0 or (stats["generated"] + stats["skipped"]) == stats["total"]:
                        print(
                            f"Progress: {stats['generated'] + stats['skipped']}/{stats['total']} "
                            f"(generated={stats['generated']}, skipped={stats['skipped']}, failed={stats['failed']})",
                            flush=True,
                        )
                    return
                raise RuntimeError("Empty audio file produced")
            except Exception as exc:
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)
                if attempt == MAX_RETRIES:
                    stats["failed"] += 1
                    print(f"FAILED [{key}]: {exc}", file=sys.stderr, flush=True)
                else:
                    await asyncio.sleep(0.8 * attempt)


async def main() -> None:
    args = parse_args()
    force_islands = {
        int(x.strip()) for x in args.force_islands.split(",") if x.strip().isdigit()
    }
    force_ids = {x.strip() for x in args.force_ids.split(",") if x.strip()}

    hashes: dict[str, str] = {}
    if HASHES_PATH.exists():
        try:
            hashes = json.loads(HASHES_PATH.read_text(encoding="utf-8"))
        except Exception:
            hashes = {}

    by_age: dict[int, list[dict]] = {age: [] for age in ISLANDS}
    for age in ISLANDS:
        q_path = QUESTIONS_DIR / f"{age}.json"
        if not q_path.exists():
            print(f"Missing {q_path}", file=sys.stderr)
            sys.exit(1)
        (OUT_BASE / str(age)).mkdir(parents=True, exist_ok=True)
        by_age[age].extend(json.loads(q_path.read_text(encoding="utf-8")))

    for bname in BONUS_FILES:
        b_path = QUESTIONS_DIR / bname
        if not b_path.exists():
            continue
        for q in json.loads(b_path.read_text(encoding="utf-8")):
            age = int(q["age"])
            if age in by_age:
                by_age[age].append(q)

    for age in (6, 7, 8, 9, 10):
        island = json.loads((ROOT / "src" / "data" / "islands" / f"{age}.json").read_text(encoding="utf-8"))
        variants = {q["topicId"]: q.get("variants", []) for s in island["stages"] for q in s["questions"]}
        by_age[age] = [v for q in by_age[age] for v in spoken_versions(q, variants.get(q["topicId"], []))]

    tasks_data = []
    for age in ISLANDS:
        for q in by_age[age]:
            tid = q["topicId"]
            key = f"{age}/{tid}"
            text = build_spoken_text(q, age)
            digest = text_sha1(text)
            forced = (key in force_ids) or (age in force_islands and not tid.startswith("bonus_"))
            tasks_data.append((age, q, text, digest, forced))

    stats = {"total": len(tasks_data), "generated": 0, "skipped": 0, "failed": 0}
    print(
        f"Syncing neural TTS ({VOICE}) for {stats['total']} topics "
        f"(concurrency={CONCURRENCY}, force_islands={sorted(force_islands)}, force_ids={sorted(force_ids)})...",
        flush=True,
    )

    sem = asyncio.Semaphore(CONCURRENCY)
    await asyncio.gather(
        *(synth_one(sem, age, q, text, digest, forced, hashes, stats) for age, q, text, digest, forced in tasks_data)
    )

    # Atomically save updated SHA1 manifest
    tmp_hashes = HASHES_PATH.with_suffix(".json.tmp")
    tmp_hashes.write_text(json.dumps(dict(sorted(hashes.items())), indent=2) + "\n", encoding="utf-8")
    os.replace(tmp_hashes, HASHES_PATH)

    # Final verification
    total_files = 0
    total_bytes = 0
    playable_files = 0
    playable_bytes = 0
    missing = []
    for age in ISLANDS:
        age_ok = 0
        age_bytes = 0
        for q in by_age[age]:
            p = OUT_BASE / str(age) / f"{q['topicId']}.mp3"
            if p.exists() and p.stat().st_size > 500:
                age_ok += 1
                age_bytes += p.stat().st_size
            else:
                missing.append(f"{age}/{q['topicId']}")
        total_files += age_ok
        total_bytes += age_bytes
        if age in (6, 7, 8, 9, 10):
            playable_files += age_ok
            playable_bytes += age_bytes
        print(f"[Island {age}] MP3s: {age_ok}/{len(by_age[age])} ({age_bytes / (1024 * 1024):.2f} MB)")

    print(
        f"Regenerated: {stats['generated']} | Skipped: {stats['skipped']} | Failed: {stats['failed']}"
    )
    print(f"Islands 6-10 MP3s: {playable_files}/{sum(len(by_age[a]) for a in (6, 7, 8, 9, 10))} ({playable_bytes / (1024 * 1024):.2f} MB)")
    print(f"All MP3s: {total_files}/{stats['total']} ({total_bytes / (1024 * 1024):.2f} MB) | Hashes saved: {len(hashes)}")
    if missing or stats["failed"] > 0:
        print(f"Missing/empty ({len(missing)}): {missing[:10]}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())

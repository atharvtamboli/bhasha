"""Build the unreviewed seed TTS clips, provider manifest and listening samples."""
import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from catalog import CATALOG, COURSES
from editor import encode
from speech import SpeechAdapter


def bundle(destination):
    destination.mkdir(parents=True, exist_ok=True)
    compare = destination / "compare"
    compare.mkdir(exist_ok=True)
    provider = SpeechAdapter()
    # Sample every unit of each full course. Bengaluru has only one unit.
    sample_ids = {entry["id"] for entry in CATALOG.values()
                  if entry["order"] == 1 or COURSES[entry["course"]].get("preview")}

    def render(entry):
        item_id = entry["id"]
        phrase, locale = entry["native"], entry["region"]
        clip = provider.render(phrase, locale)
        (destination / f"{item_id}.mp3").write_bytes(encode(clip.payload))
        if item_id in sample_ids and clip.provider != "espeak-ng":
            (compare / f"{item_id}.mp3").write_bytes(encode(provider.espeak(phrase, locale).payload))
        return item_id, clip.provider

    with ThreadPoolExecutor(max_workers=4) as pool:
        manifest = dict(pool.map(render, CATALOG.values()))
    samples = []
    for item_id in sorted(sample_ids, key=lambda key: (CATALOG[key]["course"], CATALOG[key]["unit"], CATALOG[key]["order"])):
        entry = CATALOG[item_id]
        neural = manifest[item_id] != "espeak-ng"
        samples.append({
            "id": item_id, "course": entry["course"], "native": entry["native"], "roman": entry["roman"],
            "meaning": entry["meaning"], "neural": f"/seed-audio/{item_id}.mp3" if neural else None,
            "fallback": f"/seed-audio/compare/{item_id}.mp3" if neural else f"/seed-audio/{item_id}.mp3",
        })
    (destination / "manifest.json").write_text(json.dumps({"providers": manifest, "samples": samples},
                                                           ensure_ascii=False), encoding="utf-8")
    counts = Counter(manifest.values())
    print(f"Bundled {len(manifest)} seed clips: {dict(counts)}; {len(samples)} sample phrases")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    bundle(parser.parse_args().output)

import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"


def read_json(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


UNITS = read_json("units.json")
GOALS = read_json("goals.json")
JOURNEYS = read_json("journeys.json")
COURSES = {entry["id"]: entry for entry in read_json("courses.json")}
GENDERED = {
    (4, 9): "{मैं यहाँ उतरूँगी|मैं यहाँ उतरूँगा|मुझे यहाँ उतरना है}",
    (5, 4): "{मैं यह लूँगी|मैं यह लूँगा|मुझे यह चाहिए}",
    (5, 9): "{क्या मैं कार्ड से दे सकती हूँ|क्या मैं कार्ड से दे सकता हूँ|क्या कार्ड से भुगतान हो सकता है}?",
    (5, 10): "{मैं बस देख रही हूँ|मैं बस देख रहा हूँ|अभी बस देखना है}",
    (10, 6): "{मैं रास्ता भूल गई हूँ|मैं रास्ता भूल गया हूँ|मुझे रास्ता नहीं पता}",
}

EXAMPLES = [line.split("|") for line in (ROOT / "examples.tsv").read_text(encoding="utf-8").splitlines()]

def seed_audio_directory():
    return Path(os.getenv("SEED_AUDIO_DIRECTORY", Path(__file__).resolve().parent / "seed-audio"))


def with_audio_manifest(catalog, directory):
    manifest = directory / "manifest.json"
    if not manifest.is_file():
        return catalog
    providers = json.loads(manifest.read_text(encoding="utf-8"))["providers"]
    return {key: {**entry, "audioProvider": providers.get(key)} for key, entry in catalog.items()}


def example_rows(course):
    return [line.strip().split("|") for line in (ROOT / f"examples-{course}.tsv").read_text(encoding="utf-8").splitlines()
            if line.strip()]


def render_example(turns, native):
    return [re.sub(r"\*([?!.])", lambda match: native.rstrip("?!.") + match[1], turn)
            .replace("*", native) for turn in turns]


# Explicit grapheme mapping for Telugu. Short e/o use their closest familiar Hindi vowels.
TELUGU = {}
for source, target in (
    ("అఆఇఈఉఊఋఎఏఐఒఓఔ", "अआइईउऊऋएऐऐओओऔ"),
    ("కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలవశషసహళ", "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ"),
    ("ాిీుూృెేైొోౌ్ం", "ािीुूृेेैोोौंं"),
):
    TELUGU.update(zip(source, target))
TELUGU.update({"ఏ": "ए", "్": "्", "ం": "ं", "ః": "ः", "ఱ": "र"})


def familiar(native, course):
    if course != "te":
        return None
    if any("\u0c00" <= char <= "\u0c7f" and char not in TELUGU for char in native):
        return None
    return "".join(TELUGU.get(char, char) for char in native)


def load_catalog():
    result = {}
    for key, config in COURSES.items():
        groups = (ROOT / config["file"]).read_text(encoding="utf-8").strip().split("\n\n")
        target_examples = example_rows(key)
        if len(target_examples) != sum(len(group.splitlines()) for group in groups):
            raise ValueError(f"Every {key} entry needs a target-language example")
        target_examples = iter(target_examples)
        for unit, group in enumerate(groups):
            for index, line in enumerate(group.splitlines()):
                values = line.split("|")
                native, roman = values[config["column"]:config["column"] + 2]
                item_id = f"{key}-{unit + 1}-{index + 1}"
                meaning = config.get("meanings", {}).get(f"{unit + 1}-{index + 1}", values[:2])
                meaning = list(meaning)
                hindi_variants = GENDERED.get((unit + 1, index + 1))
                example = EXAMPLES[unit * 10 + index]
                if item_id == "te-8-10":
                    example = ["Point to your mother’s mother in a family photo.",
                               "परिवार की तस्वीर में अपनी नानी की ओर इशारा करें।"]
                result[item_id] = {
                    "id": item_id, "course": key, "unit": unit + 1, "order": index + 1,
                    "meaning": meaning, "hindiVariants": hindi_variants, "native": native, "roman": roman,
                    "familiar": familiar(native, key),
                    "familiarSource": "telugu_graphemes_unreviewed" if familiar(native, key) else None,
                    "status": "ai_generated", "register": "spoken", "region": config["locale"],
                    "usage": example, "example": example,
                    "targetExample": render_example(next(target_examples), native),
                    "reviewNotes": "Check spoken wording and romanization with native reviewers"
                    if item_id in {"ta-1-5", "ta-10-2", "te-10-2", "te-10-9"} else None,
                    "audio": f"/seed-audio/{item_id}.mp3", "audioKind": "tts",
                }
    return result


CATALOG = with_audio_manifest(load_catalog(), seed_audio_directory())

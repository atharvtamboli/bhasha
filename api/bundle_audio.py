"""Build the unreviewed seed TTS pack for the API image and GitHub Pages."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from catalog import CATALOG
from editor import SpeechAdapter, encode


def bundle(destination):
    destination.mkdir(parents=True, exist_ok=True)

    def render(entry):
        payload = encode(SpeechAdapter().synthesize(entry["native"], entry["region"]))
        (destination / f"{entry['id']}.mp3").write_bytes(payload)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(render, CATALOG.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    bundle(parser.parse_args().output)

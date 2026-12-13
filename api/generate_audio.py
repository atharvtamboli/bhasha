"""Generate missing synthetic audio for a course using the configured adapter."""
import argparse
from subprocess import SubprocessError
from uuid import uuid4

from catalog import COURSES
from db import engine, items, migrate
from editor import encode, storage
from speech import SpeechAdapter
from sqlalchemy import select, update


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--course", choices=COURSES, required=True)
    parser.add_argument("--unit", type=int)
    args = parser.parse_args()
    migrate()
    with engine.connect() as connection:
        candidates = [entry for entry in connection.scalars(select(items.c.entry))
                      if entry["course"] == args.course and (args.unit is None or entry["unit"] == args.unit)]
    generated = unavailable = 0
    provider = SpeechAdapter()
    for candidate in candidates:
        with engine.begin() as connection:
            entry = connection.scalar(select(items.c.entry).where(items.c.id == candidate["id"]).with_for_update())
            if not entry or entry["audio"]:
                continue
            try:
                clip = provider.render(entry["native"], entry["region"])
                payload = encode(clip.payload)
            except (OSError, ValueError, RuntimeError, SubprocessError):
                unavailable += 1
                print(f"Audio unavailable for {entry['id']}")
                continue
            key = uuid4().hex + ".mp3"
            storage(key, payload)
            entry = {**entry, "audio": "/audio/" + key, "audioKind": "tts", "audioProvider": clip.provider}
            if entry["status"] == "native_verified":
                entry["status"] = "ai_generated"
            connection.execute(update(items).where(items.c.id == entry["id"]).values(entry=entry))
            generated += 1
    print(f"Generated {generated}, unavailable {unavailable}")
    return int(bool(unavailable))


if __name__ == "__main__":
    raise SystemExit(main())

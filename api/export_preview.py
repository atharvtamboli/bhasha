"""Export only the public seed curriculum for the static GitHub Pages build."""
import json
from pathlib import Path

from catalog import CATALOG, COURSES, UNITS, with_audio_manifest
from editor import cognates, loanwords
from journey import curriculum
from main import course_items, quiz_for

OUTPUT = Path(__file__).resolve().parents[1] / "web" / "public" / "demo-courses.json"


def export():
    catalog = with_audio_manifest(CATALOG, OUTPUT.parent / "seed-audio")
    units = {}
    for course in COURSES:
        lessons = []
        for index, title in enumerate(UNITS, 1):
            entries = course_items(catalog, course, index)
            if entries:
                lessons.append({
                    "id": index,
                    "title": title,
                    "entries": [
                        {"item": entry, "questions": [quiz_for(entry, entries, lang) for lang in (0, 1)]}
                        for entry in entries
                    ],
                })
        units[course] = lessons
    payload = {
        "courses": list(COURSES.values()),
        "units": units,
        "journeys": {course: curriculum(catalog, course) for course in COURSES},
        "loanwords": {course: loanwords(course) for course in COURSES},
        "cognates": {course: cognates(course) for course in COURSES},
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    export()

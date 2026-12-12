import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"
UNITS = json.loads((ROOT / "units.json").read_text(encoding="utf-8"))
COURSES = {entry["id"]: entry for entry in json.loads((ROOT / "courses.json").read_text(encoding="utf-8"))}
RESPECT = [
    ["A familiar respectful address for an older man. Some strangers prefer a neutral title.", "बड़े पुरुष को आदर से बुलाने का परिचित संबोधन।"],
    ["A familiar respectful address for an older woman. Follow local preference.", "बड़ी महिला को आदर से बुलाने का परिचित संबोधन।"],
    ["Use with elders, customers and people you have just met.", "बड़ों, ग्राहकों और नए परिचितों से कहें।"],
    ["Use when welcoming an elder or guest.", "बड़े व्यक्ति या मेहमान का स्वागत करते समय।"],
    ["Offer somebody a seat politely.", "किसी को आदर से बैठने के लिए कहें।"],
]
SITUATIONS = [
    ["You have just met a new colleague.", "आप पहली बार किसी सहकर्मी से मिले हैं।"],
    ["You are saying how many things you need.", "आप बता रहे हैं कि कितनी चीज़ें चाहिए।"],
    ["You are talking with someone at a café.", "आप किसी कैफ़े में बात कर रहे हैं।"],
    ["You are talking with a driver or conductor.", "आप ड्राइवर या कंडक्टर से बात कर रहे हैं।"],
    ["You are talking with a shopkeeper.", "आप दुकानदार से बात कर रहे हैं।"],
    ["You and a passerby are discussing a route.", "आप किसी राहगीर से रास्ते की बात कर रहे हैं।"],
    ["You need to explain a health concern.", "आपको अपनी सेहत की परेशानी बतानी है।"],
    ["You are speaking with a family member or elder.", "आप परिवार के सदस्य या बड़े व्यक्ति से बात कर रहे हैं।"],
    ["You and a friend are making plans.", "आप और आपका मित्र योजना बना रहे हैं।"],
    ["You need to explain what happened or ask for help.", "आपको घटना बतानी है या मदद माँगनी है।"],
]


class IndicBlockFallback:
    """Approximate Devanagari from Unicode block alignment for editorial review."""
    def render(self, value: str) -> str:
        return "".join(
            chr(0x0900 + (ord(char) % 128))
            if any(start <= ord(char) < start + 128 for start in (0x0B80, 0x0C00, 0x0C80))
            else char
            for char in value
        )


def load_catalog():
    result = {}
    for key, config in COURSES.items():
        groups = (ROOT / config["file"]).read_text(encoding="utf-8").strip().split("\n\n")
        for unit, group in enumerate(groups):
            for index, line in enumerate(group.splitlines()):
                values = line.split("|")
                native, roman = values[config["column"]:config["column"] + 2]
                item_id = f"{key}-{unit + 1}-{index + 1}"
                meaning = config.get("meanings", {}).get(f"{unit + 1}-{index + 1}", values[:2])
                result[item_id] = {
                    "id": item_id, "course": key, "unit": unit + 1, "order": index + 1,
                    "meaning": meaning, "native": native, "roman": roman,
                    "familiar": IndicBlockFallback().render(native), "familiarSource": "unicode_fallback",
                    "status": "ai_generated", "register": "spoken", "region": config["locale"],
                    "usage": RESPECT[index] if unit == 7 and index < len(RESPECT) else SITUATIONS[unit],
                    "audio": None,
                }
    return result


CATALOG = load_catalog()


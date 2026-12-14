"""Phase 1.5 curriculum and persisted attempt rules, mirrored by the Pages client."""
from itertools import combinations

from catalog import COURSES, GOALS, JOURNEYS, UNITS

DAY = 86400
STAGES = ["warmup"] * 4 + ["practice"] * 5 + ["use"] * 3


def curriculum(catalog, course):
    return {
        "legs": JOURNEYS[course]["legs"],
        "units": {str(unit): {
            "title": UNITS[unit - 1], "goals": GOALS[unit - 1],
            "entries": sorted((e for e in catalog.values()
                               if e["course"] == course and e["unit"] == unit),
                              key=lambda e: (e["order"], e["id"])),
        } for leg in JOURNEYS[course]["legs"] for unit in leg["units"]},
    }


def validate_journeys(catalog, journeys):
    if set(journeys) != set(COURSES):
        raise ValueError("Every course needs a journey")
    for course, route in journeys.items():
        legs = route["legs"]
        covered = [unit for leg in legs for unit in leg["units"]]
        expected = {entry["unit"] for entry in catalog.values() if entry["course"] == course}
        if set(covered) != expected or len(covered) != len(expected):
            raise ValueError(f"{course}: every unit must appear in exactly one leg")
        if len(legs) != (1 if COURSES[course].get("preview") else 5):
            raise ValueError(f"{course}: unexpected leg count")
        if len({leg["id"] for leg in legs}) != len(legs):
            raise ValueError(f"{course}: duplicate leg ID")
        for leg in legs:
            if not (leg["units"] and leg["art"] and leg["stamp"]["art"]):
                raise ValueError(f"{course}: incomplete leg")
            for pair in [leg["place"], leg["region"], leg["story"], leg["stamp"]["label"]]:
                if len(pair) != 2 or not all(pair):
                    raise ValueError(f"{course}: missing bilingual leg content")


def fresh():
    return {"done": {}, "known": {}, "attempt": None, "parked": None}


def path(course, state):
    current = None
    legs = []
    for leg in course["legs"]:
        nodes = []
        for unit in leg["units"]:
            for number in (1, 2, 3, 4):
                key = f"{unit}-{number}"
                completion = state["done"].get(key)
                node = {"id": key, "unit": unit, "number": number,
                        "title": course["units"][str(unit)]["title"],
                        "state": "completed" if completion else "locked",
                        "stars": completion or 0}
                if not completion and current is None:
                    node["state"] = "current"
                    current = node
                nodes.append(node)
        legs.append({**leg, "nodes": nodes, "done": sum(n["state"] == "completed" for n in nodes)})
    return {"legs": legs, "current": current,
            "stamps": [leg["stamp"] for leg in legs if leg["done"] == len(leg["nodes"])]}


class Random:
    def __init__(self, seed):
        self.seed = seed

    def shuffle(self, values):
        output = list(values)
        for index in range(len(output) - 1, 0, -1):
            self.seed = (1664525 * self.seed + 1013904223) % 2**32
            swap = self.seed % (index + 1)
            output[index], output[swap] = output[swap], output[index]
        return output


def localized(pair, index, gender):
    return render_hindi(pair[1], gender) if index else pair[0]


def render_hindi(value, gender):
    import re

    return re.sub(r"\{([^|{}]+)\|([^|{}]+)\|([^|{}]+)\}", lambda m: m[{"f": 1, "m": 2}.get(gender, 3)], value)


def meaning_for(entry, source, gender):
    if source and entry.get("hindiVariants"):
        return render_hindi(entry["hindiVariants"], gender)
    return localized(entry["meaning"], source, gender)


def questions(new, prior, review, source, gender, seed, assessment, widen=False):
    rng = Random(seed)
    pool = new + prior
    used = set()
    option_sets = set()

    def meaning(entry):
        return meaning_for(entry, source, gender)

    def situation(entry):
        return localized(entry["example"], source, gender)

    def reserve(options):
        signature = tuple(sorted(options))
        if signature in option_sets:
            return False
        option_sets.add(signature)
        return True

    def make(entry, stage, kind, key):
        field = (lambda other: other["roman"]) if kind in ("produce", "context", "build") else (
            situation if kind == "situation" else meaning)
        wanted = field(entry)
        alternatives = rng.shuffle([e for e in pool if e["id"] != entry["id"]])
        alternatives.sort(key=lambda e: e["unit"] != entry["unit"])
        values = list(dict.fromkeys(field(e) for e in alternatives if field(e) != wanted))
        quiz = {"kind": kind, "prompt": entry["roman"], "options": []}
        if kind == "match":
            for first, second in combinations(alternatives, 2):
                partners = [entry, first, second]
                ordered = [meaning(p) for p in partners]
                if len(set(ordered)) == 3 and len({p["roman"] for p in partners}) == 3 and reserve(ordered):
                    quiz.update(prompt="", pairs=[p["roman"] for p in partners], options=rng.shuffle(ordered))
                    return {"key": key, "item": entry, "stage": stage, "quiz": quiz, "answer": " | ".join(ordered)}
            kind = quiz["kind"] = "recognize"
        if kind == "build":
            words = entry["roman"].strip("?.!").split()
            decoys = list(dict.fromkeys(word for e in alternatives for word in e["roman"].strip("?.!").split()
                                        if word not in words))
            if len(words) >= 3:
                for size in (2, 1):
                    for decoy in combinations(decoys, size):
                        options = words + list(decoy)
                        if reserve(options):
                            quiz.update(prompt=meaning(entry), options=rng.shuffle(options), count=len(words))
                            return {"key": key, "item": entry, "stage": stage, "quiz": quiz, "answer": " ".join(words)}
            kind = quiz["kind"] = "context"
        choices = None
        for size in (3, 2, 1):
            for candidate in combinations(values, size):
                signature = tuple(sorted(candidate))
                if signature not in used and reserve([wanted, *candidate]):
                    choices = list(candidate)
                    used.add(signature)
                    break
            if choices:
                break
        if choices is None:
            if widen and kind != "situation":
                return make(entry, stage, "situation", key)
            raise ValueError("Insufficient distinct distractors")
        quiz["options"] = rng.shuffle([wanted, *choices])
        if kind in ("produce", "context"):
            quiz["prompt"] = meaning(entry)
        if kind == "context":
            quiz["prompt"] = ""
            quiz["context"] = localized(entry["example"], source, gender)
        if kind == "listen":
            quiz.update(prompt="", audio=entry["audio"], audioKind=entry.get("audioKind"),
                        audioProvider=entry.get("audioProvider"))
        return {"key": key, "item": entry, "stage": stage, "quiz": quiz, "answer": wanted}

    shuffled = rng.shuffle(new)
    if assessment:
        return [make(e, "assessment", "produce" if i % 2 else "recognize", f"q{i}")
                for i, e in enumerate(shuffled)]

    focus = [shuffled[i % len(shuffled)] for i in range(12)]
    for index, entry in zip((8, 11), rng.shuffle(review)[:2]):
        focus[index] = entry
    audible = next((e for e in focus[4:9] if e.get("audio")), None)
    if audible:
        focus[5] = audible
    buildable = next((e for e in shuffled if len(e["roman"].split()) >= 3), None)
    if buildable:
        focus[10] = buildable
    kinds = ["recognize"] * 4 + ["produce", "listen" if audible else "produce", "recognize",
                                              "match", "situation" if widen else "produce", "context", "build", "context"]
    main = [make(e, STAGES[i], kinds[i], f"q{i}") for i, e in enumerate(focus)]
    for i, card in enumerate(main):
        # Reserve alternative choice sets while the seed is in scope.
        e = card["item"]
        try:
            card["retry"] = make(e, "retry", "recognize" if kinds[i] in ("produce", "context", "build")
                                 else "produce", f"r{i}")
        except ValueError:
            card["retry"] = None
    return main


def start(course, state, profile, node_id, mode, seed, now):
    route = path(course, state)
    active = state["attempt"]
    if active and active["node"] == node_id and active["mode"] == mode and not active.get("summary"):
        return active
    parked = state.get("parked")
    if parked and parked["node"] == node_id and mode == "normal":
        state["attempt"], state["parked"] = parked, None
        return parked
    current = route["current"]
    if current is None or node_id != current["id"]:
        raise ValueError("lesson_locked")
    if mode == "placement" and current["number"] == 4:
        raise ValueError("lesson_locked")
    unit = course["units"][str(current["unit"])]
    entries = unit["entries"]
    number = current["number"]
    new = entries if mode == "placement" or number == 4 else entries[(0, 4, 7)[number - 1]:(4, 7, 10)[number - 1]]
    if len(new) < 2:
        raise ValueError("course_missing")
    if number == 4 and mode != "placement" and any(e["id"] not in state["known"] for e in new):
        raise ValueError("lesson_locked")
    mine = {e["id"] for e in new}
    prior = [e for group in course["units"].values() for e in group["entries"]
             if e["id"] in state["known"] and e["id"] not in mine]
    prior.sort(key=lambda e: (e["unit"], e["order"], e["id"]))
    due = [e for e in prior if state["known"][e["id"]]["due"] <= now]
    early = [e for e in due if state["known"][e["id"]].get("early")]
    review = early or due or prior
    assess = mode == "placement" or number == 4
    cards = questions(new, prior, review, int(profile["source"] == "hi"), profile.get("gender"), seed, assess, widen=number == 1 and not assess)
    if not assess:
        for i, entry in reversed(list(enumerate(new))):
            cards[:0] = [{"key": f"m{i}", "stage": "meet", "item": entry},
                         {"key": f"c{i}", "stage": "recall", "item": entry}]
    attempt = {"node": node_id, "mode": mode, "number": number, "unit": current["unit"],
               "seed": seed, "cards": cards, "base": len(cards), "cursor": 0, "correct": 0,
               "begun": now, "activeAt": now, "items": new, "ratings": {},
               "goal": unit["goals"][number - 1] if not assess else unit["title"]}
    if mode == "placement" and active and active["mode"] == "normal" and not active.get("summary"):
        state["parked"] = active
    state["attempt"] = attempt
    return attempt


def public_item(item, profile):
    result = {**item, "meaning": [item["meaning"][0], meaning_for(item, 1, profile.get("gender"))]}
    result.pop("hindiVariants", None)
    if profile["mode"] == "speak":
        result.pop("native", None)
    return result


def snapshot(attempt, profile):
    total = len(attempt["cards"])
    cursor = attempt["cursor"]
    result = {"node": attempt["node"], "mode": attempt["mode"], "number": attempt["number"],
              "goal": attempt["goal"], "progress": cursor, "total": total, "extra": sum(card["stage"] == "retry" for card in attempt["cards"]),
              "questionCount": 12 if attempt["number"] != 4 and attempt["mode"] == "normal" else attempt["base"]}
    if attempt.get("summary"):
        return {**result, "summary": attempt["summary"]}
    card = attempt["cards"][cursor]
    result.update(key=f"{attempt['seed']}:{card['key']}", stage=card["stage"])
    if card["stage"] == "recall":
        result["firstRecall"] = not attempt["ratings"]
    if "quiz" in card:
        return {**result, "quiz": card["quiz"]}
    return {**result, "item": public_item(card["item"], profile)}


def act(state, attempt, profile, data, now):
    public = snapshot(attempt, profile)
    if public.get("key") != data["key"]:
        raise ValueError("activity_changed")
    card = attempt["cards"][attempt["cursor"]]
    item = card["item"]
    value = data["answer"]
    feedback = None
    if card["stage"] == "recall":
        value = {"remembered": "got-it", "again": "almost"}.get(value, value)
        if value not in ("got-it", "almost", "forgot", "skip", "spoken"):
            raise ValueError("activity_changed")
        attempt["ratings"][item["id"]] = value
        known = state["known"].setdefault(item["id"], {"type": "taught", "due": now + DAY})
        if value == "almost":
            known["due"] = min(known["due"], now + DAY // 4)
        if value == "forgot":
            known.update(due=now, early=True)
            attempt["cards"].insert(attempt["cursor"] + 1, {
                "key": "review-" + card["key"], "stage": "revisit", "item": item,
            })
    if "quiz" in card:
        if attempt["mode"] != "placement" and item["id"] not in state["known"]:
            raise ValueError("activity_changed")
        correct = card["answer"] == value
        feedback = {"correct": correct, "answer": card["answer"]}
        if card["stage"] != "retry":
            attempt["correct"] += int(correct)
        if not correct and card.get("retry") and sum(c["stage"] == "retry" for c in attempt["cards"]) < 3:
            attempt["cards"].append(card["retry"])
        if (correct and item["id"] in state["known"]
                and attempt["ratings"].get(item["id"]) not in ("forgot", "almost")):
            known = state["known"][item["id"]]
            known["due"] = now + DAY
            known.pop("early", None)
    attempt["cursor"] += 1
    if attempt["cursor"] == len(attempt["cards"]):
        count = attempt["base"] if attempt["mode"] == "placement" or attempt["number"] == 4 else 12
        raw = 100 * attempt["correct"]
        accuracy = raw // count
        threshold = 90 if attempt["mode"] == "placement" else 80 if attempt["number"] == 4 else 0
        passed = raw >= threshold * count
        stars = 3 if accuracy >= 90 else 2 if accuracy >= 75 else 1
        award = 10 * stars if passed else 0
        if passed:
            if attempt["mode"] == "placement":
                for item in attempt["items"]:
                    state["known"][item["id"]] = {"type": "placement-known", "due": now + DAY}
                award = 0
                state["parked"] = None
                for number in (1, 2, 3, 4):
                    key = f"{attempt['unit']}-{number}"
                    if key not in state["done"]:
                        state["done"][key] = stars
                        award += 10 * stars
            else:
                state["done"][attempt["node"]] = stars
        attempt["summary"] = {"accuracy": accuracy, "stars": stars, "passed": passed, "xp": award,
                              "items": [public_item(item, profile) for item in attempt["items"]] if passed else []}
    return feedback

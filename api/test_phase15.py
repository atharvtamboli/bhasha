import json
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch

import test_api
from catalog import CATALOG, JOURNEYS
from editor import cognates, loanwords
from journey import act, curriculum, fresh, path, snapshot, start, validate_journeys

ROOT = Path(__file__).resolve().parents[1]
PROFILE = {"source": "hi", "course": "ta", "mode": "speak", "gender": "f", "reason": "work", "goal": 10}


def answer(attempt, wrong=False):
    activity = attempt["cards"][attempt["cursor"]]
    return "" if activity["stage"] == "meet" else "remembered" if activity["stage"] == "recall" else (
        "wrong" if wrong else activity["answer"])


def finish(course, state, node, mode="normal", misses=0):
    attempt = start(course, state, PROFILE, node, mode, 1234, 1)
    while "summary" not in attempt:
        card = attempt["cards"][attempt["cursor"]]
        wrong = misses > 0 and "quiz" in card
        misses -= int(wrong)
        current = snapshot(attempt, PROFILE)
        act(state, attempt, PROFILE, {"key": current["key"], "answer": answer(attempt, wrong)}, 2)
    return attempt


class JourneyRules(unittest.TestCase):
    def test_journey_data(self):
        validate_journeys(CATALOG, JOURNEYS)
        self.assertEqual("Chennai Central", JOURNEYS["ta"]["legs"][0]["place"][0])
        self.assertEqual("Secunderabad Station", JOURNEYS["te"]["legs"][0]["place"][0])
        self.assertEqual("Bengaluru", JOURNEYS["kn"]["legs"][0]["place"][0])
        self.assertFalse(any("Tamil" in leg["region"][0] for leg in JOURNEYS["te"]["legs"]))
        bad = json.loads(json.dumps(JOURNEYS))
        bad["ta"]["legs"][0]["units"].append(3)
        with self.assertRaisesRegex(ValueError, "exactly one leg"):
            validate_journeys(CATALOG, bad)

    def test_determinism_unlock_and_review(self):
        course = curriculum(CATALOG, "ta")
        state = fresh()
        with self.assertRaisesRegex(ValueError, "lesson_locked"):
            start(course, state, PROFILE, "1-2", "normal", 10, 1)
        a = start(course, state, PROFILE, "1-1", "normal", 1234, 1)
        b = start(course, fresh(), PROFILE, "1-1", "normal", 1234, 1)
        self.assertEqual(a, b)
        self.assertTrue(any(card.get("quiz", {}).get("kind") == "listen" for card in a["cards"]))
        self.assertEqual(4, sum(card["stage"] == "meet" for card in a["cards"]))
        outcome = finish(course, state, "1-1", misses=3)
        self.assertEqual(3, len(outcome["cards"]) - outcome["base"])
        self.assertEqual(75, outcome["summary"]["accuracy"])
        second = start(course, state, PROFILE, "1-2", "normal", 5678, 86405)
        self.assertEqual(3, sum(card["stage"] == "meet" for card in second["cards"]))
        self.assertEqual(1, sum(card["stage"] == "practice" and card["item"]["order"] <= 4
                                for card in second["cards"]))

    def test_checkpoint_threshold_and_stamp_both_courses(self):
        for language in ("ta", "te"):
            with self.subTest(language=language):
                course = curriculum(CATALOG, language)
                state = fresh()
                for node in ("1-1", "1-2", "1-3"):
                    finish(course, state, node)
                failed = finish(course, state, "1-4", misses=3)
                self.assertEqual(70, failed["summary"]["accuracy"])
                self.assertFalse(failed["summary"]["passed"])
                self.assertEqual("1-4", path(course, state)["current"]["id"])
                passed = finish(course, state, "1-4", misses=2)
                self.assertEqual(80, passed["summary"]["accuracy"])
                self.assertTrue(passed["summary"]["passed"])
                self.assertEqual("2-1", path(course, state)["current"]["id"])
                self.assertFalse(finish(course, state, "2-1", "placement", misses=2)["summary"]["passed"])
                self.assertTrue(finish(course, state, "2-1", "placement", misses=1)["summary"]["passed"])
                route = path(course, state)
                self.assertEqual(route["stamps"], [JOURNEYS[language]["legs"][0]["stamp"]])
                self.assertEqual(8, route["legs"][0]["done"])
                self.assertEqual("3-1", route["current"]["id"])
                self.assertEqual("placement-known", state["known"][f"{language}-2-1"]["type"])

    def test_full_courses_and_distractors(self):
        for language in ("ta", "te", "kn"):
            course = curriculum(CATALOG, language)
            state = fresh()
            while (node := path(course, state)["current"]) is not None:
                attempt = finish(course, state, node["id"])
                seen = set()
                for card in attempt["cards"]:
                    quiz = card.get("quiz")
                    if not quiz:
                        continue
                    if quiz["kind"] == "match":
                        self.assertGreaterEqual(len(quiz["pairs"]), 3)
                    elif quiz["kind"] == "build":
                        self.assertGreaterEqual(quiz["count"], 3)
                        self.assertIn(len(quiz["options"]) - quiz["count"], (1, 2))
                    else:
                        signature = frozenset(v for v in quiz["options"] if v != card["answer"])
                        self.assertNotIn(signature, seen)
                        seen.add(signature)
                self.assertTrue(attempt["summary"]["passed"])


class ReplayTest(unittest.TestCase):
    # Reuse the original suite's isolated SQLite/TestClient setup without inheriting its tests.
    def test_api_and_pages_replay(self):
        course = curriculum(CATALOG, "ta")
        payload = {"courses": [], "units": {"ta": []}, "journeys": {"ta": course},
                   "cognates": {"ta": cognates("ta")}, "loanwords": {"ta": loanwords("ta")}}
        self.client.post("/guest")
        self.assertEqual(200, self.client.put("/profile", json=PROFILE).status_code)
        seed = 1234
        attempt = start(course, fresh(), PROFILE, "1-1", "normal", seed, 1)
        url = "/session/1-1/normal"
        frames = []
        recorded = []

        def record(method, data=None, route=url):
            frames.append({"path": route, "method": method, "data": data})
            response = self.client.request(method, route, json=data)
            self.assertEqual(200, response.status_code, response.text)
            result = response.json()
            recorded.append(result)
            return result

        with patch("phase15.randbits", return_value=seed):
            current = record("GET")
            while "summary" not in current:
                self.assertEqual(snapshot(attempt, PROFILE), current)
                wrong = current["stage"] == "warmup" and current["key"].endswith(":q0")
                data = {"key": current["key"], "answer": answer(attempt, wrong)}
                if current["stage"] == "warmup":
                    self.assertEqual(current, record("GET"))
                act({"known": self.known, "done": self.done}, attempt, PROFILE, data, 2)
                current = record("POST", data)["next"]
            self.assertEqual(current, record("GET", route=url + "?view=1"))
        completed = subprocess.run(["node", str(ROOT / "web/tests/demo-replay.mjs")],
                                   input=json.dumps({"payload": payload, "profile": PROFILE,
                                                     "frames": frames, "seed": seed}),
                                   text=True, encoding="utf-8", capture_output=True, check=True)
        self.assertEqual(recorded, json.loads(completed.stdout))

    def setUp(self):
        test_api.ApiRules.setUp(self)
        self.known = {}
        self.done = {}

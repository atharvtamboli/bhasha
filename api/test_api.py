import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import db
import editor
import main
from catalog import CATALOG, COURSES
from fastapi.testclient import TestClient
from main import quiz_for
from sqlalchemy import create_engine


class ApiRules(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        test_engine = create_engine("sqlite:///" + str(Path(self.directory.name) / "test.db"))
        for module in (main, db, editor):
            patcher = patch.object(module, "engine", test_engine)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.addCleanup(self.directory.cleanup)
        self.addCleanup(test_engine.dispose)
        self.client = TestClient(main.app)
        self.client.__enter__()
        self.addCleanup(lambda: self.client.__exit__(None, None, None))

    def enroll(self, course="ta", mode="speak"):
        self.assertEqual(200, self.client.post("/guest").status_code)
        response = self.client.put("/profile", json={"source": "hi", "course": course, "reason": "work",
                                                      "mode": mode, "goal": 10})
        self.assertEqual(200, response.status_code)

    def finish(self, unit, course):
        current = self.client.get(f"/lesson/{unit}").json()
        entries = main.course_items(CATALOG, course, unit)
        indexed = {entry["id"]: entry for entry in entries}
        seen = []
        while not current.get("complete"):
            item_id = current.get("id") or current["item"]["id"]
            if current["step"] == "SEE":
                seen.append(item_id)
            answer = ""
            if current["step"] == "QUIZ":
                self.assertEqual(set(indexed), set(seen))
                answer = quiz_for(indexed[item_id], entries, 1)[1]
            response = self.client.post(f"/lesson/{unit}", json={"item": item_id, "step": current["step"], "answer": answer})
            self.assertEqual(200, response.status_code, response.text)
            current = response.json()["next"]

    def test_complete_first_three_both_courses(self):
        for course in ("ta", "te"):
            self.enroll(course)
            for unit in (1, 2, 3):
                self.finish(unit, course)
            progress = self.client.get("/me").json()
            self.assertEqual([10, 10, 10], [unit["done"] for unit in progress["units"][:3]])
        self.assertEqual(600, self.client.get("/me").json()["stats"]["xp"])
        self.assertEqual(6, len(self.client.get("/game").json()))
        self.assertEqual(6, len(self.client.get("/game/intro").json()))

    def test_skip_early_and_native_hidden(self):
        self.assertEqual(401, self.client.get("/me").status_code)
        self.enroll()
        activity = self.client.get("/lesson/1").json()
        self.assertNotIn("native", activity["item"])
        self.assertEqual(409, self.client.post("/lesson/1", json={"item": activity["item"]["id"], "step": "QUIZ"}).status_code)
        self.assertEqual(404, self.client.get("/lesson/100").status_code)

    def test_merge_and_resume_on_fresh_device(self):
        self.enroll()
        self.client.post("/lesson/1", json={"item": "ta-1-1", "step": "SEE"})
        headers = {"Authorization":"Bearer test-token"}
        with patch.object(main, "account", return_value=("account:test-user", {})):
            self.assertEqual(200, self.client.post("/merge", headers=headers).status_code)
            with TestClient(main.app) as second:
                self.assertEqual("HEAR", second.get("/lesson/1", headers=headers).json()["step"])
                self.assertEqual(200, second.post("/merge", headers=headers).status_code)
                self.assertEqual("ta", second.get("/me", headers=headers).json()["profile"]["course"])

    def test_wrong_answer_requeues_item(self):
        self.enroll("kn")
        for index in range(1, 11):
            for step in ("SEE", "HEAR", "UNDERSTAND", "REPEAT", "USE"):
                result = self.client.post("/lesson/1", json={"item": f"kn-1-{index}", "step": step})
                self.assertEqual(200, result.status_code)
        result = self.client.post("/lesson/1", json={"item": "kn-1-1", "step": "QUIZ", "answer": "wrong"})
        self.assertFalse(result.json()["feedback"]["correct"])
        self.assertEqual("kn-1-2", result.json()["next"]["id"])
        self.assertEqual(4, self.client.get("/me").json()["stats"]["hearts"])

    def test_delete_learner_and_guest_cannot_impersonate(self):
        self.enroll()
        other = TestClient(main.app)
        self.assertEqual(401, other.get("/lesson/1").status_code)
        self.assertEqual(200, self.client.delete("/me").status_code)
        self.assertEqual(401, self.client.get("/me").status_code)

    def test_recording_consent_and_revocation(self):
        headers = {"x-editor-key": "test-only-editor"}
        files = {"recording": ("voice.wav", b"test audio bytes", "audio/wav")}
        with patch.dict(os.environ, {"EDITOR_KEY": "test-only-editor", "AUDIO_DIRECTORY": self.directory.name}), \
             patch.object(editor, "encode", return_value=b"test mp3 bytes"):
            path = "/admin/audio/ta-1-1"
            denied = self.client.post(path, files=files, headers=headers)
            self.assertEqual(422, denied.status_code)
            uploaded = self.client.post(path, files=files, data={"consent": "true"}, headers=headers).json()
            self.assertEqual("native_recording", uploaded["audioKind"])
            self.assertIn("recordingConsentAt", uploaded)
            self.assertEqual(b"test mp3 bytes", self.client.get(uploaded["audio"]).content)
            self.assertEqual(200, self.client.delete(path, headers=headers).status_code)
            self.assertEqual(404, self.client.get(uploaded["audio"]).status_code)
            self.assertFalse(list(Path(self.directory.name).glob("*.mp3")))

    def test_admin_approval_and_tombstone(self):
        self.enroll(mode="complete")
        self.assertEqual(403, self.client.get("/admin/items").status_code)
        key = {"x-editor-key":"test-only-editor"}
        with patch.dict(os.environ, {"EDITOR_KEY":"test-only-editor"}):
            data = {**CATALOG["ta-1-1"], "status":"native_verified"}
            self.assertEqual(200, self.client.put("/admin/items", headers=key, json=data).status_code)
            self.assertEqual("native_verified", self.client.get("/lesson/1").json()["item"]["status"])
            self.assertEqual(200, self.client.delete("/admin/items/ta-1-1", headers=key).status_code)
            db.migrate()
            self.assertEqual("ta-1-2", self.client.get("/lesson/1").json()["item"]["id"])

    def test_seed_integrity_and_cognates(self):
        for course, expected in (("ta",100),("te",100),("kn",10)):
            rows = [entry for entry in CATALOG.values() if entry["course"] == course]
            self.assertEqual(expected, len(rows))
            self.assertEqual(expected, len({entry["native"].strip() for entry in rows}))
            for entry in rows:
                self.assertTrue(all(entry[key] for key in ("roman","native","usage","example","audio")))
                self.assertEqual("ai_generated", entry["status"])
            self.assertEqual(12, len(self.client.get(f"/cognates/{course}").json()))
        self.assertEqual(set(COURSES), {row["id"] for row in self.client.get("/courses").json()})

from base64 import b64encode
from unittest import TestCase
from unittest.mock import patch

import httpx
from catalog import CATALOG
from editor import cognates
from journey import curriculum, fresh, start
from speech import SpeechAdapter, SpeechClip


class SpeechProviderTests(TestCase):
    def test_neural_result_and_locale(self):
        wav = b"RIFF" + bytes(4) + b"WAVE" + bytes(64)
        response = httpx.Response(200, json={"audios": [b64encode(wav).decode()]},
                                  request=httpx.Request("POST", "https://api.sarvam.ai/text-to-speech"))
        with patch("speech.httpx.post", return_value=response) as send:
            result = SpeechAdapter("test-only").render("నమస్కారం", "te-IN")
        self.assertEqual(SpeechClip(wav, "sarvam-bulbul-v3"), result)
        self.assertEqual(send.call_args.kwargs["json"]["language_code"], "te-IN")

    def test_network_and_http_failures_are_labelled_e_speak(self):
        adapter = SpeechAdapter("test-only")
        response = httpx.Response(401, request=httpx.Request("POST", "https://api.sarvam.ai/text-to-speech"))
        with (
            patch("speech.httpx.post", return_value=response) as send,
            patch.object(adapter, "espeak", return_value=SpeechClip(b"fallback", "espeak-ng")),
        ):
            for _ in range(2):
                self.assertEqual(adapter.render("வணக்கம்", "ta-IN").provider, "espeak-ng")
        send.assert_called_once()

    def test_content_and_first_lesson_option_sets(self):
        self.assertEqual(len(CATALOG), 210)
        scripts = {"ta": range(0x0b80, 0x0c00), "te": range(0x0c00, 0x0c80), "kn": range(0x0c80, 0x0d00)}
        for item in CATALOG.values():
            example = item["targetExample"]
            self.assertTrue(example and all(any(ord(ch) in scripts[item["course"]] for ch in turn) for turn in example))
            self.assertFalse(any("*" in turn for turn in example))
        for language in scripts:
            self.assertGreaterEqual(len(cognates(language)), 30)
            plan = curriculum(CATALOG, language)
            for source in ("hi", "en"):
                state = fresh()
                for leg in plan["legs"]:
                    for unit in leg["units"]:
                        for seed in (11, 25, 67, 117):
                            state["attempt"] = None
                            attempt = start(plan, state, {"source": source, "mode": "speak"},
                                            f"{unit}-1", "normal", seed, 0)
                            cards = [card for card in attempt["cards"] if "quiz" in card]
                            all_cards = cards + [card["retry"] for card in cards]
                            signatures = [tuple(sorted(card["quiz"]["options"])) for card in all_cards]
                            self.assertEqual(24, len(set(signatures)))
                        state["done"].update({f"{unit}-{number}": 3 for number in range(1, 5)})
                        state["known"].update({entry["id"]: {"type": "taught", "due": 0}
                                               for entry in plan["units"][str(unit)]["entries"]})

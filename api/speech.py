"""Speech synthesis with accurate provider metadata and an offline fallback."""
import os
from base64 import b64decode
from dataclasses import dataclass
from subprocess import run
from threading import Event
from time import sleep

import httpx


@dataclass(frozen=True)
class SpeechClip:
    payload: bytes
    provider: str


class SpeechAdapter:
    def __init__(self, key=None):
        self.key = os.getenv("SARVAM_API_KEY", "").strip() if key is None else key
        self.disabled = Event()

    def espeak(self, phrase, locale):
        audio = run(["espeak-ng", "--stdout", "-v", locale.split("-")[0], "--stdin"],
                    input=phrase.encode(), capture_output=True, timeout=15, check=True).stdout
        return SpeechClip(audio, "espeak-ng")

    def render(self, phrase, locale):
        if self.key and not self.disabled.is_set():
            try:
                for attempt in range(3):
                    response = httpx.post(
                        "https://api.sarvam.ai/text-to-speech",
                        headers={"api-subscription-key": self.key},
                        json={"text": phrase, "language_code": locale, "model": "bulbul:v3",
                              "speaker": "shubh", "output_audio_codec": "wav", "speech_sample_rate": 24000},
                        timeout=20,
                    )
                    if response.status_code not in (429, 502, 503, 504) or attempt == 2:
                        break
                    sleep(2 ** attempt)
                if response.status_code in (401, 402, 403):
                    self.disabled.set()
                response.raise_for_status()
                audio = b64decode(response.json()["audios"][0], validate=True)
                if not audio.startswith(b"RIFF") or audio[8:12] != b"WAVE" or len(audio) <= 44:
                    raise ValueError("Invalid WAV from synthesis provider")
                return SpeechClip(audio, "sarvam-bulbul-v3")
            except (httpx.HTTPError, ValueError, TypeError, IndexError, KeyError):
                # Do not log provider bodies, headers or credentials.
                return self.espeak(phrase, locale)
        return self.espeak(phrase, locale)

    def synthesize(self, phrase, locale):
        return self.render(phrase, locale).payload

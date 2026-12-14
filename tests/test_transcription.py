from __future__ import annotations

import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

from piano_engine.transcription import TranscriptionModels, transcribe_stem


class FakeAudio:
    rate = 44100

    def __init__(self):
        self.samples = np.zeros(44100 * 2, dtype=np.float32)
        self.seconds = 2.0

    def at(self, rate: int) -> np.ndarray:
        return np.zeros(rate * 2, dtype=np.float32)


class FakeRetune:
    def ratio(self, audio):
        return 0.0, 0.0, 0.0, 2.0

    def resample(self, audio, ratio):
        return audio[: len(audio) // 2]


class FakeRepairer:
    def __call__(self, transcriber, audio, batch=2):
        return (
            {
                "onset": np.array([0.10, 0.30, 0.50, 0.70], dtype=np.float64),
                "offset": np.array([0.22, 0.46, 0.65, 0.95], dtype=np.float64),
                "pitch": np.array([69, 45, 80, 40], dtype=np.int64),
                "score": np.array([0.95, 0.93, 0.20, 0.99], dtype=np.float32),
            },
            {"pitch": np.array([69, 45, 80, 40], dtype=np.int64), "onset": np.array([0.10, 0.30, 0.50, 0.70], dtype=np.float64), "conf": np.array([0.80, 0.70, 0.99, 0.90], dtype=np.float32)},
            {"transcribed": 4, "kept": 3, "dropped": 1, "inserted": 0},
        )


class NeuralTranscriptionTests(unittest.TestCase):
    def test_other_stem_routes_low_notes_to_bass_and_filters_low_confidence(self) -> None:
        package = types.ModuleType("dettato")
        package.__path__ = []
        audio_module = types.ModuleType("dettato.audio")
        audio_module.load = lambda path: FakeAudio()

        models = TranscriptionModels(
            transcriber=object(),
            repairer=FakeRepairer(),
            retune=FakeRetune(),
        )
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "other.wav"
            source.write_bytes(b"mock audio")
            with patch.dict(sys.modules, {
                "dettato": package,
                "dettato.audio": audio_module,
            }):
                result = transcribe_stem(source, "other", models)

        self.assertEqual([item["midi"] for item in result["melody"]], [69])
        self.assertEqual([item["midi"] for item in result["bass"]], [45, 40])
        self.assertEqual(result["melody"][0]["velocity"], 106)
        self.assertEqual(result["stats"]["accepted"], 3)

    def test_tuning_correction_maps_notes_back_to_source_timeline(self) -> None:
        package = types.ModuleType("dettato")
        package.__path__ = []
        audio_module = types.ModuleType("dettato.audio")
        audio_module.load = lambda path: FakeAudio()
        models = TranscriptionModels(
            transcriber=object(),
            repairer=FakeRepairer(),
            retune=FakeRetune(),
        )
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "voice.wav"
            source.write_bytes(b"mock audio")
            with patch.dict(sys.modules, {
                "dettato": package,
                "dettato.audio": audio_module,
            }):
                result = transcribe_stem(source, "vocal", models)

        # The retune ratio is 2, so the first event's 0.10s onset maps to 0.20s.
        self.assertAlmostEqual(result["melody"][0]["start"], 0.20, places=3)
        self.assertEqual(result["melody"][0]["velocity"], 106)
        self.assertEqual(result["bass"], [])


    def test_inserted_note_uses_stem_median_velocity_when_pitch_has_no_match(self) -> None:
        class InsertedRepairer:
            def __call__(self, transcriber, audio, batch=2):
                return (
                    {
                        "onset": np.array([0.10], dtype=np.float64),
                        "offset": np.array([0.35], dtype=np.float64),
                        "pitch": np.array([72], dtype=np.int64),
                        "score": np.array([0.92], dtype=np.float32),
                        "inserted": np.array([True], dtype=bool),
                    },
                    {
                        "pitch": np.array([69, 45], dtype=np.int64),
                        "onset": np.array([0.10, 0.30], dtype=np.float64),
                        "conf": np.array([0.80, 0.30], dtype=np.float32),
                    },
                    {"transcribed": 2, "kept": 1, "dropped": 1, "inserted": 1},
                )

        package = types.ModuleType("dettato")
        package.__path__ = []
        audio_module = types.ModuleType("dettato.audio")
        audio_module.load = lambda path: FakeAudio()
        models = TranscriptionModels(
            transcriber=object(),
            repairer=InsertedRepairer(),
            retune=FakeRetune(),
        )

        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "voice.wav"
            source.write_bytes(b"mock audio")
            with patch.dict(sys.modules, {
                "dettato": package,
                "dettato.audio": audio_module,
            }):
                result = transcribe_stem(source, "vocal", models)

        self.assertEqual(len(result["melody"]), 1)
        self.assertTrue(result["melody"][0]["inserted"])
        self.assertEqual(result["melody"][0]["velocity"], 79)
        self.assertEqual(result["stats"]["inserted"], 1)

    def test_rejects_unknown_stem_role(self) -> None:
        with self.assertRaises(ValueError):
            transcribe_stem("missing.wav", "drums", object())


if __name__ == "__main__":
    unittest.main()

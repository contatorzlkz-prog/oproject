from __future__ import annotations

import unittest

from piano_engine.arrangement import build_piano_arrangement


class ArrangementTests(unittest.TestCase):
    def test_fuses_stems_and_merges_duplicate_same_pitch_notes(self) -> None:
        vocals = {
            "melody": [
                {"midi": 69, "note": "A4", "start": 0.10, "duration": 0.70, "velocity": 94}
            ]
        }
        accompaniment = {
            "melody": [
                {"midi": 69, "note": "A4", "start": 0.12, "duration": 0.68, "velocity": 88},
                {"midi": 72, "note": "C5", "start": 0.10, "duration": 0.70, "velocity": 90},
            ],
            "bass": [
                {"midi": 45, "note": "A2", "start": 0.10, "duration": 0.70, "velocity": 85}
            ],
        }
        bass = {
            "bass": [
                {"midi": 45, "note": "A2", "start": 0.12, "duration": 0.68, "velocity": 91}
            ]
        }

        result = build_piano_arrangement(vocals, accompaniment, bass, duration=2.0)
        melody_notes = [event["midi"] for event in result["melody"]]
        bass_notes = [event["midi"] for event in result["bass"]]

        self.assertEqual(melody_notes.count(69), 1)
        self.assertIn(72, melody_notes)
        self.assertEqual(bass_notes.count(45), 1)
        self.assertEqual(result["note_count"], 3)

    def test_empty_stems_do_not_generate_empty_piano_file(self) -> None:
        with self.assertRaises(ValueError):
            build_piano_arrangement(
                {"melody": []},
                {"melody": [], "bass": []},
                {"bass": []},
                duration=8.0,
            )


if __name__ == "__main__":
    unittest.main()

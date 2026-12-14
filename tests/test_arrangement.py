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

    def test_fuses_same_pitch_from_different_stems_with_small_timing_offset(self) -> None:
        vocals = {
            "melody": [
                {
                    "midi": 69, "note": "A4", "start": 0.10,
                    "duration": 0.50, "velocity": 88, "confidence": 0.91,
                }
            ]
        }
        accompaniment = {
            "melody": [
                {
                    "midi": 69, "note": "A4", "start": 0.17,
                    "duration": 0.45, "velocity": 102, "confidence": 0.84,
                }
            ],
            "bass": [],
        }

        result = build_piano_arrangement(
            vocals, accompaniment, {"bass": []}, duration=1.0
        )

        self.assertEqual(len(result["melody"]), 1)
        self.assertAlmostEqual(result["melody"][0]["start"], 0.10, places=3)
        self.assertEqual(result["melody"][0]["velocity"], 102)

    def test_keeps_repeated_same_pitch_notes_in_one_stem(self) -> None:
        vocals = {
            "melody": [
                {"midi": 69, "note": "A4", "start": 0.10, "duration": 0.18, "velocity": 90},
                {"midi": 69, "note": "A4", "start": 0.34, "duration": 0.18, "velocity": 94},
            ]
        }

        result = build_piano_arrangement(
            vocals, {"melody": [], "bass": []}, {"bass": []}, duration=1.0
        )

        self.assertEqual(len(result["melody"]), 2)
        self.assertEqual([event["start"] for event in result["melody"]], [0.10, 0.34])


    def test_cross_stem_duplicate_does_not_swallow_repeat_from_original_stem(self) -> None:
        vocals = {
            "melody": [
                {"midi": 69, "note": "A4", "start": 0.10, "duration": 0.70, "velocity": 90},
                {"midi": 69, "note": "A4", "start": 0.45, "duration": 0.10, "velocity": 94},
            ]
        }
        accompaniment = {
            "melody": [
                {"midi": 69, "note": "A4", "start": 0.12, "duration": 0.68, "velocity": 86}
            ],
            "bass": [],
        }

        result = build_piano_arrangement(
            vocals, accompaniment, {"bass": []}, duration=1.0
        )

        self.assertEqual(len(result["melody"]), 2)
        self.assertEqual([event["start"] for event in result["melody"]], [0.10, 0.45])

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

from __future__ import annotations

import unittest

import numpy as np

from piano_engine.harmony import analyze_harmony, apply_harmonic_foundation


class HarmonicFoundationTests(unittest.TestCase):
    def make_progression_scores(self) -> tuple[np.ndarray, np.ndarray]:
        sample_rate = 11025
        hop = 256
        duration = 5.0
        frame_count = int(duration * sample_rate / hop)
        notes = np.arange(28, 93)
        scores = np.zeros((frame_count, len(notes)), dtype=np.float32)

        progression = [
            (0.0, 1.25, (60, 64, 67), 36),   # C major / C bass
            (1.25, 2.50, (53, 57, 60), 41),  # F major / F bass
            (2.50, 3.75, (55, 59, 62), 43),  # G major / G bass
            (3.75, 5.0, (60, 64, 67), 36),   # C major / C bass
        ]
        for start, end, chord_notes, bass_note in progression:
            first = int(start * sample_rate / hop)
            last = min(frame_count, int(end * sample_rate / hop))
            for note in chord_notes:
                scores[first:last, note - int(notes[0])] = 1.0
            scores[first:last, bass_note - int(notes[0])] = 0.85
        return scores, notes

    def test_detects_stable_diatonic_chord_progression(self) -> None:
        scores, notes = self.make_progression_scores()
        harmony = analyze_harmony(
            scores,
            notes,
            hop_seconds=256 / 11025,
            duration=5.0,
        )
        labels = {chord["label"] for chord in harmony["chords"]}
        self.assertIn("C", labels)
        self.assertTrue(labels.intersection({"F", "F/A", "Dm"}))
        self.assertTrue(labels.intersection({"G", "G/B", "Em"}))
        self.assertGreaterEqual(len(harmony["chords"]), 3)
        self.assertIsNotNone(harmony["key"])
        self.assertIn(harmony["mode"], {"major", "minor"})

    def test_foundation_builds_block_chords_and_root_bass(self) -> None:
        harmony = {
            "key": "C",
            "mode": "major",
            "chords": [
                {
                    "root": 0,
                    "quality": "major",
                    "label": "C",
                    "start": 0.0,
                    "duration": 1.5,
                    "confidence": 0.9,
                    "pitch_classes": [0, 4, 7],
                },
                {
                    "root": 7,
                    "quality": "major",
                    "label": "G",
                    "start": 1.5,
                    "duration": 1.5,
                    "confidence": 0.9,
                    "pitch_classes": [7, 11, 2],
                },
            ],
        }
        melody, bass, metrics = apply_harmonic_foundation([], [], harmony)
        self.assertEqual(metrics["generated_chord_notes"], 6)
        self.assertEqual(metrics["generated_bass_notes"], 2)
        self.assertEqual(len(melody), 6)
        self.assertEqual(len(bass), 2)
        self.assertEqual(
            {event["midi"] % 12 for event in melody[:3]},
            {0, 4, 7},
        )
        self.assertEqual([event["midi"] for event in bass], [36, 43])
        self.assertTrue(all(event["inserted"] for event in melody + bass))

    def test_chord_prior_removes_weak_random_notes_but_keeps_strong_passing_tone(self) -> None:
        harmony = {
            "key": "C",
            "mode": "major",
            "chords": [
                {
                    "root": 0,
                    "quality": "major",
                    "label": "C",
                    "start": 0.0,
                    "duration": 2.0,
                    "confidence": 0.85,
                    "pitch_classes": [0, 4, 7],
                },
            ],
        }
        detected_melody = [
            {"midi": 60, "start": 0.2, "duration": 0.6, "confidence": 0.55},
            {"midi": 61, "start": 0.3, "duration": 0.5, "confidence": 0.38},
            {"midi": 62, "start": 0.5, "duration": 0.2, "confidence": 0.90},
        ]
        detected_bass = [
            {"midi": 36, "start": 0.0, "duration": 0.8, "confidence": 0.8},
            {"midi": 38, "start": 0.1, "duration": 0.8, "confidence": 0.7},
        ]
        melody, bass, metrics = apply_harmonic_foundation(
            detected_melody,
            detected_bass,
            harmony,
        )
        original_melody_pitches = {
            event["midi"] for event in melody if not event.get("inserted")
        }
        original_bass_pitches = {
            event["midi"] for event in bass if not event.get("inserted")
        }
        self.assertIn(60, original_melody_pitches)
        self.assertIn(62, original_melody_pitches)
        self.assertNotIn(61, original_melody_pitches)
        self.assertEqual(original_bass_pitches, {36})
        self.assertEqual(metrics["filtered_melody_notes"], 1)
        self.assertEqual(metrics["filtered_bass_notes"], 1)

    def test_upper_voice_chord_stack_without_low_register_support_is_not_a_base(self) -> None:
        notes = np.arange(28, 93)
        scores = np.zeros((150, len(notes)), dtype=np.float32)
        # Even a complete upper-register triad should not create an invented
        # left-hand foundation when no independent low-register support exists.
        for note, amplitude in ((60, 1.0), (64, 0.95), (67, 0.90)):
            scores[:, note - int(notes[0])] = amplitude
        harmony = analyze_harmony(
            scores,
            notes,
            hop_seconds=256 / 11025,
            duration=3.5,
        )
        self.assertEqual(harmony["chords"], [])
        self.assertIsNone(harmony["key"])

    def test_no_chord_evidence_does_not_invent_a_progression(self) -> None:
        notes = np.arange(28, 93)
        scores = np.zeros((120, len(notes)), dtype=np.float32)
        harmony = analyze_harmony(
            scores,
            notes,
            hop_seconds=256 / 11025,
            duration=2.5,
        )
        self.assertEqual(harmony["chords"], [])
        self.assertIsNone(harmony["key"])


if __name__ == "__main__":
    unittest.main()

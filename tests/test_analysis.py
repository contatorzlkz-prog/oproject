from __future__ import annotations

import tempfile
import unittest
import wave
from pathlib import Path

import mido
import numpy as np

from piano_engine.analysis import (
    _frames_to_events,
    _select_frame_notes,
    _stabilize_pitch_evidence,
    analyze_audio,
    detect_percussion_onsets,
)
from piano_engine.midi import write_piano_midi


class PianoEngineTests(unittest.TestCase):
    def make_test_audio(self, destination: Path) -> None:
        sample_rate = 11025
        times = np.arange(int(sample_rate * 3.0), dtype=np.float32) / sample_rate
        signal = np.zeros_like(times)

        def add_note(note: int, start: float, end: float, amplitude: float) -> None:
            frequency = 440.0 * (2.0 ** ((note - 69) / 12.0))
            active = (times >= start) & (times < end)
            local = times[active] - start
            envelope = np.minimum(1.0, local / 0.025) * np.minimum(1.0, (end - times[active]) / 0.06)
            tone = sum(
                np.sin(2 * np.pi * frequency * harmonic * local) / (harmonic ** 1.25)
                for harmonic in range(1, 6)
            )
            signal[active] += amplitude * envelope * tone

        # A4-C5-E5 chord plus A2 bass must be recognized at the same time.
        for note, amplitude in ((69, 0.24), (72, 0.24), (76, 0.24)):
            add_note(note, 0.50, 1.35, amplitude)
        add_note(45, 0.50, 1.35, 0.35)

        # A second chord and bass change later in the sample.
        for note, amplitude in ((74, 0.28), (77, 0.22), (81, 0.20)):
            add_note(note, 1.55, 2.35, amplitude)
        add_note(48, 1.55, 2.35, 0.33)

        pcm = (np.clip(signal, -1.0, 1.0) * 32767).astype("<i2")
        with wave.open(str(destination), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(sample_rate)
            output.writeframes(pcm.tobytes())

    def make_notes_audio(
        self,
        destination: Path,
        notes: list[tuple[int, float, float, float]],
        duration: float = 1.8,
    ) -> None:
        sample_rate = 11025
        times = np.arange(int(sample_rate * duration), dtype=np.float32) / sample_rate
        signal = np.zeros_like(times)
        for note, start, end, amplitude in notes:
            frequency = 440.0 * (2.0 ** ((note - 69) / 12.0))
            active = (times >= start) & (times < end)
            local = times[active] - start
            envelope = (
                np.minimum(1.0, local / 0.012)
                * np.minimum(1.0, (end - times[active]) / 0.025)
            )
            tone = sum(
                np.sin(2 * np.pi * frequency * harmonic * local)
                / (harmonic ** 1.2)
                for harmonic in range(1, 6)
            )
            signal[active] += amplitude * envelope * tone

        pcm = (np.clip(signal, -1.0, 1.0) * 32767).astype("<i2")
        with wave.open(str(destination), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(sample_rate)
            output.writeframes(pcm.tobytes())

    def test_temporal_median_removes_single_frame_pitch_spike(self) -> None:
        scores = np.zeros((9, 4), dtype=np.float32)
        fundamentals = np.zeros_like(scores)
        # A sustained pitch remains present; an unrelated one-frame peak vanishes.
        scores[2:7, 0] = 4.0
        fundamentals[2:7, 0] = 0.8
        scores[4, 2] = 9.0
        fundamentals[4, 2] = 0.9

        stable_scores, stable_fundamentals = _stabilize_pitch_evidence(
            scores, fundamentals
        )
        self.assertGreater(float(stable_scores[4, 0]), 0.0)
        self.assertEqual(float(stable_scores[4, 2]), 0.0)
        self.assertEqual(float(stable_fundamentals[4, 2]), 0.0)

    def test_recent_note_hysteresis_preserves_a_sustained_candidate(self) -> None:
        notes = np.arange(28, 93)
        scores = np.zeros(len(notes), dtype=np.float32)
        fundamentals = np.zeros_like(scores)
        scores[64 - 28] = 1.0
        fundamentals[64 - 28] = 1.0
        scores[60 - 28] = 0.39
        fundamentals[60 - 28] = 0.85

        cold_selection, _ = _select_frame_notes(
            scores, fundamentals, notes,
            low_note=55, high_note=88, maximum=4, relative_floor=0.40,
        )
        stable_selection, _ = _select_frame_notes(
            scores, fundamentals, notes,
            low_note=55, high_note=88, maximum=4, relative_floor=0.40,
            recent_note_counts={60: 2},
        )
        self.assertNotIn(60, cold_selection)
        self.assertIn(60, stable_selection)

    def test_short_weak_events_are_rejected_but_strong_attacks_survive(self) -> None:
        frames = [set() for _ in range(12)]
        strengths = [{} for _ in range(12)]
        for frame_index in range(3, 8):
            frames[frame_index].update({60, 64})
            strengths[frame_index][60] = 0.45
            strengths[frame_index][64] = 0.95

        events = _frames_to_events(
            frames,
            strengths,
            hop_seconds=256 / 11025,
            minimum_duration=0.075,
            onset_correction=0.0,
            release_correction=0.0,
            velocity_base=70,
            short_note_confidence=0.58,
        )
        detected = {event["midi"] for event in events}
        self.assertNotIn(60, detected)
        self.assertIn(64, detected)

    def test_supported_gap_filling_requires_reliable_edges(self) -> None:
        from piano_engine.analysis import _fill_supported_gaps

        active = np.array([False, True, False, False, True, False])
        unreliable = np.array([0.0, 0.9, 0.0, 0.0, 0.4, 0.0])
        reliable = np.array([0.0, 0.9, 0.0, 0.0, 0.9, 0.0])
        self.assertFalse(_fill_supported_gaps(active, unreliable)[2])
        filled = _fill_supported_gaps(active, reliable)
        self.assertTrue(filled[2])
        self.assertTrue(filled[3])

    def test_full_profile_covers_lower_midrange_and_deeper_bass(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "midrange.wav"
            self.make_notes_audio(
                audio_path,
                [
                    (55, 0.35, 1.25, 0.22),  # G3
                    (57, 0.35, 1.25, 0.20),  # A3
                    (41, 0.35, 1.25, 0.28),  # F2
                ],
            )
            result = analyze_audio(audio_path)
            upper = {event["midi"] for event in result["melody"]}
            lower = {event["midi"] for event in result["bass"]}
            self.assertTrue({55, 57}.issubset(upper))
            self.assertIn(41, lower)

    def test_short_melodic_notes_are_not_removed_by_long_duration_gate(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "short-notes.wav"
            self.make_notes_audio(
                audio_path,
                [
                    (74, 0.30, 0.415, 0.28),
                    (76, 0.58, 0.695, 0.26),
                ],
                duration=1.2,
            )
            result = analyze_audio(audio_path)
            detected = {event["midi"] for event in result["melody"]}
            self.assertTrue({74, 76}.issubset(detected))
            self.assertTrue(all(0.0 <= event["confidence"] <= 1.0 for event in result["melody"]))

    def test_polyphonic_melody_and_bass_overlap(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "chord.wav"
            self.make_test_audio(audio_path)
            reports: list[tuple[str, int]] = []
            result = analyze_audio(audio_path, lambda stage, value: reports.append((stage, value)))

            melody = result["melody"]
            bass = result["bass"]
            melody_notes = {event["midi"] for event in melody}
            bass_notes = {event["midi"] for event in bass}
            self.assertTrue({69, 72, 76}.intersection(melody_notes))
            self.assertTrue({45, 48}.intersection(bass_notes))

            overlaps = [
                (upper, lower)
                for upper in melody
                for lower in bass
                if upper["start"] < lower["start"] + lower["duration"]
                and lower["start"] < upper["start"] + upper["duration"]
            ]
            self.assertGreater(len(overlaps), 0)
            self.assertGreaterEqual(result["average_simultaneous_notes"], 2.0)
            self.assertIn("native mixed-audio", result["method"])
            self.assertIn(("hpss", 100), reports)
            self.assertIn(("tracking", 100), reports)
            self.assertTrue(all(0.0 <= event["confidence"] <= 1.0 for event in melody + bass))

    def test_single_vocal_like_harmonic_stack_does_not_become_a_chord(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "vocal-harmonics.wav"
            sample_rate = 11025
            times = np.arange(int(sample_rate * 2.0), dtype=np.float32) / sample_rate
            signal = np.zeros_like(times)
            active = (times >= 0.30) & (times < 1.70)
            local = times[active] - 0.30
            # A single A3-like source whose upper partials are stronger than
            # F0, as commonly happens with vocal formants.
            amplitudes = (0.16, 0.22, 0.19, 0.13, 0.08, 0.05)
            voice = sum(
                amplitude * np.sin(2 * np.pi * 220.0 * harmonic * local)
                for harmonic, amplitude in enumerate(amplitudes, start=1)
            )
            envelope = np.minimum(1.0, local / 0.05) * np.minimum(
                1.0, (1.40 - local) / 0.12
            )
            signal[active] = voice * envelope
            pcm = (np.clip(signal, -1.0, 1.0) * 32767).astype("<i2")
            with wave.open(str(audio_path), "wb") as output:
                output.setnchannels(1)
                output.setsampwidth(2)
                output.setframerate(sample_rate)
                output.writeframes(pcm.tobytes())

            result = analyze_audio(audio_path)
            middle_notes = {
                event["midi"]
                for event in result["melody"]
                if event["start"] < 1.45
                and event["start"] + event["duration"] > 0.45
            }
            self.assertLessEqual(
                len(middle_notes), 1,
                f"One harmonic source produced false simultaneous notes: {middle_notes}",
            )
            self.assertIn(57, middle_notes)

    def test_independent_octave_note_survives_harmonic_suppression(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "independent-octave.wav"
            self.make_notes_audio(
                audio_path,
                [
                    (57, 0.30, 1.40, 0.08),
                    (69, 0.30, 1.40, 0.32),
                    (72, 0.30, 1.40, 0.22),
                    (76, 0.30, 1.40, 0.20),
                ],
            )
            result = analyze_audio(audio_path)
            detected = {event["midi"] for event in result["melody"]}
            self.assertIn(69, detected)
            self.assertTrue({72, 76}.issubset(detected))

    def test_vocal_profile_only_tracks_melodic_notes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "vocal-profile.wav"
            self.make_test_audio(audio_path)
            result = analyze_audio(audio_path, profile="vocal")
            detected = {event["midi"] for event in result["melody"]}
            self.assertTrue({69, 72, 76}.intersection(detected))
            self.assertEqual(result["bass"], [])

    def test_bass_profile_only_tracks_low_notes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "bass-profile.wav"
            self.make_test_audio(audio_path)
            result = analyze_audio(audio_path, profile="bass")
            detected = {event["midi"] for event in result["bass"]}
            self.assertTrue({45, 48}.intersection(detected))
            self.assertEqual(result["melody"], [])

    def test_rhythm_analysis_reports_completion_without_a_model(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "mixed-audio.wav"
            self.make_test_audio(audio_path)
            reports: list[tuple[str, int]] = []
            onsets = detect_percussion_onsets(
                audio_path,
                progress=lambda stage, value: reports.append((stage, value)),
            )
            self.assertIsInstance(onsets, list)
            self.assertIn(("percussion", 100), reports)

    def test_midi_places_all_notes_on_one_instrument_channel(self) -> None:
        melody = [
            {"midi": 69, "start": 0.20, "duration": 0.60, "velocity": 100},
            {"midi": 72, "start": 0.20, "duration": 0.60, "velocity": 95},
        ]
        bass = [{"midi": 45, "start": 0.20, "duration": 0.70, "velocity": 88}]
        with tempfile.TemporaryDirectory() as directory:
            midi_path = write_piano_midi(Path(directory) / "test.mid", melody, bass)
            parsed = mido.MidiFile(midi_path)
            self.assertEqual(len(parsed.tracks), 2)  # tempo + one piano track
            note_ons = [
                message
                for track in parsed.tracks
                for message in track
                if message.type == "note_on" and message.velocity > 0
            ]
            self.assertEqual(len(note_ons), 3)
            self.assertEqual({message.channel for message in note_ons}, {0})
            self.assertEqual({message.note for message in note_ons}, {45, 69, 72})


    def test_midi_clamps_notes_to_original_song_duration(self) -> None:
        melody = [
            {"midi": 69, "start": 9.8, "duration": 1.0, "velocity": 90},
            {"midi": 72, "start": 10.2, "duration": 0.5, "velocity": 90},
        ]
        with tempfile.TemporaryDirectory() as directory:
            path = write_piano_midi(
                Path(directory) / "clamped.mid", melody, [], duration=10.0
            )
            parsed = mido.MidiFile(path)
            absolute_ticks = 0
            note_off_ticks: list[int] = []
            note_on_notes: list[int] = []
            for message in parsed.tracks[1]:
                absolute_ticks += message.time
                if message.type == "note_on" and message.velocity > 0:
                    note_on_notes.append(message.note)
                elif message.type == "note_off":
                    note_off_ticks.append(absolute_ticks)
            self.assertEqual(note_on_notes, [69])
            self.assertTrue(note_off_ticks)
            self.assertLessEqual(max(note_off_ticks), 9600)


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import tempfile
import unittest
import wave
from pathlib import Path

import mido
import numpy as np

from piano_engine.analysis import analyze_audio
from piano_engine.midi import write_piano_midi


class AnalysisTests(unittest.TestCase):
    def make_test_audio(self, destination: Path) -> None:
        sample_rate = 11025
        times = np.arange(int(sample_rate * 2.5), dtype=np.float32) / sample_rate
        signal = np.zeros_like(times)

        def add_note(note: int, start: float, end: float, amplitude: float) -> None:
            frequency = 440.0 * (2.0 ** ((note - 69) / 12.0))
            active = (times >= start) & (times < end)
            local = times[active] - start
            envelope = np.minimum(1.0, local / 0.025) * np.minimum(1.0, (end - times[active]) / 0.07)
            tone = sum(
                (amplitude / (harmonic ** 1.25))
                * np.sin(2 * np.pi * frequency * harmonic * local)
                for harmonic in range(1, 5)
            )
            signal[active] += envelope * tone

        add_note(69, 0.10, 0.80, 0.55)  # A4, principal
        add_note(72, 0.10, 0.80, 0.32)  # C5, acorde secundário
        add_note(45, 0.10, 0.80, 0.50)  # A2, baixo
        add_note(74, 1.00, 1.70, 0.52)  # D5, principal seguinte
        add_note(48, 1.00, 1.70, 0.50)  # C3, baixo seguinte

        pcm = (np.clip(signal, -1.0, 1.0) * 32767).astype("<i2")
        with wave.open(str(destination), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(sample_rate)
            output.writeframes(pcm.tobytes())

    def test_tracks_one_lead_line_and_one_bass_line(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "fixture.wav"
            self.make_test_audio(audio_path)
            result = analyze_audio(audio_path)

            melody_notes = {event["midi"] for event in result["melody"]}
            bass_notes = {event["midi"] for event in result["bass"]}

            self.assertIn(69, melody_notes)
            self.assertIn(74, melody_notes)
            self.assertNotIn(72, melody_notes)
            self.assertIn(45, bass_notes)
            self.assertIn(48, bass_notes)
            self.assertLessEqual(len(result["melody"]), 2)
            self.assertLessEqual(len(result["bass"]), 2)
            self.assertTrue(all(event["velocity"] >= 100 for event in result["melody"] + result["bass"]))

    def test_midi_uses_separate_channels_and_louder_velocity(self) -> None:
        melody = [{"midi": 69, "start": 0.2, "duration": 0.5, "velocity": 110}]
        bass = [{"midi": 45, "start": 0.2, "duration": 0.5, "velocity": 106}]
        with tempfile.TemporaryDirectory() as directory:
            midi_path = write_piano_midi(Path(directory) / "test.mid", melody, bass)
            parsed = mido.MidiFile(midi_path)
            note_ons = [
                message
                for track in parsed.tracks
                for message in track
                if message.type == "note_on" and message.velocity > 0
            ]
            self.assertEqual(len(note_ons), 2)
            self.assertTrue(all(message.velocity >= 100 for message in note_ons))
            self.assertEqual({message.channel for message in note_ons}, {0, 1})

    def test_progress_and_coverage_are_reported(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "fixture.wav"
            self.make_test_audio(audio_path)
            reports: list[tuple[str, int]] = []
            result = analyze_audio(
                audio_path,
                progress=lambda stage, percent: reports.append((stage, percent)),
            )
            self.assertTrue(any(stage == "melody" for stage, _ in reports))
            self.assertTrue(any(stage == "bass" for stage, _ in reports))
            self.assertGreater(result["coverage"]["melody"], 0.5)
            self.assertGreater(result["coverage"]["bass"], 0.5)


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from piano_engine.analysis import analyze_audio
from piano_engine.midi import write_piano_midi


class AnalysisTests(unittest.TestCase):
    def make_test_audio(self, destination: Path) -> None:
        sample_rate = 22050
        times = np.arange(int(sample_rate * 2.5), dtype=np.float32) / sample_rate
        signal = np.zeros_like(times)

        def add_note(note: int, start: float, end: float, amplitude: float) -> None:
            frequency = 440.0 * (2.0 ** ((note - 69) / 12.0))
            active = (times >= start) & (times < end)
            local = times[active] - start
            envelope = np.exp(-2.2 * local)
            tone = sum(
                (amplitude / (harmonic ** 1.25))
                * np.sin(2 * np.pi * frequency * harmonic * local)
                for harmonic in range(1, 5)
            )
            signal[active] += envelope * tone

        # A4 + C5 chord over A2, followed by D5 over C3.
        add_note(69, 0.10, 0.80, 0.55)
        add_note(72, 0.10, 0.80, 0.40)
        add_note(45, 0.10, 0.80, 0.60)
        add_note(74, 1.00, 1.70, 0.50)
        add_note(48, 1.00, 1.70, 0.60)

        pcm = (np.clip(signal, -1.0, 1.0) * 32767).astype("<i2")
        with wave.open(str(destination), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(sample_rate)
            output.writeframes(pcm.tobytes())

    def test_finds_multiple_simultaneous_melody_notes_and_bass(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "chord.wav"
            self.make_test_audio(audio_path)
            result = analyze_audio(audio_path)

            melody_notes = {event["midi"] for event in result["melody"]}
            bass_notes = {event["midi"] for event in result["bass"]}

            self.assertIn(69, melody_notes)
            self.assertIn(72, melody_notes)
            self.assertIn(74, melody_notes)
            self.assertIn(45, bass_notes)
            self.assertIn(48, bass_notes)
            self.assertNotIn(60, melody_notes)

    def test_writes_midi_with_separate_melody_and_bass_tracks(self) -> None:
        melody = [{"midi": 69, "start": 0.2, "duration": 0.5, "velocity": 80}]
        bass = [{"midi": 45, "start": 0.2, "duration": 0.5, "velocity": 80}]
        with tempfile.TemporaryDirectory() as directory:
            midi_path = write_piano_midi(Path(directory) / "test.mid", melody, bass)
            self.assertTrue(midi_path.exists())
            self.assertGreater(midi_path.stat().st_size, 100)

    def test_progress_reports_both_analysis_stages(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_path = Path(directory) / "chord.wav"
            self.make_test_audio(audio_path)
            reports: list[tuple[str, int]] = []
            analyze_audio(audio_path, progress=lambda stage, percent: reports.append((stage, percent)))
            self.assertTrue(any(stage == "melody" for stage, _ in reports))
            self.assertTrue(any(stage == "bass" for stage, _ in reports))


if __name__ == "__main__":
    unittest.main()

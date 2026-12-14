from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import mido

from piano_engine.validation import validate_midi_file


class ExportValidationTests(unittest.TestCase):
    def test_accepts_midi_with_paired_note_events(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "valid.mid"
            midi = mido.MidiFile()
            track = mido.MidiTrack()
            midi.tracks.append(track)
            track.append(mido.Message("note_on", channel=0, note=69, velocity=90, time=0))
            track.append(mido.Message("note_off", channel=0, note=69, velocity=0, time=480))
            midi.save(path)

            result = validate_midi_file(path)
            self.assertEqual(result["notes"], 1)

    def test_rejects_midi_without_notes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "empty.mid"
            midi = mido.MidiFile()
            midi.tracks.append(mido.MidiTrack())
            midi.save(path)
            with self.assertRaises(RuntimeError):
                validate_midi_file(path)


if __name__ == "__main__":
    unittest.main()

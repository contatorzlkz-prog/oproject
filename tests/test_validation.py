from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import mido

from piano_engine.validation import (
    _frame_rate_value,
    validate_audio_preview,
    validate_export_bundle,
    validate_midi_file,
)


class ExportValidationTests(unittest.TestCase):
    def _make_valid_midi(self, path: Path) -> None:
        midi = mido.MidiFile()
        track = mido.MidiTrack()
        midi.tracks.append(track)
        track.append(mido.Message("note_on", channel=0, note=69, velocity=90, time=0))
        track.append(mido.Message("note_off", channel=0, note=69, velocity=0, time=480))
        midi.save(path)

    def _valid_probes(self) -> tuple[dict, dict]:
        audio = {
            "format": {"duration": "10.0"},
            "streams": [{
                "codec_type": "audio",
                "codec_name": "mp3",
                "duration": "10.0",
                "start_time": "0.0",
                "sample_rate": "48000",
                "channels": 2,
            }],
        }
        video = {
            "format": {"duration": "10.0"},
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "h264",
                    "duration": "10.0",
                    "start_time": "0.0",
                    "width": 720,
                    "height": 1280,
                    "avg_frame_rate": "30/1",
                },
                {
                    "codec_type": "audio",
                    "codec_name": "aac",
                    "duration": "10.0",
                    "start_time": "0.0",
                    "sample_rate": "48000",
                    "channels": 2,
                },
            ],
        }
        return audio, video

    def test_accepts_midi_with_paired_note_events(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "valid.mid"
            self._make_valid_midi(path)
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

    def test_parses_video_frame_rate(self) -> None:
        self.assertEqual(_frame_rate_value("30/1"), 30.0)
        self.assertEqual(_frame_rate_value("0/0"), 0.0)
        self.assertEqual(_frame_rate_value("unknown"), 0.0)

    def test_mp3_preview_is_checked_before_a_video_exists(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            midi_path = root / "piano.mid"
            audio_path = root / "piano.mp3"
            self._make_valid_midi(midi_path)
            audio_path.write_bytes(b"a" * 8192)
            audio_probe, _ = self._valid_probes()
            with (
                patch("piano_engine.validation._probe", return_value=audio_probe),
                patch("piano_engine.validation._check_audio_level", return_value=-1.0),
            ):
                report = validate_audio_preview(
                    midi_path, audio_path, "ffmpeg", "ffprobe", 10.0
                )
            self.assertEqual(report["mp3_duration"], 10.0)
            self.assertEqual(report["midi_notes"], 1)

    def test_preview_rejects_a_soundfont_tail_outside_source_duration(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            midi_path = root / "piano.mid"
            audio_path = root / "piano.mp3"
            self._make_valid_midi(midi_path)
            audio_path.write_bytes(b"a" * 8192)
            audio_probe, _ = self._valid_probes()
            audio_probe["format"]["duration"] = "13.3"
            with (
                patch("piano_engine.validation._probe", return_value=audio_probe),
                self.assertRaisesRegex(RuntimeError, "duração de MP3"),
            ):
                validate_audio_preview(
                    midi_path, audio_path, "ffmpeg", "ffprobe", 10.0
                )

    def test_bundle_validation_checks_all_export_streams(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            midi_path = root / "piano.mid"
            audio_path = root / "piano.mp3"
            video_path = root / "piano.mp4"
            self._make_valid_midi(midi_path)
            audio_path.write_bytes(b"a" * 8192)
            video_path.write_bytes(b"v" * 8192)
            audio_probe, video_probe = self._valid_probes()

            with (
                patch(
                    "piano_engine.validation._probe",
                    side_effect=[audio_probe, video_probe],
                ),
                patch(
                    "piano_engine.validation._check_audio_level",
                    return_value=-1.0,
                ),
            ):
                report = validate_export_bundle(
                    midi_path, audio_path, video_path,
                    "ffmpeg", "ffprobe", 10.0, "9:16",
                )

            self.assertEqual(report["audio_sample_rate"], 48000)
            self.assertEqual(report["video_frame_rate"], 30.0)
            self.assertEqual((report["video_width"], report["video_height"]), (720, 1280))

    def test_bundle_validation_rejects_wrong_audio_sample_rate(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            midi_path = root / "piano.mid"
            audio_path = root / "piano.mp3"
            video_path = root / "piano.mp4"
            self._make_valid_midi(midi_path)
            audio_path.write_bytes(b"a" * 8192)
            video_path.write_bytes(b"v" * 8192)
            audio_probe, video_probe = self._valid_probes()
            audio_probe["streams"][0]["sample_rate"] = "44100"

            with (
                patch(
                    "piano_engine.validation._probe",
                    side_effect=[audio_probe, video_probe],
                ),
                self.assertRaisesRegex(RuntimeError, "48 kHz"),
            ):
                validate_export_bundle(
                    midi_path, audio_path, video_path,
                    "ffmpeg", "ffprobe", 10.0, "9:16",
                )


if __name__ == "__main__":
    unittest.main()

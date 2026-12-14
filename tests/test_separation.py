from __future__ import annotations

import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from piano_engine.separation import separate_sources


class FakeSeparator:
    output_dir: Path
    last_kwargs: dict = {}

    def __init__(self, **kwargs):
        type(self).last_kwargs = kwargs
        self.output_dir = Path(kwargs["output_dir"])
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.loaded = False

    def load_model(self, model_filename: str) -> None:
        self.loaded = model_filename == "htdemucs_ft.yaml"

    def separate(self, input_path: str, output_names: dict[str, str]) -> list[str]:
        self.assert_input = Path(input_path).is_file()
        outputs = []
        for stem, basename in output_names.items():
            name = basename + ".wav"
            target = self.output_dir / name
            target.write_bytes(b"0" * 8192)
            outputs.append(name)
        return outputs


class SeparationTests(unittest.TestCase):
    def test_four_stems_are_found_when_separator_returns_relative_names(self) -> None:
        package = types.ModuleType("audio_separator")
        package.__path__ = []
        module = types.ModuleType("audio_separator.separator")
        module.Separator = FakeSeparator

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "audio_separator": package,
                "audio_separator.separator": module,
            }):
                stems = separate_sources(
                    input_audio=source,
                    output_dir=root / "stems",
                    model_dir=root / "models",
                )
                self.assertEqual(set(stems), {"vocals", "drums", "bass", "other"})
                self.assertTrue(all(path.is_file() for path in stems.values()))
                self.assertEqual(
                    FakeSeparator.last_kwargs["demucs_params"]["shifts"], 6
                )
                self.assertEqual(
                    FakeSeparator.last_kwargs["demucs_params"]["overlap"], 0.40
                )


if __name__ == "__main__":
    unittest.main()

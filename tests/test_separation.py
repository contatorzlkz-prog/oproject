from __future__ import annotations

import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from piano_engine.separation import separate_sources


class FakeTorch(types.ModuleType):
    def __init__(self, capability: str = "AVX2"):
        super().__init__("torch")
        self.backends = types.SimpleNamespace(
            cpu=types.SimpleNamespace(get_cpu_capability=lambda: capability),
            mkldnn=types.SimpleNamespace(enabled=True),
        )
        self.hub = types.SimpleNamespace(set_dir=lambda path: None)
        self.num_threads = None
        self.interop_threads = None

    def set_num_threads(self, value: int) -> None:
        self.num_threads = value

    def set_num_interop_threads(self, value: int) -> None:
        self.interop_threads = value


class FakeTensor:
    def cpu(self):
        return self


class FakeSeparator:
    instances = []
    fail_first = False

    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.samplerate = 44100
        type(self).instances.append(self)

    def separate_audio_file(self, source: Path):
        if type(self).fail_first and len(type(self).instances) == 1:
            raise RuntimeError("could not create a primitive descriptor")
        callback = self.kwargs.get("callback")
        if callback:
            callback({
                "models": 4,
                "model_idx_in_bag": 1,
                "shift_idx": 0,
                "segment_offset": 500,
                "audio_length": 1000,
                "state": "start",
            })
        return None, {name: FakeTensor() for name in ("vocals", "drums", "bass", "other")}


def fake_save_audio(audio, path: str, **kwargs) -> None:
    Path(path).write_bytes(b"audio" * 2000)


class SeparationTests(unittest.TestCase):
    def setUp(self) -> None:
        FakeSeparator.instances = []
        FakeSeparator.fail_first = False

    def _fake_demucs_modules(self):
        demucs_package = types.ModuleType("demucs")
        demucs_package.__path__ = []
        api_module = types.ModuleType("demucs.api")
        api_module.Separator = FakeSeparator
        api_module.save_audio = fake_save_audio
        return demucs_package, api_module

    def test_direct_demucs_exports_all_four_stems_with_cpu_defaults(self) -> None:
        torch_module = FakeTorch("AVX2")
        demucs_package, api_module = self._fake_demucs_modules()

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "torch": torch_module,
                "demucs": demucs_package,
                "demucs.api": api_module,
            }):
                stems = separate_sources(
                    input_audio=source,
                    output_dir=root / "stems",
                    model_dir=root / "models",
                )
                self.assertTrue(all(path.is_file() for path in stems.values()))

        self.assertEqual(set(stems), {"vocals", "drums", "bass", "other"})
        settings = FakeSeparator.instances[0].kwargs
        self.assertEqual(settings["model"], "htdemucs_ft")
        self.assertEqual(settings["device"], "cpu")
        self.assertEqual(settings["shifts"], 1)
        self.assertEqual(settings["overlap"], 0.25)
        self.assertTrue(settings["split"])
        self.assertEqual(settings["jobs"], 0)

    def test_legacy_cpu_disables_mkldnn_before_model_inference(self) -> None:
        torch_module = FakeTorch("DEFAULT")
        demucs_package, api_module = self._fake_demucs_modules()

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "torch": torch_module,
                "demucs": demucs_package,
                "demucs.api": api_module,
            }):
                stems = separate_sources(
                    input_audio=source,
                    output_dir=root / "stems",
                    model_dir=root / "models",
                )

        self.assertEqual(len(stems), 4)
        self.assertFalse(torch_module.backends.mkldnn.enabled)
        self.assertEqual(torch_module.num_threads, 2)
        self.assertEqual(torch_module.interop_threads, 1)

    def test_primitive_error_retries_once_without_mkldnn(self) -> None:
        torch_module = FakeTorch("AVX2")
        demucs_package, api_module = self._fake_demucs_modules()
        FakeSeparator.fail_first = True

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "torch": torch_module,
                "demucs": demucs_package,
                "demucs.api": api_module,
            }):
                stems = separate_sources(
                    input_audio=source,
                    output_dir=root / "stems",
                    model_dir=root / "models",
                )

        self.assertEqual(len(FakeSeparator.instances), 2)
        self.assertFalse(torch_module.backends.mkldnn.enabled)
        self.assertEqual(set(stems), {"vocals", "drums", "bass", "other"})

    def test_demucs_chunk_progress_is_forwarded_to_application(self) -> None:
        torch_module = FakeTorch("AVX2")
        demucs_package, api_module = self._fake_demucs_modules()
        progress_events = []

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "torch": torch_module,
                "demucs": demucs_package,
                "demucs.api": api_module,
            }):
                separate_sources(
                    input_audio=source,
                    output_dir=root / "stems",
                    model_dir=root / "models",
                    progress=lambda stage, value: progress_events.append((stage, value)),
                )

        self.assertIn(("separation", 37), progress_events)

    def test_rejects_a_separator_that_omits_a_stem(self) -> None:
        class MissingStemSeparator(FakeSeparator):
            def separate_audio_file(self, source: Path):
                return None, {"vocals": FakeTensor(), "drums": FakeTensor()}

        torch_module = FakeTorch("AVX2")
        demucs_package, api_module = self._fake_demucs_modules()
        api_module.Separator = MissingStemSeparator

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.wav"
            source.write_bytes(b"audio-data" * 1000)
            with patch.dict(sys.modules, {
                "torch": torch_module,
                "demucs": demucs_package,
                "demucs.api": api_module,
            }):
                with self.assertRaisesRegex(RuntimeError, "não retornou a faixa"):
                    separate_sources(
                        input_audio=source,
                        output_dir=root / "stems",
                        model_dir=root / "models",
                    )


if __name__ == "__main__":
    unittest.main()

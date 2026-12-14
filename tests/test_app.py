from __future__ import annotations

import sys
import unittest
from pathlib import Path

import app


class ApplicationIntegrationTests(unittest.TestCase):
    def test_app_imports_and_reports_v055(self) -> None:
        self.assertEqual(app.VERSION, "0.5.5")
        self.assertEqual(
            app.ENGINE_NAME,
            "Native DSP / HPSS + Polyphonic Temporal Tracking",
        )
        self.assertIsNotNone(app.app)

    def test_conversion_pipeline_does_not_import_external_neural_models(self) -> None:
        self.assertNotIn("piano_engine.separation", sys.modules)
        self.assertNotIn("piano_engine.transcription", sys.modules)
        self.assertNotIn("demucs", sys.modules)
        self.assertNotIn("dettato", sys.modules)

    def test_runtime_requirements_do_not_include_external_neural_models(self) -> None:
        requirements = (Path(app.ROOT) / "requirements.txt").read_text(
            encoding="utf-8"
        ).casefold()
        for package in (
            "demucs",
            "dettato",
            "torch",
            "torchaudio",
            "audio-separator",
            "onnxruntime",
        ):
            self.assertNotIn(package, requirements)

    def test_job_uses_native_analysis_function(self) -> None:
        self.assertTrue(callable(app.run_job))
        self.assertIn("analyze_audio", app.run_job.__code__.co_names)


if __name__ == "__main__":
    unittest.main()

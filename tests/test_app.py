from __future__ import annotations

import sys
import unittest

import app


class ApplicationIntegrationTests(unittest.TestCase):
    def test_app_imports_and_reports_v054(self) -> None:
        self.assertEqual(app.VERSION, "0.5.4")
        self.assertEqual(
            app.ENGINE_NAME,
            "Native DSP / HPSS + Harmonic Salience",
        )
        self.assertIsNotNone(app.app)

    def test_conversion_pipeline_does_not_import_external_neural_models(self) -> None:
        self.assertNotIn("piano_engine.separation", sys.modules)
        self.assertNotIn("piano_engine.transcription", sys.modules)
        self.assertNotIn("demucs", sys.modules)
        self.assertNotIn("dettato", sys.modules)

    def test_job_uses_native_analysis_function(self) -> None:
        self.assertTrue(callable(app.run_job))
        self.assertIn("analyze_audio", app.run_job.__code__.co_names)


if __name__ == "__main__":
    unittest.main()

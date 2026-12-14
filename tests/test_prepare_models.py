from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class PrepareModelsBootstrapTests(unittest.TestCase):
    def test_script_can_import_project_package_when_started_outside_root(self) -> None:
        root = Path(__file__).resolve().parents[1]
        script = root / "scripts" / "prepare_models.py"
        probe = (
            "import importlib.util, pathlib, sys; "
            "script = pathlib.Path(sys.argv[1]); "
            "spec = importlib.util.spec_from_file_location('prepare_models_probe', script); "
            "module = importlib.util.module_from_spec(spec); "
            "spec.loader.exec_module(module); "
            "import piano_engine; "
            "assert pathlib.Path(piano_engine.__file__).resolve().is_relative_to(script.parents[1]); "
            "print('project package import OK')"
        )

        with tempfile.TemporaryDirectory() as directory:
            result = subprocess.run(
                [sys.executable, "-c", probe, str(script)],
                cwd=directory,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )

        self.assertEqual(
            result.returncode,
            0,
            msg=result.stdout + "\n" + result.stderr,
        )
        self.assertIn("project package import OK", result.stdout)


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import unittest

import app


class ApplicationIntegrationTests(unittest.TestCase):
    def test_app_imports_and_reports_v053(self) -> None:
        self.assertEqual(app.VERSION, "0.5.3")
        self.assertIsNotNone(app.app)


if __name__ == "__main__":
    unittest.main()

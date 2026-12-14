from __future__ import annotations

import unittest

from piano_engine.synthesis import build_audio_filter


class SynthesisFilterTests(unittest.TestCase):
    def test_audio_filter_trims_soundfont_tail_to_source_duration(self) -> None:
        audio_filter = build_audio_filter(89.91)
        self.assertIn("atrim=end=89.910000", audio_filter)
        self.assertIn("asetpts=PTS-STARTPTS", audio_filter)
        self.assertIn("loudnorm=I=-14", audio_filter)

    def test_audio_filter_without_reference_duration_keeps_default_chain(self) -> None:
        audio_filter = build_audio_filter()
        self.assertNotIn("atrim", audio_filter)
        self.assertIn("acompressor=", audio_filter)


if __name__ == "__main__":
    unittest.main()

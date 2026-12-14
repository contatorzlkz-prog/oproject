from __future__ import annotations

import unittest

from piano_engine.video import (
    HIGH_NOTE,
    LOW_NOTE,
    _key_layout,
    _make_base,
    _render_frame,
)


class PianoVisualizerTests(unittest.TestCase):
    def test_keyboard_covers_full_88_key_range(self) -> None:
        white, note_rects = _key_layout(720, 0, 1000, 1280)
        self.assertEqual(set(note_rects), set(range(LOW_NOTE, HIGH_NOTE + 1)))
        self.assertEqual(len(white), 52)

    def test_vertical_and_horizontal_visualizer_frames_render(self) -> None:
        notes = [{"midi": 69, "start": 0.4, "duration": 0.8, "velocity": 96}]
        for width, height, label in (
            (720, 1280, "9:16 VERTICAL"),
            (1280, 720, "16:9 HORIZONTAL"),
        ):
            base, roll, note_rects, white_rects = _make_base(
                width, height, "PIANO", label
            )
            visible_events = [
                (float(note["start"]), float(note["start"] + note["duration"]),
                 int(note["midi"]), int(note["velocity"]), False)
                for note in notes
            ]
            frame = _render_frame(
                base, roll, note_rects, white_rects,
                visible_events, 0.0, 4.0,
            )
            self.assertEqual(frame.size, (width, height))


if __name__ == "__main__":
    unittest.main()

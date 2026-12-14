from __future__ import annotations

import math
import os
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ProgressCallback = Callable[[str, int], None]
FPS = 30
LOW_NOTE = 21
HIGH_NOTE = 108

# Restrained navy/cyan palette. Melody and bass use two tones of the same
# family so dense passages remain readable instead of looking multicoloured.
BACKGROUND = (7, 12, 19)
PANEL = (11, 18, 28)
GRID = (19, 31, 44)
OCTAVE_GRID = (35, 58, 76)
ACCENT = (83, 184, 224)
MELODY = (77, 166, 207)
MELODY_EDGE = (147, 217, 241)
BASS = (37, 109, 145)
BASS_EDGE = (94, 168, 194)
KEY_WHITE = (225, 233, 239)
KEY_BLACK = (18, 27, 38)


@lru_cache(maxsize=32)
def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = []
    if os.name == "nt":
        candidates.append(r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf")
    candidates.extend([
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
    ])
    for candidate in candidates:
        if Path(candidate).is_file():
            try:
                return ImageFont.truetype(candidate, size=size)
            except OSError:
                pass
    return ImageFont.load_default()


def _key_layout(
    width: int,
    x0: int,
    y0: int,
    y1: int,
) -> tuple[
    list[tuple[int, int, int, int, int]],
    dict[int, tuple[int, int, int, int]],
]:
    white_classes = (0, 2, 4, 5, 7, 9, 11)
    white_notes = [
        note for note in range(LOW_NOTE, HIGH_NOTE + 1)
        if note % 12 in white_classes
    ]
    white_width = width / len(white_notes)
    white_rects: list[tuple[int, int, int, int, int]] = []
    note_rects: dict[int, tuple[int, int, int, int]] = {}
    white_index = 0

    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 in white_classes:
            left = int(round(x0 + white_index * white_width))
            right = int(round(x0 + (white_index + 1) * white_width))
            note_rects[note] = (left, y0, right, y1)
            white_rects.append((left, y0, right, y1, note))
            white_index += 1
            continue

        previous_white = note - 1
        while previous_white >= LOW_NOTE and previous_white not in note_rects:
            previous_white -= 1
        if previous_white in note_rects:
            left = note_rects[previous_white][2] - int(white_width * 0.34)
            right = left + max(3, int(white_width * 0.68))
            note_rects[note] = (
                left, y0, right, y0 + int((y1 - y0) * 0.61)
            )

    return white_rects, note_rects


def _make_base(
    width: int,
    height: int,
    title: str,
    format_label: str,
) -> tuple[
    Image.Image,
    tuple[int, int, int, int],
    dict[int, tuple[int, int, int, int]],
    list[tuple[int, int, int, int, int]],
]:
    image = Image.new("RGB", (width, height), BACKGROUND)
    draw = ImageDraw.Draw(image)

    top = max(46, int(height * 0.058))
    keyboard_height = max(94, int(height * 0.145))
    roll = (0, top, width, height - keyboard_height)
    key_top = height - keyboard_height
    white_rects, note_rects = _key_layout(width, 0, key_top, height)

    draw.rectangle((0, 0, width, top), fill=PANEL)
    accent_width = max(3, int(width * 0.004))
    draw.rounded_rectangle(
        (int(width * 0.035), int(top * 0.26),
         int(width * 0.035) + accent_width, int(top * 0.73)),
        radius=2, fill=ACCENT,
    )
    draw.text(
        (int(width * 0.05), int(top * 0.27)),
        title,
        font=_font(max(13, height // 72), True),
        fill=(222, 233, 241),
    )
    draw.text(
        (width - int(width * 0.17), int(top * 0.32)),
        format_label,
        font=_font(max(9, height // 105)),
        fill=(119, 151, 173),
    )
    draw.line((0, top - 1, width, top - 1), fill=(34, 53, 70), width=1)

    # Pitch grid follows the actual key centres/boundaries, with octave lines
    # stronger than semitone separators.
    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        rect = note_rects.get(note)
        if rect is None:
            continue
        x = rect[0]
        is_octave = note % 12 == 0
        draw.line(
            (x, roll[1], x, roll[3]),
            fill=OCTAVE_GRID if is_octave else GRID,
            width=2 if is_octave else 1,
        )

    for fraction in range(1, 6):
        y = roll[1] + int((roll[3] - roll[1]) * fraction / 6)
        draw.line((0, y, width, y), fill=(17, 28, 40), width=1)

    # Piano keys: white keys first, then black keys on top.
    key_label_font = _font(max(8, height // 135), True)
    for left, y0, right, y1, note in white_rects:
        draw.rectangle(
            (left, y0, right, y1),
            fill=KEY_WHITE,
            outline=(147, 162, 174),
            width=1,
        )
        if note % 12 == 0:
            octave = note // 12 - 1
            label = f"C{octave}"
            draw.text(
                (left + 2, y1 - max(13, keyboard_height // 6)),
                label,
                font=key_label_font,
                fill=(67, 84, 98),
            )

    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 in (0, 2, 4, 5, 7, 9, 11):
            continue
        rect = note_rects.get(note)
        if rect is not None:
            draw.rounded_rectangle(
                rect,
                radius=max(2, width // 480),
                fill=KEY_BLACK,
                outline=(5, 10, 17),
                width=1,
            )
            draw.line(
                (rect[0] + 2, rect[1] + 2, rect[2] - 2, rect[1] + 2),
                fill=(55, 76, 93),
                width=1,
            )

    # A thin seam separates the animated roll from the keyboard.
    draw.line(
        (0, roll[3] - 1, width, roll[3] - 1),
        fill=(57, 113, 139),
        width=2,
    )
    return image, roll, note_rects, white_rects


def _render_frame(
    base: Image.Image,
    roll: tuple[int, int, int, int],
    note_rects: dict[int, tuple[int, int, int, int]],
    white_rects: list[tuple[int, int, int, int, int]],
    visible_events: list[tuple[float, float, int, int, bool]],
    current_time: float,
    duration: float,
) -> Image.Image:
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    width, height = frame.size
    roll_top, roll_bottom = roll[1], roll[3]
    roll_height = roll_bottom - roll_top
    horizon = 4.5

    active_notes: dict[int, bool] = {}
    for start, end, note, velocity, is_bass in visible_events:
        color = BASS if is_bass else MELODY
        edge = BASS_EDGE if is_bass else MELODY_EDGE
            key_rect = note_rects.get(note)
            if key_rect is None:
                continue

            key_width = max(1, key_rect[2] - key_rect[0])
            center_x = (key_rect[0] + key_rect[2]) / 2
            bar_width = max(3, int(key_width * (0.78 if note % 12 in (1, 3, 6, 8, 10) else 0.72)))
            x = int(round(center_x - bar_width / 2))
            right = x + bar_width

            seconds_until_note = max(0.0, start - current_time)
            bottom = roll_bottom - int(seconds_until_note / horizon * roll_height)
            visible_duration = min(horizon, max(0.06, end - max(start, current_time)))
            bar_height = max(5, int(visible_duration / horizon * roll_height))
            top = max(roll_top + 1, bottom - bar_height)
            bottom = min(roll_bottom - 2, max(roll_top + 4, bottom))
            if bottom <= top:
                continue

        velocity = max(1, min(127, int(velocity)))
        intensity = 0.78 + (velocity / 127.0) * 0.22
            fill = tuple(int(channel * intensity) for channel in color)

            # Small dark offset gives the notes depth without neon/glow.
            draw.rounded_rectangle(
                (x + 1, top + 2, right + 1, bottom + 2),
                radius=max(2, width // 500),
                fill=(4, 9, 15),
            )
            draw.rounded_rectangle(
                (x, top, right, bottom),
                radius=max(2, width // 500),
                fill=fill,
                outline=edge,
                width=1,
            )
            if bottom - top >= 16:
                draw.line(
                    (x + 2, top + 2, right - 2, top + 2),
                    fill=edge,
                    width=1,
                )

            if start <= current_time < end:
                if is_bass:
                    active_notes.setdefault(note, True)
                else:
                    active_notes[note] = False

    # Highlight active white keys, then black keys. Melody wins when the same
    # pitch appears in more than one source.
    for left, y0, right, y1, note in white_rects:
        if note not in active_notes:
            continue
        is_bass = active_notes[note]
        key_color = (38, 111, 145) if is_bass else (49, 145, 184)
        draw.rectangle(
            (left, y0, right, y1),
            fill=key_color,
            outline=(174, 223, 238),
            width=1,
        )
        if note % 12 == 0:
            octave = note // 12 - 1
            draw.text(
                (left + 2, y1 - max(13, height // 8)),
                f"C{octave}",
                font=_font(max(8, height // 135), True),
                fill=(226, 239, 245),
            )

    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 in (0, 2, 4, 5, 7, 9, 11):
            continue
        rect = note_rects.get(note)
        if rect is None:
            continue
        if note in active_notes:
            is_bass = active_notes[note]
            key_color = (25, 88, 117) if is_bass else (32, 111, 148)
            edge = (117, 194, 215)
        else:
            key_color = KEY_BLACK
            edge = (5, 10, 17)
        draw.rounded_rectangle(
            rect,
            radius=max(2, width // 480),
            fill=key_color,
            outline=edge,
            width=1,
        )

    # Minimal progress and time display; no note labels inside the falling bars.
    progress_x = int(width * min(1.0, max(0.0, current_time / max(duration, 0.001))))
    draw.rectangle((0, roll_top - 3, width, roll_top - 1), fill=(20, 33, 45))
    if progress_x > 0:
        draw.rectangle((0, roll_top - 3, progress_x, roll_top - 1), fill=ACCENT)

    time_text = (
        f"{int(current_time // 60):02d}:{int(current_time % 60):02d}"
        f"  /  {int(duration // 60):02d}:{int(duration % 60):02d}"
    )
    text_bbox = draw.textbbox(
        (0, 0), time_text,
        font=_font(max(10, height // 92)),
    )
    text_width = text_bbox[2] - text_bbox[0]
    draw.rectangle((width - text_width - 30, 0, width, roll_top - 4), fill=PANEL)
    draw.text(
        (width - text_width - 16, max(3, int(roll_top * 0.30))),
        time_text,
        font=_font(max(10, height // 92)),
        fill=(145, 171, 188),
    )
    return frame


def render_piano_video(
    melody: list[dict],
    bass: list[dict],
    audio_path: str | Path,
    output_mp4: str | Path,
    duration: float,
    output_format: str,
    ffmpeg_path: str | Path,
    progress: ProgressCallback | None = None,
) -> Path:
    """Render a clean, key-aligned falling-note piano visualizer to MP4."""
    output_file = Path(output_mp4)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    if output_format == "9:16":
        width, height = 720, 1280
        label = "9:16 VERTICAL"
    elif output_format == "16:9":
        width, height = 1280, 720
        label = "16:9 HORIZONTAL"
    else:
        raise ValueError("Formato de vídeo inválido.")

    base, roll, note_rects, white_rects = _make_base(
        width, height, "PIANO", label
    )
    total_frames = max(1, int(math.ceil(duration * FPS)))
    horizon = 4.5
    # Keep only events that can appear in the next 4.5 seconds. The previous
    # renderer scanned the entire song for every frame.
    timed_events = sorted(
        [
            (
                max(0.0, float(event["start"])),
                min(duration, max(0.0, float(event["start"])) + float(event["duration"])),
                int(event["midi"]),
                int(event.get("velocity", 88)),
                is_bass,
            )
            for group, is_bass in ((bass, True), (melody, False))
            for event in group
            if float(event["duration"]) > 0
            and float(event["start"]) < duration
            and float(event["start"]) + float(event["duration"]) > 0
        ],
        key=lambda item: item[0],
    )
    command = [
        str(ffmpeg_path), "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}",
        "-r", str(FPS), "-i", "pipe:0", "-i", str(audio_path),
        "-map", "0:v:0", "-map", "1:a:0", "-t", f"{duration:.3f}",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-r", str(FPS),
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        str(output_file),
    ]

    with tempfile.TemporaryFile() as error_log:
        process = subprocess.Popen(
            command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
            stderr=error_log,
        )
        try:
            if process.stdin is None:
                raise RuntimeError("Não foi possível iniciar a codificação do vídeo.")
            next_event = 0
            visible_events: list[tuple[float, float, int, int, bool]] = []
            for frame_index in range(total_frames):
                current_time = frame_index / FPS
                while (
                    next_event < len(timed_events)
                    and timed_events[next_event][0] <= current_time + horizon
                ):
                    visible_events.append(timed_events[next_event])
                    next_event += 1
                visible_events = [
                    event for event in visible_events if event[1] > current_time
                ]
                frame = _render_frame(
                    base, roll, note_rects, white_rects,
                    visible_events, current_time, duration,
                )
                process.stdin.write(frame.tobytes())
                if progress and (frame_index % FPS == 0 or frame_index + 1 == total_frames):
                    progress("video", int((frame_index + 1) * 100 / total_frames))
            process.stdin.close()
            return_code = process.wait(timeout=max(1200, int(duration * 8)))
            if return_code != 0 or not output_file.is_file() or output_file.stat().st_size < 4096:
                error_log.seek(0)
                detail = error_log.read().decode("utf-8", errors="replace").strip()
                raise RuntimeError(detail[-1500:] or "O FFmpeg não conseguiu gerar o MP4.")
        except (BrokenPipeError, OSError) as exc:
            process.kill()
            process.wait()
            error_log.seek(0)
            detail = error_log.read().decode("utf-8", errors="replace").strip()
            raise RuntimeError(detail[-1500:] or f"Falha ao enviar os quadros ao FFmpeg: {exc}") from exc
        except Exception:
            if process.poll() is None:
                process.kill()
                process.wait()
            raise

    return output_file

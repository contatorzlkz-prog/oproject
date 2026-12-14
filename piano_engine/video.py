from __future__ import annotations

import math
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ProgressCallback = Callable[[str, int], None]
FPS = 24
LOW_NOTE = 33
HIGH_NOTE = 88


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


def _key_layout(width: int, x0: int, y0: int, y1: int) -> tuple[list[tuple[int, int, int, int, int]], dict[int, tuple[int, int, int, int]]]:
    white_notes = [note for note in range(LOW_NOTE, HIGH_NOTE + 1) if note % 12 in (0, 2, 4, 5, 7, 9, 11)]
    white_width = width / len(white_notes)
    white_rects: list[tuple[int, int, int, int, int]] = []
    note_rects: dict[int, tuple[int, int, int, int]] = {}
    white_index = 0
    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 in (0, 2, 4, 5, 7, 9, 11):
            left = int(round(x0 + white_index * white_width))
            right = int(round(x0 + (white_index + 1) * white_width))
            rect = (left, y0, right, y1)
            note_rects[note] = rect
            white_rects.append((left, y0, right, y1, note))
            white_index += 1
        else:
            left_white = note - 1
            while left_white >= LOW_NOTE and left_white not in note_rects:
                left_white -= 1
            if left_white in note_rects:
                left = note_rects[left_white][2] - int(white_width * 0.34)
                right = left + int(white_width * 0.68)
                note_rects[note] = (left, y0, right, y0 + int((y1 - y0) * 0.60))
    return white_rects, note_rects


def _make_base(width: int, height: int, title: str, format_label: str) -> tuple[Image.Image, tuple[int, int, int, int], dict[int, tuple[int, int, int, int]], list[tuple[int, int, int, int, int]]]:
    image = Image.new("RGB", (width, height), (8, 12, 17))
    draw = ImageDraw.Draw(image)
    top = max(54, int(height * 0.065))
    keyboard_height = max(92, int(height * 0.14))
    roll = (0, top, width, height - keyboard_height)
    key_top = height - keyboard_height
    white_rects, note_rects = _key_layout(width, 0, key_top, height)

    draw.rectangle((0, 0, width, top), fill=(13, 19, 27))
    draw.text((int(width * 0.035), int(top * 0.26)), title, font=_font(max(16, height // 55), True), fill=(230, 237, 245))
    draw.text((width - int(width * 0.17), int(top * 0.33)), format_label, font=_font(max(11, height // 85)), fill=(129, 151, 170))
    draw.rectangle((0, top, width, top + 1), fill=(45, 59, 73))

    # Piano-roll grid; slightly stronger every octave.
    for note in range(LOW_NOTE, HIGH_NOTE + 2):
        x = int((note - LOW_NOTE) / (HIGH_NOTE - LOW_NOTE + 1) * width)
        strong = note % 12 == 0
        draw.line((x, roll[1], x, roll[3]), fill=(37, 49, 62) if strong else (23, 32, 43), width=2 if strong else 1)
    for fraction in range(1, 5):
        y = roll[1] + int((roll[3] - roll[1]) * fraction / 5)
        draw.line((0, y, width, y), fill=(24, 34, 45), width=1)
    draw.rectangle((0, roll[3] - 2, width, roll[3]), fill=(168, 104, 105))

    for left, y0, right, y1, note in white_rects:
        draw.rectangle((left, y0, right, y1), fill=(229, 234, 235), outline=(145, 157, 165), width=1)
        if note % 12 == 0:
            draw.text((left + 3, y1 - max(16, keyboard_height // 5)), "C", font=_font(max(9, height // 105)), fill=(55, 66, 77))
    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 not in (0, 2, 4, 5, 7, 9, 11) and note in note_rects:
            draw.rounded_rectangle(note_rects[note], radius=3, fill=(20, 27, 35), outline=(5, 9, 13), width=1)
    return image, roll, note_rects, white_rects


def _render_frame(
    base: Image.Image,
    roll: tuple[int, int, int, int],
    note_rects: dict[int, tuple[int, int, int, int]],
    white_rects: list[tuple[int, int, int, int, int]],
    melody: list[dict],
    bass: list[dict],
    current_time: float,
    duration: float,
) -> Image.Image:
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    width, height = frame.size
    roll_top, roll_bottom = roll[1], roll[3]
    roll_height = roll_bottom - roll_top
    horizon = 4.0
    pitch_width = width / (HIGH_NOTE - LOW_NOTE + 1)
    note_font = _font(max(8, height // 115), True)

    active_notes: set[int] = set()
    for events, is_bass in ((bass, True), (melody, False)):
        color = (91, 174, 226) if is_bass else (158, 218, 91)
        edge = (156, 211, 246) if is_bass else (199, 244, 148)
        for event in events:
            start = float(event["start"])
            end = start + float(event["duration"])
            if end <= current_time or start > current_time + horizon:
                continue
            note = int(event["midi"])
            if note < LOW_NOTE or note > HIGH_NOTE:
                continue
            x = int((note - LOW_NOTE) * pitch_width + 2)
            right = max(x + 4, int((note - LOW_NOTE + 1) * pitch_width - 2))
            bottom = roll_bottom - int(max(0.0, start - current_time) / horizon * roll_height)
            length = max(12, int(min(horizon, float(event["duration"])) / horizon * roll_height))
            top = max(roll_top + 1, bottom - length)
            bottom = min(roll_bottom - 2, max(roll_top + 4, bottom))
            if bottom <= top:
                continue
            draw.rounded_rectangle((x, top, right, bottom), radius=max(2, width // 400), fill=color, outline=edge, width=1)
            if right - x > 18 and bottom - top > 22:
                draw.text((x + 3, top + 2), note_name(note), font=note_font, fill=(10, 20, 28))
            if start <= current_time < end:
                active_notes.add(note)

    for note, rect in note_rects.items():
        if note not in active_notes:
            continue
        color = (75, 157, 211) if note < 55 else (142, 202, 78)
        draw.rectangle(rect, fill=color, outline=(240, 245, 247), width=1)

    # Re-draw black keys on top and highlight active ones.
    for note in range(LOW_NOTE, HIGH_NOTE + 1):
        if note % 12 in (0, 2, 4, 5, 7, 9, 11):
            continue
        rect = note_rects.get(note)
        if not rect:
            continue
        color = ((54, 126, 173) if note < 55 else (93, 145, 54)) if note in active_notes else (20, 27, 35)
        draw.rounded_rectangle(rect, radius=3, fill=color, outline=(5, 9, 13), width=1)

    progress_text = f"{int(current_time // 60):02d}:{int(current_time % 60):02d}  /  {int(duration // 60):02d}:{int(duration % 60):02d}"
    draw.rectangle((0, 0, width, roll_top - 1), fill=(13, 19, 27))
    draw.text((int(width * 0.035), int(roll_top * 0.26)), "PIANO STUDIO", font=_font(max(14, height // 60), True), fill=(230, 237, 245))
    draw.text((width - int(width * 0.20), int(roll_top * 0.33)), progress_text, font=_font(max(10, height // 95)), fill=(147, 166, 182))
    return frame


def note_name(note: int) -> str:
    names = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
    return f"{names[note % 12]}{note // 12 - 1}"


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
    """Render note-synchronized falling bars and piano-key animation to MP4."""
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

    base, roll, note_rects, white_rects = _make_base(width, height, "PIANO STUDIO", label)
    total_frames = max(1, int(math.ceil(duration * FPS)))
    command = [
        str(ffmpeg_path), "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}",
        "-r", str(FPS), "-i", "pipe:0", "-i", str(audio_path),
        "-map", "0:v:0", "-map", "1:a:0", "-t", f"{duration:.3f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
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
            for frame_index in range(total_frames):
                current_time = frame_index / FPS
                frame = _render_frame(
                    base, roll, note_rects, white_rects,
                    melody, bass, current_time, duration,
                )
                process.stdin.write(np.asarray(frame, dtype=np.uint8).tobytes())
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

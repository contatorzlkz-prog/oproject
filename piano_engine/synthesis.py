from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Callable


def find_fluidsynth(project_root: str | Path) -> Path:
    root = Path(project_root)
    candidates = [
        root / ".tools" / "fluidsynth" / "bin" / "fluidsynth.exe",
        root / ".tools" / "fluidsynth" / "fluidsynth.exe",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    tools_dir = root / ".tools" / "fluidsynth"
    if tools_dir.is_dir():
        for candidate in tools_dir.rglob("fluidsynth.exe"):
            return candidate
    system_executable = shutil.which("fluidsynth")
    if system_executable:
        return Path(system_executable)
    raise RuntimeError(
        "FluidSynth não foi encontrado. Execute novamente o INICIAR-PIANO-STUDIO.bat "
        "para instalar o sintetizador."
    )


def build_audio_filter(expected_duration: float | None = None) -> str:
    filters: list[str] = []
    if expected_duration is not None:
        if expected_duration <= 0:
            raise ValueError("A duração de referência precisa ser positiva.")
        filters.extend([
            f"atrim=end={expected_duration:.6f}",
            "asetpts=PTS-STARTPTS",
        ])
    filters.extend([
        "acompressor=threshold=0.12:ratio=2:attack=20:release=250:makeup=1.5",
        "loudnorm=I=-14:TP=-1.0:LRA=11",
    ])
    return ",".join(filters)


def render_piano_audio(
    midi_path: str | Path,
    output_mp3: str | Path,
    project_root: str | Path,
    ffmpeg_path: str | Path,
    progress: Callable[[str, int], None] | None = None,
    expected_duration: float | None = None,
) -> Path:
    """Render the unified polyphonic piano MIDI with a high-quality SoundFont pass."""
    root = Path(project_root)
    midi_file = Path(midi_path)
    output_file = Path(output_mp3)
    output_file.parent.mkdir(parents=True, exist_ok=True)

    soundfont = root / "assets" / "soundfonts" / "GeneralUser-GS.sf2"
    if not soundfont.is_file():
        raise RuntimeError(
            "O SoundFont Grand Piano não foi encontrado. Execute novamente "
            "INICIAR-PIANO-STUDIO.bat para instalar os sons."
        )
    fluidsynth = find_fluidsynth(root)
    temporary_wav = output_file.with_suffix(".render.wav")
    if progress:
        progress("synth", 5)

    command = [
        str(fluidsynth), "-n", "-i", "-q",
        "-g", "0.90", "-r", "48000", "-L", "2", "-T", "wav",
        "-F", str(temporary_wav), "-R", "1", "-C", "0",
        "-o", "synth.polyphony=96",
        "-o", "synth.reverb.active=1",
        "-o", "synth.reverb.room-size=0.22",
        "-o", "synth.reverb.level=0.55",
        str(soundfont), str(midi_file),
    ]
    try:
        rendered = subprocess.run(
            command, capture_output=True, text=True, timeout=1200, check=False
        )
        if rendered.returncode != 0 or not temporary_wav.is_file():
            detail = (rendered.stderr or rendered.stdout or "FluidSynth não gerou o áudio.").strip()
            raise RuntimeError(detail[-1500:])
        if progress:
            progress("synth", 65)

        normalize_command = [
            str(ffmpeg_path), "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
            "-i", str(temporary_wav),
            *(["-t", f"{expected_duration:.6f}"] if expected_duration is not None else []),
            "-af", build_audio_filter(expected_duration),
            "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "224k",
            "-id3v2_version", "3", "-metadata", "title=Piano Studio - Grand Piano",
            str(output_file),
        ]
        normalized = subprocess.run(
            normalize_command, capture_output=True, text=True, timeout=1200, check=False
        )
        if normalized.returncode != 0 or not output_file.is_file():
            detail = (normalized.stderr or normalized.stdout or "O FFmpeg não conseguiu finalizar o áudio.").strip()
            raise RuntimeError(detail[-1500:])
        if progress:
            progress("synth", 100)
        return output_file
    finally:
        temporary_wav.unlink(missing_ok=True)

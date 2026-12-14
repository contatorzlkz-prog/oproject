from __future__ import annotations

import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path


def validate_midi_file(path: str | Path) -> dict:
    import mido

    midi_path = Path(path)
    if not midi_path.is_file() or midi_path.stat().st_size < 24:
        raise RuntimeError("O arquivo MIDI não foi criado corretamente.")

    try:
        midi = mido.MidiFile(midi_path)
    except Exception as exc:
        raise RuntimeError(f"O MIDI gerado não pode ser lido: {exc}") from exc

    active: dict[tuple[int, int], int] = defaultdict(int)
    note_on_count = 0
    note_off_count = 0
    for track in midi.tracks:
        for message in track:
            if message.type == "note_on" and message.velocity > 0:
                key = (int(message.channel), int(message.note))
                active[key] += 1
                note_on_count += 1
            elif message.type == "note_off" or (
                message.type == "note_on" and message.velocity == 0
            ):
                key = (int(message.channel), int(message.note))
                if active[key] <= 0:
                    raise RuntimeError("O MIDI contém uma nota encerrada sem início correspondente.")
                active[key] -= 1
                note_off_count += 1

    if note_on_count == 0:
        raise RuntimeError("O MIDI foi exportado sem notas.")
    if any(count != 0 for count in active.values()) or note_on_count != note_off_count:
        raise RuntimeError("O MIDI contém notas sem encerramento.")
    return {"notes": note_on_count, "tracks": len(midi.tracks)}


def _probe(path: Path, ffprobe_path: str | Path) -> dict:
    command = [
        str(ffprobe_path), "-v", "error",
        "-show_entries",
        "format=duration:stream=codec_type,codec_name,duration,start_time,width,height,sample_rate,channels",
        "-of", "json", str(path),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=90, check=False)
    if result.returncode != 0:
        detail = (result.stderr or "O FFprobe não conseguiu ler o arquivo.").strip()
        raise RuntimeError(detail[-900:])
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("O FFprobe retornou dados inválidos.") from exc


def _frame_rate_value(value: object) -> float:
    try:
        numerator, denominator = str(value).split("/", 1)
        denominator_value = float(denominator)
        return float(numerator) / denominator_value if denominator_value else 0.0
    except (TypeError, ValueError, ZeroDivisionError):
        return 0.0


def _check_duration(label: str, actual: float, expected: float) -> None:
    # MP3 encoder padding is only milliseconds; a multi-second SoundFont tail
    # must not be accepted as part of the original song.
    tolerance = max(0.50, expected * 0.005)
    if actual <= 0 or abs(actual - expected) > tolerance:
        raise RuntimeError(
            f"A duração de {label} está fora do esperado "
            f"({actual:.2f}s; música original {expected:.2f}s)."
        )


def _check_audio_level(path: Path, ffmpeg_path: str | Path) -> float:
    command = [
        str(ffmpeg_path), "-hide_banner", "-nostdin", "-i", str(path),
        "-af", "volumedetect", "-f", "null", "-",
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=240, check=False)
    report = (result.stderr or "") + "\n" + (result.stdout or "")
    match = re.search(r"max_volume:\s*(-?inf|[-+]?\d+(?:\.\d+)?)\s*dB", report, re.IGNORECASE)
    if result.returncode != 0 or not match:
        raise RuntimeError("Não foi possível verificar o nível de áudio do MP3 exportado.")
    raw_value = match.group(1).lower()
    level = float("-inf") if raw_value == "-inf" else float(raw_value)
    if level < -60.0:
        raise RuntimeError("O MP3 exportado está praticamente silencioso.")
    return level


def validate_audio_preview(
    midi_path: str | Path,
    audio_path: str | Path,
    ffmpeg_path: str | Path,
    ffprobe_path: str | Path,
    expected_duration: float,
) -> dict:
    """Validate MIDI and MP3 before spending time rendering the video."""
    midi_report = validate_midi_file(midi_path)
    audio_file = Path(audio_path)
    if not audio_file.is_file() or audio_file.stat().st_size < 4096:
        raise RuntimeError("O arquivo MP3 está ausente ou incompleto.")

    audio_probe = _probe(audio_file, ffprobe_path)
    audio_streams = [
        stream for stream in audio_probe.get("streams", [])
        if stream.get("codec_type") == "audio"
    ]
    if not audio_streams or audio_streams[0].get("codec_name") != "mp3":
        raise RuntimeError("O arquivo de áudio não contém uma faixa MP3 válida.")
    audio_sample_rate = int(audio_streams[0].get("sample_rate") or 0)
    audio_channels = int(audio_streams[0].get("channels") or 0)
    if audio_sample_rate != 48000 or audio_channels != 2:
        raise RuntimeError(
            "O MP3 não está no padrão esperado de 48 kHz e estéreo."
        )
    audio_duration = float(audio_probe.get("format", {}).get("duration") or 0.0)
    _check_duration("MP3", audio_duration, expected_duration)
    peak_db = _check_audio_level(audio_file, ffmpeg_path)
    return {
        "midi_notes": midi_report["notes"],
        "midi_tracks": midi_report["tracks"],
        "mp3_duration": round(audio_duration, 2),
        "audio_peak_db": round(peak_db, 2),
        "audio_sample_rate": audio_sample_rate,
        "audio_channels": audio_channels,
    }


def validate_export_bundle(
    midi_path: str | Path,
    audio_path: str | Path,
    video_path: str | Path,
    ffmpeg_path: str | Path,
    ffprobe_path: str | Path,
    expected_duration: float,
    output_format: str,
) -> dict:
    """Validate the previously checked MP3 preview and its MP4 video."""
    audio_report = validate_audio_preview(
        midi_path, audio_path, ffmpeg_path, ffprobe_path, expected_duration
    )
    video_file = Path(video_path)
    if not video_file.is_file() or video_file.stat().st_size < 4096:
        raise RuntimeError("O arquivo MP4 está ausente ou incompleto.")

    video_probe = _probe(video_file, ffprobe_path)
    video_streams = [
        stream for stream in video_probe.get("streams", [])
        if stream.get("codec_type") == "video"
    ]
    video_audio_streams = [
        stream for stream in video_probe.get("streams", [])
        if stream.get("codec_type") == "audio"
    ]
    if not video_streams or video_streams[0].get("codec_name") != "h264":
        raise RuntimeError("O MP4 não contém uma faixa de vídeo H.264 válida.")
    if not video_audio_streams or video_audio_streams[0].get("codec_name") != "aac":
        raise RuntimeError("O MP4 está sem áudio AAC sincronizado.")
    video_audio_rate = int(video_audio_streams[0].get("sample_rate") or 0)
    video_audio_channels = int(video_audio_streams[0].get("channels") or 0)
    if video_audio_rate != 48000 or video_audio_channels != 2:
        raise RuntimeError(
            "O áudio dentro do MP4 não está no padrão de 48 kHz e estéreo."
        )
    video_duration = float(video_probe.get("format", {}).get("duration") or 0.0)
    _check_duration("MP4", video_duration, expected_duration)

    video_start = float(video_streams[0].get("start_time") or 0.0)
    audio_start = float(video_audio_streams[0].get("start_time") or 0.0)
    sync_offset = abs(video_start - audio_start)
    if sync_offset > 0.25:
        raise RuntimeError(
            f"O áudio e o vídeo estão dessincronizados ({sync_offset:.3f}s de diferença)."
        )

    video_stream_duration = float(video_streams[0].get("duration") or video_duration)
    audio_stream_duration = float(video_audio_streams[0].get("duration") or video_duration)
    if abs(video_stream_duration - audio_stream_duration) > max(1.0, expected_duration * 0.02):
        raise RuntimeError("A duração das faixas de áudio e vídeo não coincide.")

    width = int(video_streams[0].get("width") or 0)
    height = int(video_streams[0].get("height") or 0)
    if width <= 0 or height <= 0:
        raise RuntimeError("O MP4 não informou dimensões de vídeo válidas.")
    ratio = width / height
    if output_format == "9:16":
        if (width, height) != (720, 1280) or abs(ratio - (9 / 16)) > 0.01:
            raise RuntimeError("O MP4 não respeita a resolução vertical esperada de 720 × 1280.")
    elif output_format == "16:9":
        if (width, height) != (1280, 720) or abs(ratio - (16 / 9)) > 0.01:
            raise RuntimeError("O MP4 não respeita a resolução horizontal esperada de 1280 × 720.")
    else:
        raise RuntimeError("O formato de vídeo informado para a conferência é inválido.")

    frame_rate = _frame_rate_value(
        video_streams[0].get("avg_frame_rate")
        or video_streams[0].get("r_frame_rate")
    )
    if abs(frame_rate - 30.0) > 0.1:
        raise RuntimeError(
            f"O MP4 está com taxa de quadros inesperada ({frame_rate:g} fps; esperado 30 fps)."
        )

    return {
        **audio_report,
        "mp4_duration": round(video_duration, 2),
        "video_width": width,
        "video_height": height,
        "video_ratio": round(ratio, 4),
        "video_audio_sample_rate": video_audio_rate,
        "video_audio_channels": video_audio_channels,
        "video_frame_rate": round(frame_rate, 3),
        "audio_video_start_offset": round(sync_offset, 3),
    }

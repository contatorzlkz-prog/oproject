from __future__ import annotations

import math
import wave
from pathlib import Path
from typing import Callable

import numpy as np

ProgressCallback = Callable[[str, int], None]

NOTE_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")


def midi_name(number: int) -> str:
    return f"{NOTE_NAMES[number % 12]}{number // 12 - 1}"


def _read_mono_pcm(path: str | Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as wav:
        channels = wav.getnchannels()
        sample_width = wav.getsampwidth()
        sample_rate = wav.getframerate()
        frame_count = wav.getnframes()
        if sample_width != 2:
            raise ValueError("O áudio decodificado precisa estar em PCM de 16 bits.")
        if frame_count > sample_rate * 300:
            raise ValueError("Por segurança, a primeira versão limita cada faixa a 5 minutos.")
        raw = wav.readframes(frame_count)

    samples = np.frombuffer(raw, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1).astype(np.int16)
    return samples.astype(np.float32) / 32768.0, sample_rate


def _frame_spectrum(frame: np.ndarray, window: np.ndarray) -> np.ndarray:
    return np.abs(np.fft.rfft(frame * window))


def _best_pitch(spectrum: np.ndarray, sample_rate: int, fft_size: int, low: int, high: int) -> tuple[int | None, float]:
    best_note: int | None = None
    best_score = 0.0
    for note in range(low, high + 1):
        fundamental = 440.0 * (2.0 ** ((note - 69) / 12.0))
        score = 0.0
        for harmonic in range(1, 5):
            frequency = fundamental * harmonic
            if frequency >= sample_rate / 2:
                break
            center = int(round(frequency * fft_size / sample_rate))
            left = max(1, center - 1)
            right = min(len(spectrum), center + 2)
            if left < right:
                score += float(np.max(spectrum[left:right])) / harmonic
        if score > best_score:
            best_note, best_score = note, score
    return best_note, best_score


def _smooth(sequence: list[int | None]) -> list[int | None]:
    result = sequence[:]
    for index in range(1, len(result) - 1):
        before, current, after = result[index - 1:index + 2]
        if before is not None and after == before and current != before:
            result[index] = before
    return result


def _to_events(sequence: list[int | None], hop_seconds: float, min_duration: float = 0.14) -> list[dict]:
    sequence = _smooth(sequence)
    events: list[dict] = []
    start = 0
    current = sequence[0] if sequence else None
    for index in range(1, len(sequence) + 1):
        value = sequence[index] if index < len(sequence) else object()
        if value != current:
            duration = (index - start) * hop_seconds
            if current is not None and duration >= min_duration:
                events.append({
                    "midi": int(current),
                    "note": midi_name(int(current)),
                    "start": round(start * hop_seconds, 3),
                    "duration": round(duration, 3),
                    "velocity": 82,
                })
            start = index
            current = value
    return events


def analyze_audio(path: str | Path, progress: ProgressCallback | None = None) -> dict:
    """Estimate a dominant melodic and bass pitch per frame.

    This is a first-pass spectral estimator, not source separation or full
    polyphonic transcription. The mixed recording remains mixed.
    """
    samples, sample_rate = _read_mono_pcm(path)
    if len(samples) < 4096:
        raise ValueError("A música é curta demais para analisar.")
    fft_size = 8192
    if len(samples) < fft_size:
        fft_size = 4096
    hop = 2048
    window = np.hanning(fft_size).astype(np.float32)
    hop_seconds = hop / sample_rate
    frame_count = max(1, 1 + (len(samples) - fft_size) // hop)
    melody_sequence: list[int | None] = []
    bass_sequence: list[int | None] = []
    low_energy: list[float] = []
    previous_low = 0.0
    last_reported = -1

    for frame_index in range(frame_count):
        offset = frame_index * hop
        frame = samples[offset:offset + fft_size]
        if len(frame) < fft_size:
            frame = np.pad(frame, (0, fft_size - len(frame)))
        rms = float(np.sqrt(np.mean(frame * frame)))
        if rms < 0.002:
            melody_sequence.append(None)
            bass_sequence.append(None)
            low_energy.append(0.0)
            continue

        spectrum = _frame_spectrum(frame, window)
        melody_note, melody_score = _best_pitch(spectrum, sample_rate, fft_size, 55, 88)
        bass_note, bass_score = _best_pitch(spectrum, sample_rate, fft_size, 30, 54)

        # Ignore extremely weak candidates relative to the frame's total energy.
        total_energy = float(np.sum(spectrum)) + 1e-9
        melody_sequence.append(melody_note if melody_score / total_energy > 0.018 else None)
        bass_sequence.append(bass_note if bass_score / total_energy > 0.025 else None)

        frequencies = np.fft.rfftfreq(fft_size, 1 / sample_rate)
        low_mask = (frequencies >= 35) & (frequencies <= 150)
        low_value = float(np.sum(spectrum[low_mask]))
        low_energy.append(max(0.0, low_value - previous_low))
        previous_low = low_value

        percent = int((frame_index + 1) * 100 / frame_count)
        if progress and percent >= last_reported + 3:
            progress("melody", percent)
            last_reported = percent

    melody = _to_events(melody_sequence, hop_seconds)
    if progress:
        progress("bass", 10)
    bass = _to_events(bass_sequence, hop_seconds, min_duration=0.18)
    if progress:
        progress("bass", 75)

    # Approximate low-frequency impacts by local peaks in positive low-band flux.
    flux = np.asarray(low_energy, dtype=np.float32)
    if len(flux) > 2 and float(np.max(flux)) > 0:
        threshold = max(float(np.percentile(flux, 80)) * 1.8, float(np.max(flux)) * 0.10)
        peak_indices = [
            i for i in range(1, len(flux) - 1)
            if flux[i] >= threshold and flux[i] > flux[i - 1] and flux[i] >= flux[i + 1]
        ]
        kick_hits: list[float] = []
        for index in peak_indices:
            time_seconds = index * hop_seconds
            if not kick_hits or time_seconds - kick_hits[-1] >= 0.18:
                kick_hits.append(time_seconds)
    else:
        kick_hits = []

    if progress:
        progress("bass", 100)

    return {
        "duration": round(len(samples) / sample_rate, 2),
        "sample_rate": sample_rate,
        "melody": melody,
        "bass": bass,
        "low_impacts": [round(value, 2) for value in kick_hits],
        "note_count": len(melody) + len(bass),
        "method": "FFT harmonic salience (first-pass estimate)",
    }

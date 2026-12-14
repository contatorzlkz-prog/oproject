from __future__ import annotations

import wave
from pathlib import Path
from typing import Callable

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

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
            raise ValueError("O áudio precisa estar em PCM de 16 bits.")
        if frame_count > sample_rate * 300:
            raise ValueError("A V0.3.1 limita cada música a 5 minutos para controlar memória.")
        raw = wav.readframes(frame_count)

    samples = np.frombuffer(raw, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples.astype(np.float32) / 32768.0, sample_rate


def _extract_pitch_sequence(
    samples: np.ndarray,
    sample_rate: int,
    fft_size: int,
    hop: int,
    low_note: int,
    high_note: int,
    band_low: float,
    band_high: float,
    ratio_floor: float,
    strength_floor: float,
    stage: str,
    progress: ProgressCallback | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized harmonic-salience tracking, processed in small memory blocks."""
    padding = fft_size // 2
    frame_count = 1 + int(np.ceil(len(samples) / hop))
    padded = np.pad(samples, (padding, padding + hop))
    frame_view = sliding_window_view(padded, fft_size)[::hop][:frame_count]
    window = np.hanning(fft_size).astype(np.float32)

    notes = np.arange(low_note, high_note + 1)
    fundamentals_hz = 440.0 * (2.0 ** ((notes - 69) / 12.0))
    weights = (1.0, 0.50, 0.28, 0.18)
    frequencies = np.fft.rfftfreq(fft_size, 1.0 / sample_rate)
    band_mask = (frequencies >= band_low) & (frequencies <= band_high)

    sequence = np.zeros(frame_count, dtype=np.int16)
    confidence = np.zeros(frame_count, dtype=np.float32)
    flatness = np.ones(frame_count, dtype=np.float32)
    band_energy_trace = np.zeros(frame_count, dtype=np.float32)
    offsets = np.array([-2, -1, 0, 1, 2])
    last_percent = -5
    chunk_frames = 192

    for chunk_start in range(0, frame_count, chunk_frames):
        chunk_end = min(frame_count, chunk_start + chunk_frames)
        frames = frame_view[chunk_start:chunk_end] * window[None, :]
        spectrum = np.abs(np.fft.rfft(frames, axis=1)).astype(np.float32)

        band = spectrum[:, band_mask]
        if band.shape[1] == 0:
            continue

        band_energy = np.sum(band, axis=1) + 1e-9
        band_energy_trace[chunk_start:chunk_end] = band_energy
        band_peak = np.max(band, axis=1) + 1e-9
        band_flatness = np.exp(np.mean(np.log(band + 1e-9), axis=1)) / (
            np.mean(band, axis=1) + 1e-9
        )
        flatness[chunk_start:chunk_end] = band_flatness

        scores = np.zeros((chunk_end - chunk_start, len(notes)), dtype=np.float32)
        fundamental_strength = np.zeros_like(scores)

        for harmonic, weight in enumerate(weights, start=1):
            harmonic_hz = fundamentals_hz * harmonic
            valid = harmonic_hz < sample_rate * 0.48
            if not np.any(valid):
                continue

            bins = np.rint(harmonic_hz[valid] * fft_size / sample_rate).astype(int)
            indices = np.clip(
                bins[:, None] + offsets[None, :],
                1,
                spectrum.shape[1] - 1,
            )
            peaks = spectrum[:, indices].max(axis=2)
            scores[:, valid] += peaks * weight
            if harmonic == 1:
                fundamental_strength[:, valid] = peaks

        ratios = scores / band_energy[:, None]
        strengths = fundamental_strength / band_peak[:, None]
        best_indices = np.argmax(scores, axis=1)
        rows = np.arange(chunk_end - chunk_start)
        best_ratio = ratios[rows, best_indices]
        best_strength = strengths[rows, best_indices]
        best_notes = notes[best_indices]

        valid_note = (best_ratio >= ratio_floor) & (best_strength >= strength_floor)
        sequence[chunk_start:chunk_end] = np.where(valid_note, best_notes, 0)
        confidence[chunk_start:chunk_end] = np.where(
            valid_note, best_ratio * best_strength, 0.0
        )

        if progress:
            percent = int(chunk_end * 100 / frame_count)
            if percent >= last_percent + 5 or chunk_end == frame_count:
                progress(stage, percent)
                last_percent = percent

    return sequence, confidence, flatness, band_energy_trace


def _smooth_notes(
    sequence: np.ndarray,
    flatness: np.ndarray,
    flatness_limit: float,
    window_size: int,
    minimum_run: int,
) -> np.ndarray:
    cleaned = sequence.copy()
    cleaned[flatness > flatness_limit] = 0

    if window_size > 1 and len(cleaned):
        radius = window_size // 2
        padded = np.pad(cleaned, (radius, radius), mode="edge")
        windows = sliding_window_view(padded, window_size)
        cleaned = np.median(windows, axis=1).astype(np.int16)

    index = 0
    while index < len(cleaned):
        end = index + 1
        while end < len(cleaned) and cleaned[end] == cleaned[index]:
            end += 1

        if cleaned[index] != 0 and end - index < minimum_run:
            previous = int(cleaned[index - 1]) if index > 0 else 0
            following = int(cleaned[end]) if end < len(cleaned) else 0
            replacement = previous if previous != 0 and previous == following else 0
            cleaned[index:end] = replacement
        index = end

    for index in range(1, len(cleaned) - 1):
        if cleaned[index] == 0 and cleaned[index - 1] != 0:
            if cleaned[index - 1] == cleaned[index + 1]:
                cleaned[index] = cleaned[index - 1]

    return cleaned


def _notes_to_events(
    sequence: np.ndarray,
    confidence: np.ndarray,
    sample_rate: int,
    hop: int,
    minimum_frames: int,
    onset_correction: float,
    duration_correction: float,
) -> list[dict]:
    events: list[dict] = []
    index = 0

    while index < len(sequence):
        note = int(sequence[index])
        if note == 0:
            index += 1
            continue

        end = index + 1
        while end < len(sequence) and int(sequence[end]) == note:
            end += 1

        if end - index >= minimum_frames:
            average_confidence = float(np.mean(confidence[index:end]))
            velocity = int(np.clip(100 + average_confidence / 0.05 * 18, 100, 118))
            raw_duration = (end - index) * hop / sample_rate
            duration = max(0.09, raw_duration - duration_correction)
            start = max(0.0, index * hop / sample_rate + onset_correction)

            events.append({
                "midi": note,
                "note": midi_name(note),
                "start": round(start, 3),
                "duration": round(duration, 3),
                "velocity": velocity,
            })
        index = end

    return events


def _detect_low_impacts(low_energy: np.ndarray, hop_seconds: float) -> list[float]:
    if len(low_energy) < 3:
        return []

    flux = np.maximum(np.diff(low_energy, prepend=low_energy[0]), 0.0)
    positive = flux[flux > 0]
    if positive.size == 0:
        return []

    threshold = max(
        float(np.percentile(positive, 78)) * 1.7,
        float(np.max(flux)) * 0.14,
    )
    peaks = [
        index for index in range(1, len(flux) - 1)
        if flux[index] >= threshold
        and flux[index] > flux[index - 1]
        and flux[index] >= flux[index + 1]
    ]

    impacts: list[float] = []
    for index in peaks:
        timestamp = index * hop_seconds
        if not impacts or timestamp - impacts[-1] >= 0.18:
            impacts.append(round(timestamp, 2))
    return impacts


def analyze_audio(
    path: str | Path,
    progress: ProgressCallback | None = None,
) -> dict:
    """Estimate one stable lead line and one sustained bass line from a mix.

    This does not separate stems or transcribe every instrument. It intentionally
    rejects short, unstable and broadband events so the piano arrangement stays
    focused instead of turning every kick, overtone and transient into a note.
    """
    samples, sample_rate = _read_mono_pcm(path)
    if sample_rate > 16000:
        raise ValueError(
            "A V0.3.1 espera áudio decodificado em 11025 Hz para manter a análise leve."
        )
    if len(samples) < 4096:
        raise ValueError("A música é curta demais para analisar.")

    hop = 512
    hop_seconds = hop / sample_rate

    melody_raw, melody_confidence, melody_flatness, _ = _extract_pitch_sequence(
        samples, sample_rate,
        fft_size=2048, hop=hop,
        low_note=60, high_note=88,
        band_low=180.0, band_high=3200.0,
        ratio_floor=0.0042, strength_floor=0.10,
        stage="melody", progress=progress,
    )
    bass_raw, bass_confidence, bass_flatness, bass_energy = _extract_pitch_sequence(
        samples, sample_rate,
        fft_size=4096, hop=hop,
        low_note=33, high_note=55,
        band_low=35.0, band_high=260.0,
        ratio_floor=0.0035, strength_floor=0.10,
        stage="bass", progress=progress,
    )

    melody_sequence = _smooth_notes(
        melody_raw, melody_flatness,
        flatness_limit=0.78, window_size=7, minimum_run=4,
    )
    bass_sequence = _smooth_notes(
        bass_raw, bass_flatness,
        flatness_limit=0.88, window_size=7, minimum_run=7,
    )

    melody = _notes_to_events(
        melody_sequence, melody_confidence, sample_rate, hop,
        minimum_frames=4, onset_correction=0.09, duration_correction=0.18,
    )
    bass = _notes_to_events(
        bass_sequence, bass_confidence, sample_rate, hop,
        minimum_frames=7, onset_correction=0.10, duration_correction=0.18,
    )

    impacts = _detect_low_impacts(bass_energy, hop_seconds)

    return {
        "duration": round(len(samples) / sample_rate, 2),
        "sample_rate": sample_rate,
        "melody": melody,
        "bass": bass,
        "low_impacts": impacts,
        "note_count": len(melody) + len(bass),
        "method": "Vectorized stable lead and bass tracking (V0.3.1)",
        "coverage": {
            "melody": round(float(np.mean(melody_sequence != 0)), 3),
            "bass": round(float(np.mean(bass_sequence != 0)), 3),
        },
    }

from __future__ import annotations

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
            raise ValueError("Por segurança, a V0.2 limita cada faixa a 5 minutos.")
        raw = wav.readframes(frame_count)

    samples = np.frombuffer(raw, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples.astype(np.float32) / 32768.0, sample_rate


def _frame_spectrum(frame: np.ndarray, window: np.ndarray) -> np.ndarray:
    return np.abs(np.fft.rfft(frame * window))


def _peak_near(spectrum: np.ndarray, frequency: float, sample_rate: int, fft_size: int) -> float:
    if frequency <= 0 or frequency >= sample_rate / 2:
        return 0.0
    center = frequency * fft_size / sample_rate
    left = max(1, int(np.floor(center)) - 1)
    right = min(len(spectrum), int(np.ceil(center)) + 2)
    if left >= right:
        return 0.0
    return float(np.max(spectrum[left:right]))


def _harmonic_scores(
    spectrum: np.ndarray,
    sample_rate: int,
    fft_size: int,
    low_note: int,
    high_note: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Score possible pitches using their fundamental and harmonic partials."""
    scores = np.zeros(high_note - low_note + 1, dtype=np.float32)
    fundamentals = np.zeros_like(scores)
    weights = (1.0, 0.58, 0.36, 0.24, 0.16)

    for note in range(low_note, high_note + 1):
        frequency = 440.0 * (2.0 ** ((note - 69) / 12.0))
        fundamental = _peak_near(spectrum, frequency, sample_rate, fft_size)
        fundamentals[note - low_note] = fundamental
        score = 0.0
        for harmonic, weight in enumerate(weights, start=1):
            score += _peak_near(spectrum, frequency * harmonic, sample_rate, fft_size) * weight
        scores[note - low_note] = score

    return scores, fundamentals


def _select_pitches(
    scores: np.ndarray,
    fundamentals: np.ndarray,
    low_note: int,
    max_notes: int,
    relative_floor: float = 0.36,
) -> set[int]:
    if not len(scores):
        return set()
    maximum = float(np.max(scores))
    if maximum <= 0:
        return set()

    chosen: list[int] = []
    harmonic_intervals = (12, 19, 24, 28)
    for index in np.argsort(scores)[::-1]:
        score = float(scores[index])
        if score < maximum * relative_floor:
            break
        note = low_note + int(index)
        fundamental = float(fundamentals[index])
        # A candidate explained mostly by its own upper partials is unlikely
        # to be an independent key.
        if fundamental < score * 0.16:
            continue
        if any(abs(note - existing) < 2 for existing in chosen):
            continue

        explained_by_harmonic = False
        for existing in chosen:
            difference = note - existing
            if difference in harmonic_intervals:
                parent_fundamental = float(fundamentals[existing - low_note])
                if fundamental < parent_fundamental * 0.72:
                    explained_by_harmonic = True
                    break
            elif -difference in harmonic_intervals:
                parent_fundamental = float(fundamentals[existing - low_note])
                if fundamental < parent_fundamental * 0.55:
                    explained_by_harmonic = True
                    break
        if explained_by_harmonic:
            continue

        chosen.append(note)
        if len(chosen) >= max_notes:
            break
    return set(chosen)


def _fill_short_gaps(active: list[bool], max_gap: int = 1) -> list[bool]:
    result = active[:]
    index = 0
    while index < len(result):
        if result[index]:
            index += 1
            continue
        start = index
        while index < len(result) and not result[index]:
            index += 1
        gap = index - start
        if start > 0 and index < len(result) and gap <= max_gap:
            result[start:index] = [True] * gap
    return result


def _frames_to_events(
    frames: list[set[int]],
    hop_seconds: float,
    min_duration: float,
    time_offset: float = 0.0,
) -> list[dict]:
    if not frames:
        return []
    all_notes = sorted({note for frame in frames for note in frame})
    events: list[dict] = []
    minimum_frames = max(2, int(np.ceil(min_duration / hop_seconds)))

    for note in all_notes:
        active = _fill_short_gaps([note in frame for frame in frames])
        start: int | None = None
        for index in range(len(active) + 1):
            is_active = active[index] if index < len(active) else False
            if is_active and start is None:
                start = index
            elif not is_active and start is not None:
                duration_frames = index - start
                if duration_frames >= minimum_frames:
                    events.append({
                        "midi": note,
                        "note": midi_name(note),
                        "start": round(max(0.0, start * hop_seconds + time_offset), 3),
                        "duration": round(duration_frames * hop_seconds, 3),
                        "velocity": 82,
                    })
                start = None

    events.sort(key=lambda event: (event["start"], event["midi"]))
    return events


def _low_frequency_flux(
    current: np.ndarray,
    previous: np.ndarray | None,
) -> float:
    if previous is None:
        return 0.0
    return float(np.sum(np.maximum(current - previous, 0.0)))


def analyze_audio(path: str | Path, progress: ProgressCallback | None = None) -> dict:
    """Estimate multiple simultaneous melody/bass notes from a mixed recording.

    This is a lightweight, polyphonic first-pass estimator. It does not perform
    source separation and cannot reliably distinguish a true note from every
    harmonic in a dense mix. Results should be reviewed before use.
    """
    samples, sample_rate = _read_mono_pcm(path)
    if len(samples) < 4096:
        raise ValueError("A música é curta demais para analisar.")

    melody_fft_size = 4096
    bass_fft_size = 8192 if len(samples) >= 8192 else 4096
    hop = 512
    melody_window = np.hanning(melody_fft_size).astype(np.float32)
    bass_window = np.hanning(bass_fft_size).astype(np.float32)
    hop_seconds = hop / sample_rate
    frame_count = max(1, 1 + int(np.ceil((len(samples) - bass_fft_size) / hop)))

    melody_frames: list[set[int]] = []
    bass_frames: list[set[int]] = []
    low_flux: list[float] = []
    previous_low: np.ndarray | None = None
    last_reported = -5
    low_frequencies = np.fft.rfftfreq(bass_fft_size, 1.0 / sample_rate)
    low_mask = (low_frequencies >= 35.0) & (low_frequencies <= 160.0)

    for frame_index in range(frame_count):
        offset = frame_index * hop
        melody_frame = samples[offset:offset + melody_fft_size]
        bass_frame = samples[offset:offset + bass_fft_size]
        if len(melody_frame) < melody_fft_size:
            melody_frame = np.pad(melody_frame, (0, melody_fft_size - len(melody_frame)))
        if len(bass_frame) < bass_fft_size:
            bass_frame = np.pad(bass_frame, (0, bass_fft_size - len(bass_frame)))

        rms = float(np.sqrt(np.mean(melody_frame * melody_frame)))
        if rms < 0.0012:
            melody_frames.append(set())
            bass_frames.append(set())
            low_flux.append(0.0)
        else:
            melody_spectrum = _frame_spectrum(melody_frame, melody_window)
            bass_spectrum = _frame_spectrum(bass_frame, bass_window)
            melody_scores, melody_fundamentals = _harmonic_scores(
                melody_spectrum, sample_rate, melody_fft_size, 55, 90
            )
            bass_scores, bass_fundamentals = _harmonic_scores(
                bass_spectrum, sample_rate, bass_fft_size, 28, 54
            )
            bass_notes = _select_pitches(
                bass_scores, bass_fundamentals, 28, max_notes=2, relative_floor=0.48
            )
            melody_notes = _select_pitches(
                melody_scores, melody_fundamentals, 55, max_notes=3, relative_floor=0.52
            )
            # Remove upper-band candidates mostly explained by a selected bass
            # fundamental's harmonic series (for example C3 producing C4).
            harmonic_intervals = (12, 19, 24, 28)
            filtered_melody: set[int] = set()
            for note in melody_notes:
                candidate_strength = float(melody_fundamentals[note - 55])
                explained = False
                for bass_note in bass_notes:
                    if note - bass_note in harmonic_intervals:
                        bass_strength = float(bass_fundamentals[bass_note - 28])
                        melody_amplitude = candidate_strength / melody_fft_size
                        bass_amplitude = bass_strength / bass_fft_size
                        if melody_amplitude < bass_amplitude * 0.82:
                            explained = True
                            break
                if not explained:
                    filtered_melody.add(note)
            melody_frames.append(filtered_melody)
            bass_frames.append(bass_notes)
            current_low = bass_spectrum[low_mask]
            low_flux.append(_low_frequency_flux(current_low, previous_low))
            previous_low = current_low.copy()

        percent = int((frame_index + 1) * 100 / frame_count)
        if progress and percent >= last_reported + 5:
            progress("melody", percent)
            last_reported = percent

    # Centered spectral windows introduce a small timing lead/lag. Compensate
    # by half a window minus a conservative onset-bias estimate.
    melody_time_offset = melody_fft_size / (2.0 * sample_rate)
    bass_time_offset = max(0.0, (bass_fft_size / (2.0 * sample_rate)) - 0.08)
    melody = _frames_to_events(melody_frames, hop_seconds, min_duration=0.08, time_offset=melody_time_offset)
    if progress:
        progress("bass", 5)
    bass = _frames_to_events(bass_frames, hop_seconds, min_duration=0.12, time_offset=bass_time_offset)
    if progress:
        progress("bass", 72)

    flux = np.asarray(low_flux, dtype=np.float32)
    if len(flux) > 2 and float(np.max(flux)) > 0:
        positive = flux[flux > 0]
        threshold = max(float(np.percentile(positive, 75)) * 1.8, float(np.max(flux)) * 0.12)
        peak_indices = [
            index for index in range(1, len(flux) - 1)
            if flux[index] >= threshold
            and flux[index] > flux[index - 1]
            and flux[index] >= flux[index + 1]
        ]
        impacts: list[float] = []
        for index in peak_indices:
            timestamp = index * hop_seconds
            if not impacts or timestamp - impacts[-1] >= 0.16:
                impacts.append(timestamp)
    else:
        impacts = []

    if progress:
        progress("bass", 100)

    return {
        "duration": round(len(samples) / sample_rate, 2),
        "sample_rate": sample_rate,
        "melody": melody,
        "bass": bass,
        "low_impacts": [round(value, 2) for value in impacts],
        "note_count": len(melody) + len(bass),
        "method": "Dual-window polyphonic harmonic salience (V0.2 estimate)",
    }

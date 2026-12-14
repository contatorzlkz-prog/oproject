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
            raise ValueError("A V0.3 limita cada música a 5 minutos para controlar a memória.")
        raw = wav.readframes(frame_count)

    samples = np.frombuffer(raw, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples.astype(np.float32) / 32768.0, sample_rate


def _frame_spectrum(frame: np.ndarray, window: np.ndarray) -> np.ndarray:
    return np.abs(np.fft.rfft(frame * window))


def _peak_near(spectrum: np.ndarray, frequency: float, sample_rate: int, fft_size: int) -> float:
    if frequency <= 0.0 or frequency >= sample_rate / 2:
        return 0.0
    center = frequency * fft_size / sample_rate
    left = max(1, int(np.floor(center)) - 1)
    right = min(len(spectrum), int(np.ceil(center)) + 2)
    return float(np.max(spectrum[left:right])) if left < right else 0.0


def _spectral_flatness(
    spectrum: np.ndarray,
    sample_rate: int,
    fft_size: int,
    low_hz: float,
    high_hz: float,
) -> float:
    left = max(1, int(low_hz * fft_size / sample_rate))
    right = min(len(spectrum), int(high_hz * fft_size / sample_rate))
    band = spectrum[left:right]
    if band.size == 0:
        return 1.0
    arithmetic = float(np.mean(band)) + 1e-9
    geometric = float(np.exp(np.mean(np.log(band + 1e-9))))
    return geometric / arithmetic


def _harmonic_scores(
    spectrum: np.ndarray,
    sample_rate: int,
    fft_size: int,
    low_note: int,
    high_note: int,
) -> tuple[np.ndarray, np.ndarray]:
    scores = np.zeros(high_note - low_note + 1, dtype=np.float32)
    fundamentals = np.zeros_like(scores)
    weights = (1.0, 0.50, 0.28, 0.18)

    for note in range(low_note, high_note + 1):
        fundamental_hz = 440.0 * (2.0 ** ((note - 69) / 12.0))
        fundamental = _peak_near(spectrum, fundamental_hz, sample_rate, fft_size)
        fundamentals[note - low_note] = fundamental
        score = 0.0
        for harmonic, weight in enumerate(weights, start=1):
            score += _peak_near(
                spectrum, fundamental_hz * harmonic, sample_rate, fft_size
            ) * weight
        scores[note - low_note] = score

    return scores, fundamentals


def _pick_dominant_pitch(
    spectrum: np.ndarray,
    sample_rate: int,
    fft_size: int,
    low_note: int,
    high_note: int,
    minimum_ratio: float,
    flatness_limit: float,
    flatness_band: tuple[float, float],
) -> tuple[int | None, float, float]:
    flatness = _spectral_flatness(
        spectrum, sample_rate, fft_size, flatness_band[0], flatness_band[1]
    )
    if flatness > flatness_limit:
        return None, 0.0, flatness

    scores, fundamentals = _harmonic_scores(
        spectrum, sample_rate, fft_size, low_note, high_note
    )
    total_energy = float(np.sum(spectrum)) + 1e-9
    strongest_bin = float(np.max(spectrum)) if spectrum.size else 0.0

    for index in np.argsort(scores)[::-1]:
        score = float(scores[index])
        if score / total_energy < minimum_ratio:
            break
        fundamental = float(fundamentals[index])
        # Reject candidates whose fundamental is too weak relative to their
        # harmonic stack. This removes many notes that are only overtones.
        if fundamental < max(strongest_bin * 0.012, score * 0.22):
            continue
        return low_note + int(index), score / total_energy, flatness

    return None, 0.0, flatness


def _stabilize_sequence(
    sequence: list[int | None],
    minimum_run: int,
    window_size: int = 5,
) -> list[int | None]:
    if not sequence:
        return []

    radius = window_size // 2
    smoothed: list[int | None] = []
    for index, current in enumerate(sequence):
        start = max(0, index - radius)
        end = min(len(sequence), index + radius + 1)
        nearby = [value for value in sequence[start:end] if value is not None]
        if not nearby:
            smoothed.append(None)
            continue

        counts: dict[int, int] = {}
        for value in nearby:
            counts[value] = counts.get(value, 0) + 1
        dominant = max(counts, key=counts.get)
        required = max(2, int(np.ceil((end - start) * 0.45)))
        smoothed.append(dominant if counts[dominant] >= required else current)

    # Remove brief isolated pitch changes instead of turning every spectral
    # fluctuation into another piano note.
    result = smoothed[:]
    runs: list[tuple[int, int, int | None]] = []
    index = 0
    while index < len(result):
        end = index + 1
        while end < len(result) and result[end] == result[index]:
            end += 1
        runs.append((index, end, result[index]))
        index = end

    for run_index, (start, end, note) in enumerate(runs):
        if note is None or end - start >= minimum_run:
            continue
        previous_note = runs[run_index - 1][2] if run_index > 0 else None
        next_note = runs[run_index + 1][2] if run_index + 1 < len(runs) else None
        replacement = previous_note if previous_note is not None and previous_note == next_note else None
        for frame_index in range(start, end):
            result[frame_index] = replacement

    # Bridge only a one-frame dropout when the same note exists on both sides.
    for index in range(1, len(result) - 1):
        if result[index] is None and result[index - 1] is not None and result[index - 1] == result[index + 1]:
            result[index] = result[index - 1]

    return result


def _frames_to_events(
    sequence: list[int | None],
    confidence: list[float],
    hop_seconds: float,
    minimum_frames: int,
    time_offset: float,
    velocity_base: int,
) -> list[dict]:
    events: list[dict] = []
    index = 0
    while index < len(sequence):
        note = sequence[index]
        if note is None:
            index += 1
            continue

        end = index + 1
        while end < len(sequence) and sequence[end] == note:
            end += 1

        if end - index >= minimum_frames:
            average_confidence = float(np.mean(confidence[index:end])) if confidence else 0.0
            velocity = int(np.clip(velocity_base + (average_confidence * 150.0), 96, 120))
            events.append({
                "midi": int(note),
                "note": midi_name(int(note)),
                "start": round(max(0.0, index * hop_seconds + time_offset), 3),
                "duration": round((end - index) * hop_seconds, 3),
                "velocity": velocity,
            })
        index = end

    return events


def _low_band_flux(current: np.ndarray, previous: np.ndarray | None) -> float:
    if previous is None:
        return 0.0
    return float(np.sum(np.maximum(current - previous, 0.0)))


def analyze_audio(path: str | Path, progress: ProgressCallback | None = None) -> dict:
    """Build a reduced piano arrangement: one lead line and one bass line.

    The source remains a mixed recording. This is a lightweight spectral
    estimator, not AI source separation. Percussive/noisy frames and short
    unstable pitch runs are discarded so the MIDI focuses on musical lines.
    """
    samples, sample_rate = _read_mono_pcm(path)
    if len(samples) < 4096:
        raise ValueError("A música é curta demais para analisar.")

    melody_fft_size = 4096
    bass_fft_size = 8192 if len(samples) >= 8192 else 4096
    hop = 1024
    melody_window = np.hanning(melody_fft_size).astype(np.float32)
    bass_window = np.hanning(bass_fft_size).astype(np.float32)
    hop_seconds = hop / sample_rate
    frame_count = max(1, 1 + int(np.ceil((len(samples) - bass_fft_size) / hop)))

    melody_sequence: list[int | None] = []
    bass_sequence: list[int | None] = []
    melody_confidence: list[float] = []
    bass_confidence: list[float] = []
    low_flux: list[float] = []
    previous_low: np.ndarray | None = None
    last_reported = -5

    low_freqs = np.fft.rfftfreq(bass_fft_size, 1.0 / sample_rate)
    low_mask = (low_freqs >= 35.0) & (low_freqs <= 160.0)

    for frame_index in range(frame_count):
        offset = frame_index * hop
        melody_frame = samples[offset:offset + melody_fft_size]
        bass_frame = samples[offset:offset + bass_fft_size]
        if melody_frame.size < melody_fft_size:
            melody_frame = np.pad(melody_frame, (0, melody_fft_size - melody_frame.size))
        if bass_frame.size < bass_fft_size:
            bass_frame = np.pad(bass_frame, (0, bass_fft_size - bass_frame.size))

        rms = float(np.sqrt(np.mean(melody_frame * melody_frame)))
        if rms < 0.0015:
            melody_sequence.append(None)
            bass_sequence.append(None)
            melody_confidence.append(0.0)
            bass_confidence.append(0.0)
            low_flux.append(0.0)
        else:
            melody_spectrum = _frame_spectrum(melody_frame, melody_window)
            bass_spectrum = _frame_spectrum(bass_frame, bass_window)

            melody_note, melody_score, _ = _pick_dominant_pitch(
                melody_spectrum,
                sample_rate,
                melody_fft_size,
                57,
                88,
                minimum_ratio=0.020,
                flatness_limit=0.62,
                flatness_band=(170.0, 2400.0),
            )
            bass_note, bass_score, _ = _pick_dominant_pitch(
                bass_spectrum,
                sample_rate,
                bass_fft_size,
                33,
                56,
                minimum_ratio=0.022,
                flatness_limit=0.72,
                flatness_band=(35.0, 260.0),
            )

            melody_sequence.append(melody_note)
            bass_sequence.append(bass_note)
            melody_confidence.append(melody_score)
            bass_confidence.append(bass_score)

            current_low = bass_spectrum[low_mask]
            low_flux.append(_low_band_flux(current_low, previous_low))
            previous_low = current_low.copy()

        percent = int((frame_index + 1) * 100 / frame_count)
        if progress and percent >= last_reported + 5:
            progress("melody", percent)
            last_reported = percent

    melody_sequence = _stabilize_sequence(
        melody_sequence, minimum_run=max(2, int(np.ceil(0.12 / hop_seconds)))
    )
    bass_sequence = _stabilize_sequence(
        bass_sequence, minimum_run=max(3, int(np.ceil(0.16 / hop_seconds)))
    )

    melody = _frames_to_events(
        melody_sequence,
        melody_confidence,
        hop_seconds,
        minimum_frames=max(2, int(np.ceil(0.12 / hop_seconds))),
        time_offset=melody_fft_size / (2.0 * sample_rate),
        velocity_base=100,
    )
    if progress:
        progress("bass", 8)

    bass = _frames_to_events(
        bass_sequence,
        bass_confidence,
        hop_seconds,
        minimum_frames=max(3, int(np.ceil(0.16 / hop_seconds))),
        time_offset=max(0.0, bass_fft_size / (2.0 * sample_rate) - 0.07),
        velocity_base=96,
    )
    if progress:
        progress("bass", 72)

    flux = np.asarray(low_flux, dtype=np.float32)
    positive = flux[flux > 0]
    if len(flux) > 2 and positive.size:
        threshold = max(float(np.percentile(positive, 78)) * 1.7, float(np.max(flux)) * 0.14)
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
        "method": "Focused lead + bass spectral tracking (V0.3)",
    }

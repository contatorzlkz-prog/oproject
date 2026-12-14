from __future__ import annotations

import wave
from pathlib import Path
from typing import Callable

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from scipy.ndimage import median_filter

from piano_engine.harmony import analyze_harmony, apply_harmonic_foundation

ProgressCallback = Callable[[str, int], None]
NOTE_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
# Equal-tempered intervals of the first sixteen integer harmonics.
HARMONIC_INTERVALS = (12, 19, 24, 28, 31, 34, 36, 38, 40, 42, 43, 44, 46, 47, 48)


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
            raise ValueError("A V0.5 limita cada música a 5 minutos por conversão.")
        raw = wav.readframes(frame_count)

    samples = np.frombuffer(raw, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples.astype(np.float32) / 32768.0, sample_rate


def _stft_magnitude(
    samples: np.ndarray,
    sample_rate: int,
    fft_size: int,
    hop: int,
    progress: ProgressCallback | None = None,
) -> np.ndarray:
    padding = fft_size // 2
    frame_count = 1 + int(np.ceil(len(samples) / hop))
    padded = np.pad(samples, (padding, padding + hop))
    frames = sliding_window_view(padded, fft_size)[::hop][:frame_count]
    window = np.hanning(fft_size).astype(np.float32)
    magnitude = np.empty((frame_count, fft_size // 2 + 1), dtype=np.float32)

    # Small FFT blocks prevent a large temporary array on 4 GB machines.
    for start in range(0, frame_count, 128):
        end = min(frame_count, start + 128)
        block = frames[start:end] * window[None, :]
        magnitude[start:end] = np.abs(np.fft.rfft(block, axis=1)).astype(np.float32)
        if progress:
            progress("spectrogram", int(5 + 90 * end / frame_count))
    return magnitude.T


def _harmonic_component(magnitude: np.ndarray, progress: ProgressCallback | None) -> np.ndarray:
    # Apply median filters in frame blocks. This keeps temporary memory bounded
    # and provides real progress updates instead of a frozen percentage.
    frame_count = magnitude.shape[1]
    harmonic_reference = np.empty_like(magnitude)
    if progress:
        progress("hpss", 3)

    block_frames = 128
    time_radius = 8
    for start in range(0, frame_count, block_frames):
        end = min(frame_count, start + block_frames)
        extended_start = max(0, start - time_radius)
        extended_end = min(frame_count, end + time_radius)
        filtered = median_filter(
            magnitude[:, extended_start:extended_end],
            size=(1, 17),
            mode="nearest",
        )
        core_start = start - extended_start
        harmonic_reference[:, start:end] = filtered[
            :, core_start:core_start + (end - start)
        ]
        if progress:
            progress("hpss", int(5 + 43 * end / frame_count))
        del filtered

    percussive_reference = np.empty_like(magnitude)
    for start in range(0, frame_count, block_frames):
        end = min(frame_count, start + block_frames)
        percussive_reference[:, start:end] = median_filter(
            magnitude[:, start:end],
            size=(15, 1),
            mode="nearest",
        )
        if progress:
            progress("hpss", int(50 + 43 * end / frame_count))

    harmonic_power = harmonic_reference * harmonic_reference
    percussive_power = percussive_reference * percussive_reference
    mask = harmonic_power / (harmonic_power + percussive_power + 1e-9)
    harmonic = magnitude * mask
    del harmonic_reference, percussive_reference, harmonic_power, percussive_power, mask
    if progress:
        progress("hpss", 100)
    return harmonic


def _build_pitch_salience(
    harmonic: np.ndarray,
    sample_rate: int,
    fft_size: int,
    progress: ProgressCallback | None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    # Local spectral whitening makes quiet fundamentals less likely to vanish
    # under a loud mix. The 0.65 exponent avoids over-amplifying empty bins.
    if progress:
        progress("salience", 5)
    local_floor = np.empty_like(harmonic)
    frame_count = harmonic.shape[1]
    for start in range(0, frame_count, 128):
        end = min(frame_count, start + 128)
        local_floor[:, start:end] = median_filter(
            harmonic[:, start:end], size=(9, 1), mode="nearest"
        )
        if progress:
            progress("salience", int(5 + 25 * end / frame_count))
    mean_floor = np.mean(harmonic, axis=0, keepdims=True) * 0.025
    whitened = harmonic / np.power(np.maximum(local_floor + mean_floor, 1e-7), 0.65)
    del local_floor, mean_floor

    low_note, high_note = 28, 92
    notes = np.arange(low_note, high_note + 1)
    fundamentals_hz = 440.0 * (2.0 ** ((notes - 69) / 12.0))
    weights = (1.0, 0.55, 0.32, 0.19, 0.12)
    offsets = np.array([-1, 0, 1])
    frame_count = whitened.shape[1]
    scores = np.zeros((frame_count, len(notes)), dtype=np.float32)
    fundamentals = np.zeros_like(scores)

    for harmonic_number, weight in enumerate(weights, start=1):
        frequencies = fundamentals_hz * harmonic_number
        valid = frequencies < sample_rate * 0.48
        if not np.any(valid):
            continue
        bins = np.rint(frequencies[valid] * fft_size / sample_rate).astype(int)
        indices = np.clip(bins[:, None] + offsets[None, :], 1, whitened.shape[0] - 1)
        peaks = whitened[indices, :].max(axis=1).T
        scores[:, valid] += peaks * weight
        if harmonic_number == 1:
            raw_peaks = harmonic[indices, :].max(axis=1).T
            fundamentals[:, valid] = raw_peaks
        if progress:
            progress("salience", 5 + int(harmonic_number * 18))

    del whitened
    if progress:
        progress("salience", 100)
    return scores, fundamentals, notes


def _select_frame_notes(
    scores: np.ndarray,
    fundamentals: np.ndarray,
    notes: np.ndarray,
    low_note: int,
    high_note: int,
    maximum: int,
    relative_floor: float,
    previous_notes: set[int] | None = None,
    recent_note_counts: dict[int, int] | None = None,
) -> tuple[set[int], dict[int, float]]:
    start = low_note - int(notes[0])
    end = high_note - int(notes[0]) + 1
    local_scores = scores[start:end]
    local_fundamentals = fundamentals[start:end]
    if local_scores.size == 0 or float(np.max(local_scores)) <= 1e-8:
        return set(), {}

    maximum_fundamental = float(np.max(local_fundamentals)) + 1e-9
    # Rank candidates by harmonic fit while preferring a real fundamental over
    # an overtone that only looks strong after spectral whitening.
    rank_scores = local_scores * np.power(
        np.maximum(local_fundamentals / maximum_fundamental, 1e-5), 0.48
    )
    # A small continuity bonus stabilizes sustained chord tones when their
    # spectral ranking fluctuates slightly between adjacent analysis frames.
    if previous_notes:
        for previous_note in previous_notes:
            previous_index = previous_note - low_note
            if 0 <= previous_index < rank_scores.size:
                rank_scores[previous_index] *= 1.06
    if recent_note_counts:
        for recent_note, age in recent_note_counts.items():
            recent_index = recent_note - low_note
            if 0 <= recent_index < rank_scores.size and age >= 2:
                rank_scores[recent_index] *= 1.04
    order = np.argsort(rank_scores)[::-1]
    maximum_score = float(rank_scores[order[0]])
    chosen: list[int] = []
    strengths: dict[int, float] = {}
    harmonic_intervals = HARMONIC_INTERVALS

    for index in order:
        score = float(rank_scores[index])
        note = low_note + int(index)
        recent_count = (recent_note_counts or {}).get(note, 0)
        # Hysteresis: an already established note may remain active at a
        # slightly lower level than a newly appearing candidate. New notes
        # still need full onset evidence, avoiding frame-to-frame note swaps.
        retention = 0.90 if recent_count >= 2 else 1.0
        if score < maximum_score * relative_floor * retention:
            continue
        fundamental = float(local_fundamentals[index])
        if fundamental < maximum_fundamental * 0.10:
            continue
        if any(abs(note - existing) <= 1 for existing in chosen):
            continue

        explained = False
        for existing in chosen:
            difference = note - existing
            parent_strength = float(local_fundamentals[existing - low_note])
            if difference in harmonic_intervals and fundamental <= parent_strength * 1.55:
                explained = True
                break
        if explained:
            continue

        chosen.append(note)
        strengths[note] = float(np.clip(score / (maximum_score + 1e-9), 0.0, 1.0))
        # Keep a wider candidate pool until lower fundamentals have had a
        # chance to explain their upper partials. Trimming first would often
        # discard a quiet vocal root and retain only its loud formants.
        if len(chosen) >= maximum + 8:
            break

    # A second pass makes harmonic rejection independent of candidate ranking.
    # This matters when a vocal's second or third partial is louder than F0.
    explained_notes: set[int] = set()
    for upper_note in chosen:
        upper_fundamental = float(local_fundamentals[upper_note - low_note])
        for lower_note in chosen:
            if lower_note >= upper_note:
                continue
            if upper_note - lower_note not in HARMONIC_INTERVALS:
                continue
            lower_fundamental = float(local_fundamentals[lower_note - low_note])
            if upper_fundamental <= lower_fundamental * 1.55:
                explained_notes.add(upper_note)
                break

    for note in explained_notes:
        chosen.remove(note)
        strengths.pop(note, None)

    if len(chosen) > maximum:
        retained = set(sorted(
            chosen,
            key=lambda note: float(rank_scores[note - low_note]),
            reverse=True,
        )[:maximum])
        chosen = [note for note in chosen if note in retained]
        strengths = {note: strengths[note] for note in chosen}

    return set(chosen), strengths


def _fill_short_gaps(active: np.ndarray, maximum_gap: int = 1) -> np.ndarray:
    result = active.copy()
    changes = np.diff(np.r_[0, result.astype(np.int8), 0])
    starts = np.flatnonzero(changes == 1)
    ends = np.flatnonzero(changes == -1)
    for left, right in zip(ends[:-1], starts[1:]):
        if right - left <= maximum_gap:
            result[left:right] = True
    return result


def _fill_supported_gaps(
    active: np.ndarray,
    evidence: np.ndarray,
    maximum_gap: int = 2,
    minimum_edge_strength: float = 0.56,
) -> np.ndarray:
    """Bridge brief dropouts only when both sides have reliable note evidence."""
    result = active.copy()
    changes = np.diff(np.r_[0, result.astype(np.int8), 0])
    starts = np.flatnonzero(changes == 1)
    ends = np.flatnonzero(changes == -1)
    for left, right in zip(ends[:-1], starts[1:]):
        gap = right - left
        if (
            0 < gap <= maximum_gap
            and left > 0
            and right < len(result)
            and evidence[left - 1] >= minimum_edge_strength
            and evidence[right] >= minimum_edge_strength
        ):
            result[left:right] = True
    return result


def _frames_to_events(
    frames: list[set[int]],
    strengths: list[dict[int, float]],
    hop_seconds: float,
    minimum_duration: float,
    onset_correction: float,
    release_correction: float,
    velocity_base: int,
    short_note_confidence: float = 0.50,
) -> list[dict]:
    if not frames:
        return []
    all_notes = sorted({note for frame in frames for note in frame})
    minimum_frames = max(2, int(np.ceil(minimum_duration / hop_seconds)))
    events: list[dict] = []

    for note in all_notes:
        active = np.fromiter((note in frame for frame in frames), dtype=np.uint8, count=len(frames))
        evidence = np.fromiter(
            (frame_strengths.get(note, 0.0) for frame_strengths in strengths),
            dtype=np.float32,
            count=len(strengths),
        )
        active = median_filter(active, size=3, mode="nearest").astype(bool)
        active = _fill_supported_gaps(
            active,
            evidence,
            maximum_gap=2,
            minimum_edge_strength=0.56,
        )
        changes = np.diff(np.r_[0, active.astype(np.int8), 0])
        starts = np.flatnonzero(changes == 1)
        ends = np.flatnonzero(changes == -1)

        for start_frame, end_frame in zip(starts, ends):
            if end_frame - start_frame < minimum_frames:
                continue
            start = max(0.0, start_frame * hop_seconds + onset_correction)
            end = max(start + 0.09, end_frame * hop_seconds - release_correction)
            event_strengths = [
                frame_strengths[note]
                for frame_strengths in strengths[start_frame:end_frame]
                if note in frame_strengths
            ]
            strength = float(np.mean(event_strengths)) if event_strengths else 0.5
            # Very short events need stronger evidence than sustained notes.
            # Strong attacks are retained, so this does not impose a blanket
            # minimum duration on fast legitimate notes.
            event_frames = end_frame - start_frame
            if event_frames <= 5 and strength < short_note_confidence:
                continue
            velocity = int(np.clip(velocity_base + strength * 30, 64, 112))
            events.append({
                "midi": note,
                "note": midi_name(note),
                "start": round(start, 3),
                "duration": round(end - start, 3),
                "velocity": velocity,
                "confidence": round(float(np.clip(strength, 0.0, 1.0)), 3),
            })

    events.sort(key=lambda event: (event["start"], event["midi"]))
    return events


def analyze_audio(
    path: str | Path,
    progress: ProgressCallback | None = None,
    profile: str = "full",
) -> dict:
    """Estimate polyphonic piano notes directly from a mono audio mix.

    The default profile tracks upper harmony and bass simultaneously. Optional
    profiles remain available for focused analyses of already isolated audio.
    """
    profiles = {
        "full": {
            # Cover the lower accompaniment register instead of leaving a
            # C3-B3 gap, while retaining separate bass and upper-voice limits.
            "melody": (55, 88, 4, 0.40),
            "bass": (28, 54, 2, 0.40),
            "melody_duration": 0.075,
            "bass_duration": 0.09,
        },
        "vocal": {
            "melody": (50, 90, 3, 0.45),
            "bass": None,
            "melody_duration": 0.10,
            "bass_duration": 0.17,
        },
        "other": {
            "melody": (48, 88, 4, 0.40),
            "bass": (34, 60, 3, 0.42),
            "melody_duration": 0.105,
            "bass_duration": 0.13,
        },
        "bass": {
            "melody": None,
            "bass": (28, 62, 3, 0.40),
            "melody_duration": 0.13,
            "bass_duration": 0.12,
        },
    }
    if profile not in profiles:
        raise ValueError(f"Perfil de análise desconhecido: {profile}")

    settings = profiles[profile]
    samples, sample_rate = _read_mono_pcm(path)
    if sample_rate > 16000:
        raise ValueError("O áudio precisa estar preparado em 11025 Hz.")
    if len(samples) < 4096:
        raise ValueError("A faixa separada é curta demais para analisar.")

    fft_size = 4096
    hop = 256
    hop_seconds = hop / sample_rate
    if progress:
        progress("spectrogram", 5)
    magnitude = _stft_magnitude(
        samples, sample_rate, fft_size, hop, progress=progress
    )
    if progress:
        progress("spectrogram", 100)

    harmonic = _harmonic_component(magnitude, progress)
    del magnitude
    scores, fundamentals, notes = _build_pitch_salience(
        harmonic, sample_rate, fft_size, progress
    )
    low_energy = np.mean(harmonic[:90, :] ** 2, axis=0) if harmonic.size else np.array([])
    del harmonic
    source_duration = len(samples) / sample_rate

    frame_count = scores.shape[0]
    melody_frames: list[set[int]] = []
    bass_frames: list[set[int]] = []
    melody_strengths: list[dict[int, float]] = []
    bass_strengths: list[dict[int, float]] = []
    previous_melody: set[int] = set()
    previous_bass: set[int] = set()
    melody_history: list[set[int]] = []
    bass_history: list[set[int]] = []
    last_percent = -1
    melody_config = settings["melody"]
    bass_config = settings["bass"]

    for frame_index in range(frame_count):
        melody_recent_counts: dict[int, int] = {}
        bass_recent_counts: dict[int, int] = {}
        for history_frame in melody_history:
            for note in history_frame:
                melody_recent_counts[note] = melody_recent_counts.get(note, 0) + 1
        for history_frame in bass_history:
            for note in history_frame:
                bass_recent_counts[note] = bass_recent_counts.get(note, 0) + 1

        if melody_config is not None:
            melody, melody_strength = _select_frame_notes(
                scores[frame_index], fundamentals[frame_index], notes,
                low_note=melody_config[0],
                high_note=melody_config[1],
                maximum=melody_config[2],
                relative_floor=melody_config[3],
                previous_notes=previous_melody,
                recent_note_counts=melody_recent_counts,
            )
        else:
            melody, melody_strength = set(), {}

        if bass_config is not None:
            bass, bass_strength = _select_frame_notes(
                scores[frame_index], fundamentals[frame_index], notes,
                low_note=bass_config[0],
                high_note=bass_config[1],
                maximum=bass_config[2],
                relative_floor=bass_config[3],
                previous_notes=previous_bass,
                recent_note_counts=bass_recent_counts,
            )
        else:
            bass, bass_strength = set(), {}

        if melody and bass:
            harmonic_intervals = (12, 19, 24, 28, 31, 34, 36, 38, 40)
            for upper_note in list(melody):
                for bass_note in bass:
                    difference = upper_note - bass_note
                    if difference in harmonic_intervals:
                        upper_strength = float(
                            fundamentals[frame_index, upper_note - int(notes[0])]
                        )
                        bass_strength_raw = float(
                            fundamentals[frame_index, bass_note - int(notes[0])]
                        )
                        if upper_strength < bass_strength_raw * 0.48:
                            melody.remove(upper_note)
                            melody_strength.pop(upper_note, None)
                            break

            # Reject a weak low-frequency subharmonic when a much stronger
            # upper fundamental explains the same harmonic family. This keeps
            # a solo vocal's octave leakage from masquerading as a bass line.
            for bass_note in list(bass):
                bass_fundamental = float(
                    fundamentals[frame_index, bass_note - int(notes[0])]
                )
                for upper_note in melody:
                    if upper_note - bass_note not in harmonic_intervals:
                        continue
                    upper_fundamental = float(
                        fundamentals[frame_index, upper_note - int(notes[0])]
                    )
                    if bass_fundamental < upper_fundamental * 0.20:
                        bass.remove(bass_note)
                        bass_strength.pop(bass_note, None)
                        break

        previous_melody = set(melody)
        previous_bass = set(bass)
        melody_history.append(set(melody))
        bass_history.append(set(bass))
        if len(melody_history) > 3:
            melody_history.pop(0)
        if len(bass_history) > 3:
            bass_history.pop(0)
        melody_frames.append(melody)
        bass_frames.append(bass)
        melody_strengths.append(melody_strength)
        bass_strengths.append(bass_strength)
        percent = int((frame_index + 1) * 100 / frame_count)
        if progress and percent >= last_percent + 5:
            progress("tracking", percent)
            last_percent = percent

    # Harmony is estimated only from pitches that passed the polyphonic note
    # tracker and its overtone rejection. Raw spectral salience alone can turn
    # a single vocal formant stack into a false major/minor triad.
    harmonic_evidence = np.zeros_like(scores)
    for evidence_frame, (upper_notes, lower_notes) in enumerate(
        zip(melody_frames, bass_frames)
    ):
        for pitch in upper_notes | lower_notes:
            pitch_index = pitch - int(notes[0])
            if 0 <= pitch_index < harmonic_evidence.shape[1]:
                # Chord evidence must come from energy at the note's own
                # fundamental frequency, not the salience sum of its overtones.
                harmonic_evidence[evidence_frame, pitch_index] = fundamentals[
                    evidence_frame, pitch_index
                ]
    harmony = analyze_harmony(
        harmonic_evidence,
        notes,
        hop_seconds=hop_seconds,
        duration=source_duration,
    )
    del harmonic_evidence, scores, fundamentals
    melody = _frames_to_events(
        melody_frames,
        melody_strengths,
        hop_seconds,
        minimum_duration=settings["melody_duration"],
        onset_correction=0.035,
        release_correction=0.025,
        velocity_base=77 if profile == "vocal" else 73,
    ) if melody_config is not None else []
    bass = _frames_to_events(
        bass_frames,
        bass_strengths,
        hop_seconds,
        minimum_duration=settings["bass_duration"],
        onset_correction=0.035,
        release_correction=0.025,
        velocity_base=70,
        short_note_confidence=0.64,
    ) if bass_config is not None else []

    if profile == "full":
        melody, bass, foundation_metrics = apply_harmonic_foundation(
            melody,
            bass,
            harmony,
        )
    else:
        foundation_metrics = {
            "generated_chord_notes": 0,
            "generated_bass_notes": 0,
            "filtered_melody_notes": 0,
            "filtered_bass_notes": 0,
        }

    impacts: list[float] = []
    if len(low_energy) > 2:
        flux = np.maximum(np.diff(low_energy, prepend=low_energy[0]), 0.0)
        threshold = max(float(np.percentile(flux, 92)), float(np.max(flux)) * 0.18)
        for index in range(1, len(flux) - 1):
            if (
                flux[index] >= threshold
                and flux[index] > flux[index - 1]
                and flux[index] >= flux[index + 1]
            ):
                timestamp = index * hop_seconds
                if not impacts or timestamp - impacts[-1] >= 0.18:
                    impacts.append(round(timestamp, 2))

    melody_coverage = float(np.mean([bool(frame) for frame in melody_frames]))
    bass_coverage = float(np.mean([bool(frame) for frame in bass_frames]))
    simultaneous = sum(
        float(event["duration"]) for event in melody + bass
    ) / max(source_duration, 0.001)
    if progress:
        progress("tracking", 100)

    return {
        "duration": round(source_duration, 3),
        "sample_rate": sample_rate,
        "profile": profile,
        "melody": melody,
        "bass": bass,
        "low_impacts": impacts,
        "note_count": len(melody) + len(bass),
        "method": f"native mixed-audio DSP + Harmonic Foundation V2 ({profile})",
        "harmony": {
            "key": harmony.get("key"),
            "mode": harmony.get("mode"),
            "key_confidence": harmony.get("key_confidence", 0.0),
            "progression": [chord["label"] for chord in harmony.get("chords", [])],
            "chord_count": len(harmony.get("chords", [])),
            "foundation": foundation_metrics,
        },
        "coverage": {
            "melody": round(melody_coverage, 3),
            "bass": round(bass_coverage, 3),
        },
        "average_simultaneous_notes": round(simultaneous, 2),
    }


def detect_percussion_onsets(
    path: str | Path,
    minimum_interval: float = 0.075,
    progress: ProgressCallback | None = None,
) -> list[float]:
    """Detect rhythmic transients in the full mix, without converting them to piano notes."""
    samples, sample_rate = _read_mono_pcm(path)
    if len(samples) < 2048:
        return []

    fft_size = 1024
    hop = 256
    magnitude = _stft_magnitude(
        samples,
        sample_rate,
        fft_size,
        hop,
        progress=(
            (lambda _, value: progress("percussion", value))
            if progress else None
        ),
    )
    compressed = np.log1p(magnitude)
    spectral_flux = np.maximum(
        np.diff(compressed, axis=1, prepend=compressed[:, :1]), 0.0
    ).sum(axis=0)
    del magnitude, compressed

    if spectral_flux.size < 3 or float(np.max(spectral_flux)) <= 1e-6:
        if progress:
            progress("percussion", 100)
        return []
    smoothed = median_filter(spectral_flux, size=3, mode="nearest")
    threshold = max(
        float(np.percentile(smoothed, 88)),
        float(np.max(smoothed)) * 0.075,
    )
    minimum_frames = max(1, int(round(minimum_interval * sample_rate / hop)))
    peaks: list[float] = []
    last_frame = -minimum_frames
    for index in range(1, len(smoothed) - 1):
        if (
            smoothed[index] >= threshold
            and smoothed[index] >= smoothed[index - 1]
            and smoothed[index] > smoothed[index + 1]
            and index - last_frame >= minimum_frames
        ):
            peaks.append(round(index * hop / sample_rate, 3))
            last_frame = index
    if progress:
        progress("percussion", 100)
    return peaks

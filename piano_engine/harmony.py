from __future__ import annotations

from itertools import groupby

import numpy as np

NOTE_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
CHORD_TYPES = {
    "major": (0, 4, 7),
    "minor": (0, 3, 7),
    "diminished": (0, 3, 6),
}
QUALITY_SUFFIX = {"major": "", "minor": "m", "diminished": "dim"}
MAJOR_SCALE = (0, 2, 4, 5, 7, 9, 11)
MINOR_SCALE = (0, 2, 3, 5, 7, 8, 10)
MAJOR_KEY_PROFILE = np.asarray(
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    dtype=np.float64,
)
MINOR_KEY_PROFILE = np.asarray(
    [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
    dtype=np.float64,
)


def _key_candidates(chroma_mean: np.ndarray) -> list[tuple[float, int, str]]:
    centered = chroma_mean - float(np.mean(chroma_mean))
    centered_norm = float(np.linalg.norm(centered)) + 1e-9
    results: list[tuple[float, int, str]] = []
    for root in range(12):
        for mode, profile in (
            ("major", MAJOR_KEY_PROFILE),
            ("minor", MINOR_KEY_PROFILE),
        ):
            rotated = np.roll(profile, root)
            rotated = rotated - float(np.mean(rotated))
            score = float(np.dot(centered, rotated) / (
                centered_norm * (float(np.linalg.norm(rotated)) + 1e-9)
            ))
            results.append((score, root, mode))
    return sorted(results, reverse=True)


def _diatonic_chords(root: int, mode: str) -> set[tuple[int, str]]:
    scale = MAJOR_SCALE if mode == "major" else MINOR_SCALE
    qualities = (
        ("major", "minor", "minor", "major", "major", "minor", "diminished")
        if mode == "major"
        else ("minor", "diminished", "major", "minor", "minor", "major", "major")
    )
    return {
        ((root + scale[index]) % 12, qualities[index])
        for index in range(7)
    }


def _transition_cost(
    previous: tuple[int, str],
    current: tuple[int, str],
) -> float:
    previous_root, previous_quality = previous
    current_root, current_quality = current
    if previous == current:
        return 0.0
    if previous_root == current_root:
        return 0.055
    interval = (current_root - previous_root) % 12
    # Fourth/fifth motion is common in functional harmony.
    if interval in (5, 7):
        return 0.075
    # Relative major/minor roots often share two chord tones.
    if interval in (3, 9):
        return 0.095
    return 0.145


def _smooth_short_chord_runs(
    path: list[int],
    emissions: np.ndarray,
    minimum_steps: int = 2,
) -> list[int]:
    if len(path) < 3:
        return path
    result = list(path)
    changed = True
    while changed:
        changed = False
        runs: list[tuple[int, int, int]] = []
        start = 0
        for state, group in groupby(result):
            length = len(list(group))
            runs.append((start, start + length, state))
            start += length
        for index, (left, right, state) in enumerate(runs):
            if right - left >= minimum_steps or len(runs) == 1:
                continue
            left_state = runs[index - 1][2] if index > 0 else None
            right_state = runs[index + 1][2] if index + 1 < len(runs) else None
            if left_state is None:
                replacement = right_state
            elif right_state is None:
                replacement = left_state
            else:
                local_left = float(np.mean(emissions[left:right, left_state]))
                local_right = float(np.mean(emissions[left:right, right_state]))
                replacement = left_state if local_left >= local_right else right_state
            if replacement is not None and replacement != state:
                result[left:right] = [replacement] * (right - left)
                changed = True
                break
    return result


def analyze_harmony(
    scores: np.ndarray,
    notes: np.ndarray,
    hop_seconds: float,
    duration: float,
    window_seconds: float = 0.72,
    step_seconds: float = 0.24,
) -> dict:
    """Estimate key and a temporally coherent triad progression from pitch salience."""
    if scores.ndim != 2 or scores.shape[1] != len(notes):
        raise ValueError("A matriz de saliência não corresponde ao registro de notas.")
    if scores.shape[0] < 4 or len(notes) == 0 or hop_seconds <= 0 or duration <= 0:
        return {"key": None, "mode": None, "key_confidence": 0.0, "chords": []}

    frame_count = scores.shape[0]
    chroma = np.zeros((frame_count, 12), dtype=np.float32)
    bass_chroma = np.zeros((frame_count, 12), dtype=np.float32)
    for index, note_value in enumerate(notes):
        note = int(note_value)
        pitch_class = note % 12
        weight = 0.78 if note < 48 else (0.90 if note > 84 else 1.0)
        chroma[:, pitch_class] += scores[:, index] * weight
        if 28 <= note <= 54:
            bass_chroma[:, pitch_class] += scores[:, index]

    total = chroma.sum(axis=1, keepdims=True)
    normalized_chroma = chroma / np.maximum(total, 1e-8)
    frame_active_pcs = np.count_nonzero(
        chroma > np.maximum(total * 0.10, 1e-7),
        axis=1,
    )
    global_chroma = normalized_chroma.mean(axis=0)
    if float(np.max(total)) <= 1e-7 or float(np.sum(global_chroma)) <= 1e-7:
        return {"key": None, "mode": None, "key_confidence": 0.0, "chords": []}

    key_rank = _key_candidates(global_chroma)
    best_key_score, key_root, key_mode = key_rank[0]
    second_key_score = key_rank[1][0]
    key_confidence = float(np.clip(
        (best_key_score - second_key_score) * 5.0,
        0.0,
        1.0,
    ))
    diatonic = _diatonic_chords(key_root, key_mode)

    window_frames = max(5, int(round(window_seconds / hop_seconds)))
    step_frames = max(2, int(round(step_seconds / hop_seconds)))
    starts = list(range(0, max(1, frame_count - window_frames + 1), step_frames))
    if not starts or starts[-1] + window_frames < frame_count:
        starts.append(max(0, frame_count - window_frames))
    starts = sorted(set(starts))

    chord_states = [
        (root, quality)
        for root in range(12)
        for quality in ("major", "minor", "diminished")
    ]
    emissions = np.zeros((len(starts), len(chord_states)), dtype=np.float64)
    window_valid = np.zeros(len(starts), dtype=bool)
    centers: list[float] = []
    for window_index, frame_start in enumerate(starts):
        frame_end = min(frame_count, frame_start + window_frames)
        local_chroma = normalized_chroma[frame_start:frame_end].mean(axis=0)
        local_bass = bass_chroma[frame_start:frame_end].mean(axis=0)
        bass_energy = float(np.sum(local_bass))
        local_bass = local_bass / (bass_energy + 1e-8)
        polyphony_share = float(np.mean(
            frame_active_pcs[frame_start:frame_end] >= 2
        ))
        centers.append(min(
            duration,
            (frame_start + (frame_end - frame_start) * 0.5) * hop_seconds,
        ))
        # A moving single-note melody is not sufficient evidence for chords.
        # Require simultaneous independent pitch classes in part of the window.
        if polyphony_share < 0.10 or bass_energy <= 1e-7:
            emissions[window_index, :] = -1.0
            continue
        window_valid[window_index] = True
        for state_index, (root, quality) in enumerate(chord_states):
            intervals = CHORD_TYPES[quality]
            root_energy = float(local_chroma[root])
            third_energy = float(local_chroma[(root + intervals[1]) % 12])
            fifth_energy = float(local_chroma[(root + intervals[2]) % 12])
            chord_energy = (
                0.44 * root_energy
                + 0.34 * third_energy
                + 0.22 * fifth_energy
            )
            outside_energy = max(
                0.0,
                1.0 - root_energy - third_energy - fifth_energy,
            )
            bass_support = float(local_bass[root])
            supported_tones = sum(
                value >= max(0.07, float(np.max(local_chroma)) * 0.16)
                for value in (root_energy, third_energy, fifth_energy)
            )
            score = chord_energy - 0.22 * outside_energy + 0.10 * bass_support
            if supported_tones < 2:
                score -= 0.28
            if (root, quality) in diatonic:
                score += 0.025 * key_confidence
            else:
                score -= 0.018 * key_confidence
            emissions[window_index, state_index] = score

    if not bool(np.any(window_valid)):
        return {
            "key": None,
            "mode": None,
            "key_confidence": 0.0,
            "chords": [],
        }

    # Viterbi keeps a plausible progression instead of changing chord on every
    # noisy FFT frame. State transitions favor common fourth/fifth motion.
    values = emissions[0].copy()
    back_pointers = np.zeros((len(starts), len(chord_states)), dtype=np.int16)
    for time_index in range(1, len(starts)):
        next_values = np.empty_like(values)
        for current_index, current_state in enumerate(chord_states):
            candidates = np.asarray([
                values[previous_index]
                - _transition_cost(previous_state, current_state)
                for previous_index, previous_state in enumerate(chord_states)
            ])
            best_previous = int(np.argmax(candidates))
            back_pointers[time_index, current_index] = best_previous
            next_values[current_index] = (
                candidates[best_previous] + emissions[time_index, current_index]
            )
        values = next_values

    state_path = [int(np.argmax(values))]
    for time_index in range(len(starts) - 1, 0, -1):
        state_path.append(int(back_pointers[time_index, state_path[-1]]))
    state_path.reverse()
    state_path = _smooth_short_chord_runs(
        state_path,
        emissions,
        minimum_steps=max(2, int(round(0.48 / step_seconds))),
    )

    boundaries = [0.0]
    for index in range(1, len(centers)):
        boundaries.append((centers[index - 1] + centers[index]) * 0.5)
    boundaries.append(float(duration))

    chords: list[dict] = []
    index = 0
    while index < len(state_path):
        state_index = state_path[index]
        end_index = index + 1
        while end_index < len(state_path) and state_path[end_index] == state_index:
            end_index += 1
        root, quality = chord_states[state_index]
        start_time = max(0.0, boundaries[index])
        end_time = min(float(duration), boundaries[end_index])
        chord_length = end_time - start_time
        valid_indices = [
            item for item in range(index, end_index) if window_valid[item]
        ]
        if chord_length >= 0.38 and valid_indices:
            local_emissions = emissions[valid_indices]
            alternatives = np.delete(local_emissions.mean(axis=0), state_index)
            selected_score = float(local_emissions[:, state_index].mean())
            margin = selected_score - float(np.max(alternatives))
            confidence = float(np.clip(0.48 + margin * 2.4, 0.30, 0.96))
            chords.append({
                "root": int(root),
                "quality": quality,
                "label": NOTE_NAMES[root] + QUALITY_SUFFIX[quality],
                "start": round(start_time, 3),
                "duration": round(chord_length, 3),
                "confidence": round(confidence, 3),
                "pitch_classes": [(root + interval) % 12 for interval in CHORD_TYPES[quality]],
            })
        index = end_index

    return {
        "key": NOTE_NAMES[key_root],
        "mode": key_mode,
        "key_confidence": round(key_confidence, 3),
        "chords": chords,
    }


def _choose_voicing(root: int, quality: str, previous: list[int] | None) -> list[int]:
    intervals = CHORD_TYPES[quality]
    base = 48 + root
    candidates = [
        [base, base + intervals[1], base + intervals[2]],
        [base + intervals[1], base + intervals[2], base + 12],
        [base + intervals[2], base + 12, base + 12 + intervals[1]],
    ]
    if previous is None:
        return candidates[0]
    return min(
        candidates,
        key=lambda candidate: sum(abs(candidate[i] - previous[i]) for i in range(3)),
    )


def _best_chord_at(time_value: float, chords: list[dict]) -> dict | None:
    candidates = [
        chord for chord in chords
        if float(chord["start"]) <= time_value
        < float(chord["start"]) + float(chord["duration"])
    ]
    return max(candidates, key=lambda chord: float(chord["confidence"])) if candidates else None


def _event_confidence(event: dict) -> float:
    try:
        return float(np.clip(float(event.get("confidence", 0.5)), 0.0, 1.0))
    except (TypeError, ValueError):
        return 0.5


def _has_overlap_duplicate(
    events: list[dict],
    pitch: int,
    start: float,
    end: float,
) -> bool:
    for event in events:
        if int(event.get("midi", -1)) != pitch:
            continue
        event_start = float(event["start"])
        event_end = event_start + float(event["duration"])
        overlap = max(0.0, min(end, event_end) - max(start, event_start))
        shorter = max(0.001, min(end - start, event_end - event_start))
        if overlap / shorter >= 0.45:
            return True
    return False


def apply_harmonic_foundation(
    melody: list[dict],
    bass: list[dict],
    harmony: dict,
) -> tuple[list[dict], list[dict], dict]:
    """Filter weak non-chord detections and build a coherent piano chord/bass base."""
    chords = list(harmony.get("chords", []))
    if not chords:
        return melody, bass, {
            "generated_chord_notes": 0,
            "generated_bass_notes": 0,
            "filtered_melody_notes": 0,
            "filtered_bass_notes": 0,
        }

    key_root = NOTE_NAMES.index(harmony["key"]) if harmony.get("key") in NOTE_NAMES else 0
    scale = MAJOR_SCALE if harmony.get("mode") == "major" else MINOR_SCALE
    key_pitches = {(key_root + interval) % 12 for interval in scale}

    filtered_melody: list[dict] = []
    for event in melody:
        start = max(0.0, float(event["start"]))
        duration = max(0.04, float(event["duration"]))
        chord = _best_chord_at(start + duration * 0.5, chords)
        if chord is None:
            if _event_confidence(event) >= 0.82 and duration >= 0.18:
                filtered_melody.append(event)
            continue
        pitch_class = int(event["midi"]) % 12
        chord_tones = set(chord["pitch_classes"])
        confidence = _event_confidence(event)
        if pitch_class in chord_tones:
            filtered_melody.append(event)
        elif (
            pitch_class in key_pitches
            and confidence >= 0.78
            and duration >= 0.16
        ):
            # Preserve a clearly articulated scale passing tone or suspension.
            filtered_melody.append(event)

    filtered_bass: list[dict] = []
    for event in bass:
        start = max(0.0, float(event["start"]))
        duration = max(0.04, float(event["duration"]))
        chord = _best_chord_at(start + duration * 0.5, chords)
        if chord is None:
            continue
        pitch_class = int(event["midi"]) % 12
        preferred_bass = {int(chord["root"]), (int(chord["root"]) + 7) % 12}
        if pitch_class in preferred_bass and _event_confidence(event) >= 0.48:
            filtered_bass.append(event)

    generated_melody = 0
    generated_bass = 0
    previous_voicing: list[int] | None = None
    for chord in chords:
        start = max(0.0, float(chord["start"]))
        end = start + max(0.0, float(chord["duration"]))
        duration = end - start
        if duration < 0.38 or float(chord.get("confidence", 0.0)) < 0.30:
            continue
        voicing = _choose_voicing(
            int(chord["root"]),
            str(chord["quality"]),
            previous_voicing,
        )
        previous_voicing = voicing
        velocity = int(68 + 14 * float(chord["confidence"]))
        for pitch in voicing:
            if _has_overlap_duplicate(filtered_melody, pitch, start, end):
                continue
            filtered_melody.append({
                "midi": pitch,
                "note": f"{NOTE_NAMES[pitch % 12]}{pitch // 12 - 1}",
                "start": round(start, 3),
                "duration": round(duration, 3),
                "velocity": velocity,
                "confidence": float(chord["confidence"]),
                "inserted": True,
                "source": "harmonic_foundation_v2",
            })
            generated_melody += 1

        bass_pitch = 36 + int(chord["root"])
        if not _has_overlap_duplicate(filtered_bass, bass_pitch, start, end):
            filtered_bass.append({
                "midi": bass_pitch,
                "note": f"{NOTE_NAMES[bass_pitch % 12]}{bass_pitch // 12 - 1}",
                "start": round(start, 3),
                "duration": round(duration, 3),
                "velocity": int(72 + 12 * float(chord["confidence"])),
                "confidence": float(chord["confidence"]),
                "inserted": True,
                "source": "harmonic_foundation_v2",
            })
            generated_bass += 1

    filtered_melody.sort(key=lambda event: (float(event["start"]), int(event["midi"])))
    filtered_bass.sort(key=lambda event: (float(event["start"]), int(event["midi"])))
    return filtered_melody, filtered_bass, {
        "generated_chord_notes": generated_melody,
        "generated_bass_notes": generated_bass,
        "filtered_melody_notes": len(melody) - sum(
            1 for event in melody if event in filtered_melody
        ),
        "filtered_bass_notes": len(bass) - sum(
            1 for event in bass if event in filtered_bass
        ),
    }

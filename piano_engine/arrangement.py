from __future__ import annotations

from collections import defaultdict


def _event_confidence(event: dict) -> float:
    try:
        value = float(event.get("confidence", 0.60))
    except (TypeError, ValueError):
        value = 0.60
    return max(0.0, min(1.0, value))


def _merge_events(
    groups: list[list[dict]],
    gap: float = 0.035,
    cross_source_tolerance: float = 0.12,
    minimum_overlap: float = 0.45,
) -> list[dict]:
    """Fuse duplicate pitches across stems without collapsing separate repeats."""
    by_pitch: dict[int, list[dict]] = defaultdict(list)

    for source_index, group in enumerate(groups):
        for event in group:
            try:
                pitch = int(event["midi"])
                start = max(0.0, float(event["start"]))
                duration = float(event["duration"])
                velocity = int(event.get("velocity", 88))
            except (KeyError, TypeError, ValueError):
                continue

            if not 0 <= pitch <= 127 or duration <= 0:
                continue

            confidence = _event_confidence(event)
            by_pitch[pitch].append({
                "midi": pitch,
                "note": str(event.get("note", "")),
                "start": start,
                "end": start + max(0.04, duration),
                "velocity": max(1, min(127, velocity)),
                "confidence": confidence,
                "inserted": bool(event.get("inserted", False)),
                "source_intervals": {
                    source_index: [start, start + max(0.04, duration)]
                },
            })

    merged: list[dict] = []
    for pitch, events in by_pitch.items():
        events.sort(key=lambda item: (item["start"], item["end"]))
        current: dict | None = None

        for event in events:
            should_merge = False
            if current is not None:
                overlap = max(
                    0.0,
                    min(current["end"], event["end"])
                    - max(current["start"], event["start"]),
                )
                shorter_duration = max(
                    0.001,
                    min(
                        current["end"] - current["start"],
                        event["end"] - event["start"],
                    ),
                )
                overlap_ratio = overlap / shorter_duration
                onset_delta = abs(event["start"] - current["start"])
                time_gap = max(
                    0.0,
                    event["start"] - current["end"],
                    current["start"] - event["end"],
                )
                source_index = next(iter(event["source_intervals"]))
                source_interval = current["source_intervals"].get(source_index)

                # Use the end of this stem's own note, not the merged union end.
                # A long note from another stem must not swallow a repeat.
                same_source_continuation = (
                    source_interval is not None
                    and abs(event["start"] - source_interval[1]) <= gap
                )
                cross_source_duplicate = (
                    source_interval is None
                    and onset_delta <= cross_source_tolerance
                    and (
                        overlap_ratio >= minimum_overlap
                        or time_gap <= gap
                    )
                )
                should_merge = same_source_continuation or cross_source_duplicate

            if should_merge and current is not None:
                current["start"] = min(current["start"], event["start"])
                current["end"] = max(current["end"], event["end"])
                current["velocity"] = max(current["velocity"], event["velocity"])
                current["confidence"] = max(
                    current["confidence"], event["confidence"]
                )
                current["inserted"] = current["inserted"] and event["inserted"]
                for source_index, interval in event["source_intervals"].items():
                    existing = current["source_intervals"].get(source_index)
                    if existing is None:
                        current["source_intervals"][source_index] = list(interval)
                    else:
                        existing[0] = min(existing[0], interval[0])
                        existing[1] = max(existing[1], interval[1])
            else:
                if current is not None:
                    merged.append({
                        "midi": pitch,
                        "note": current["note"],
                        "start": round(current["start"], 3),
                        "duration": round(current["end"] - current["start"], 3),
                        "velocity": current["velocity"],
                        "confidence": round(current["confidence"], 3),
                        "inserted": current["inserted"],
                    })
                current = dict(event)

        if current is not None:
            merged.append({
                "midi": pitch,
                "note": current["note"],
                "start": round(current["start"], 3),
                "duration": round(current["end"] - current["start"], 3),
                "velocity": current["velocity"],
                "confidence": round(current["confidence"], 3),
                "inserted": current["inserted"],
            })

    merged.sort(key=lambda item: (item["start"], item["midi"]))
    return merged


def build_piano_arrangement(
    vocals: dict,
    accompaniment: dict,
    bass: dict,
    duration: float,
) -> dict:
    """Combine independently analysed stems into one coherent piano performance."""
    melody = _merge_events([
        vocals.get("melody", []),
        accompaniment.get("melody", []),
    ])
    low_notes = _merge_events([
        bass.get("bass", []),
        accompaniment.get("bass", []),
    ])

    if not melody and not low_notes:
        raise ValueError(
            "A separação foi concluída, mas nenhuma nota musical confiável foi "
            "detectada. Tente outra gravação com instrumentos mais nítidos."
        )

    total_note_seconds = sum(
        float(event["duration"]) for event in melody + low_notes
    )
    average_simultaneous = total_note_seconds / max(float(duration), 0.001)

    return {
        "duration": round(float(duration), 3),
        "melody": melody,
        "bass": low_notes,
        "note_count": len(melody) + len(low_notes),
        "average_simultaneous_notes": round(average_simultaneous, 2),
        "source_note_counts": {
            "vocals": len(vocals.get("melody", [])),
            "accompaniment": len(accompaniment.get("melody", []))
            + len(accompaniment.get("bass", [])),
            "bass": len(bass.get("bass", [])),
        },
    }

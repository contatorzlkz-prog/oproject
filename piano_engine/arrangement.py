from __future__ import annotations

from collections import defaultdict


def _merge_events(groups: list[list[dict]], gap: float = 0.045) -> list[dict]:
    """Merge repeated detections of the same pitch without merging adjacent notes."""
    by_pitch: dict[int, list[dict]] = defaultdict(list)
    for group in groups:
        for event in group:
            pitch = int(event["midi"])
            start = max(0.0, float(event["start"]))
            duration = max(0.06, float(event["duration"]))
            by_pitch[pitch].append({
                "midi": pitch,
                "note": str(event.get("note", "")),
                "start": start,
                "end": start + duration,
                "velocity": max(1, min(127, int(event.get("velocity", 88)))),
            })

    merged: list[dict] = []
    for pitch, events in by_pitch.items():
        events.sort(key=lambda item: (item["start"], item["end"]))
        current: dict | None = None
        for event in events:
            if current is not None and event["start"] <= current["end"] + gap:
                current["end"] = max(current["end"], event["end"])
                current["velocity"] = max(current["velocity"], event["velocity"])
            else:
                if current is not None:
                    merged.append({
                        "midi": pitch,
                        "note": current["note"],
                        "start": round(current["start"], 3),
                        "duration": round(current["end"] - current["start"], 3),
                        "velocity": current["velocity"],
                    })
                current = dict(event)
        if current is not None:
            merged.append({
                "midi": pitch,
                "note": current["note"],
                "start": round(current["start"], 3),
                "duration": round(current["end"] - current["start"], 3),
                "velocity": current["velocity"],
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
            "accompaniment": len(accompaniment.get("melody", [])) + len(accompaniment.get("bass", [])),
            "bass": len(bass.get("bass", [])),
        },
    }

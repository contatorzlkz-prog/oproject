from __future__ import annotations

from collections import defaultdict
from pathlib import Path

import mido


def _merge_same_pitch(
    events: list[dict],
    duration: float | None = None,
) -> list[dict]:
    grouped: dict[int, list[dict]] = defaultdict(list)
    for event in events:
        grouped[int(event["midi"])].append(event)

    merged: list[dict] = []
    for note, items in grouped.items():
        items.sort(key=lambda item: float(item["start"]))
        current: dict | None = None
        for item in items:
            start = max(0.0, float(item["start"]))
            if duration is not None and start >= max(0.0, float(duration)):
                continue
            end = start + max(0.09, float(item["duration"]))
            if duration is not None:
                end = min(end, max(0.0, float(duration)))
            if end <= start:
                continue
            if current and start <= current["end"] + 0.025:
                current["end"] = max(current["end"], end)
                current["velocity"] = max(current["velocity"], int(item.get("velocity", 88)))
            else:
                if current:
                    merged.append({"midi": note, **current})
                current = {
                    "start": start,
                    "end": end,
                    "velocity": int(item.get("velocity", 88)),
                }
        if current:
            merged.append({"midi": note, **current})

    merged.sort(key=lambda item: (item["start"], item["midi"]))
    return merged


def write_piano_midi(
    path: str | Path, melody: list[dict], bass: list[dict], duration: float | None = None
) -> Path:
    """Write melody, harmony and bass as simultaneous notes on one piano channel."""
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)

    events = _merge_same_pitch(list(melody) + list(bass), duration=duration)
    midi = mido.MidiFile(type=1, ticks_per_beat=480)

    tempo_track = mido.MidiTrack()
    midi.tracks.append(tempo_track)
    tempo_track.append(mido.MetaMessage("track_name", name="Tempo", time=0))
    tempo_track.append(mido.MetaMessage("set_tempo", tempo=500000, time=0))

    piano_track = mido.MidiTrack()
    midi.tracks.append(piano_track)
    piano_track.append(mido.MetaMessage("track_name", name="Piano - Melodia, harmonia e baixo", time=0))
    piano_track.append(mido.Message("program_change", channel=0, program=0, time=0))
    piano_track.append(mido.Message("control_change", channel=0, control=7, value=115, time=0))
    piano_track.append(mido.Message("control_change", channel=0, control=11, value=127, time=0))
    piano_track.append(mido.Message("control_change", channel=0, control=10, value=64, time=0))

    timeline: list[tuple[int, int, mido.Message]] = []
    for event in events:
        note = int(event["midi"])
        start_tick = round(float(event["start"]) * 960)
        end_tick = max(start_tick + 1, round(float(event["end"]) * 960))
        velocity = max(1, min(127, int(event.get("velocity", 88))))
        timeline.append((start_tick, 1, mido.Message("note_on", channel=0, note=note, velocity=velocity)))
        timeline.append((end_tick, 0, mido.Message("note_off", channel=0, note=note, velocity=0)))

    timeline.sort(key=lambda item: (item[0], item[1]))
    previous_tick = 0
    for tick, _, message in timeline:
        message.time = tick - previous_tick
        piano_track.append(message)
        previous_tick = tick
    end_tick = previous_tick
    if duration is not None:
        end_tick = max(end_tick, round(float(duration) * 960))
    piano_track.append(mido.MetaMessage("end_of_track", time=end_tick - previous_tick))

    midi.save(destination)
    return destination

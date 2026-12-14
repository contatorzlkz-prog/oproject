from __future__ import annotations

from pathlib import Path
from typing import Iterable

import mido


def _add_track(
    mid: mido.MidiFile,
    name: str,
    events: Iterable[dict],
    channel: int,
    base_velocity: int,
) -> None:
    track = mido.MidiTrack()
    mid.tracks.append(track)
    track.append(mido.MetaMessage("track_name", name=name, time=0))
    track.append(mido.Message("program_change", channel=channel, program=0, time=0))
    track.append(mido.Message("control_change", channel=channel, control=7, value=120, time=0))
    track.append(mido.Message("control_change", channel=channel, control=11, value=127, time=0))
    track.append(mido.Message("control_change", channel=channel, control=10, value=64, time=0))

    timeline: list[tuple[int, int, mido.Message]] = []
    for event in events:
        note = int(event["midi"])
        start = max(0.0, float(event["start"]))
        end = max(start + 0.09, start + float(event["duration"]))
        start_tick = round(start * 960)
        end_tick = max(start_tick + 1, round(end * 960))
        velocity = max(1, min(127, int(event.get("velocity", base_velocity))))
        timeline.append((
            start_tick, 1,
            mido.Message("note_on", channel=channel, note=note, velocity=velocity)
        ))
        timeline.append((
            end_tick, 0,
            mido.Message("note_off", channel=channel, note=note, velocity=0)
        ))

    timeline.sort(key=lambda item: (item[0], item[1]))
    previous_tick = 0
    for tick, _, message in timeline:
        message.time = tick - previous_tick
        track.append(message)
        previous_tick = tick
    track.append(mido.MetaMessage("end_of_track", time=0))


def write_piano_midi(path: str | Path, melody: list[dict], bass: list[dict]) -> Path:
    """Write a focused piano arrangement with separate lead and bass channels."""
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    midi = mido.MidiFile(type=1, ticks_per_beat=480)

    tempo_track = mido.MidiTrack()
    midi.tracks.append(tempo_track)
    tempo_track.append(mido.MetaMessage("track_name", name="Tempo", time=0))
    tempo_track.append(mido.MetaMessage("set_tempo", tempo=500000, time=0))

    _add_track(midi, "Melodia principal", melody, channel=0, base_velocity=108)
    _add_track(midi, "Baixo", bass, channel=1, base_velocity=102)
    midi.save(destination)
    return destination

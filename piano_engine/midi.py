from __future__ import annotations

from pathlib import Path
from typing import Iterable

import mido


def _add_track(mid: mido.MidiFile, name: str, events: Iterable[dict]) -> None:
    track = mido.MidiTrack()
    mid.tracks.append(track)
    track.append(mido.MetaMessage("track_name", name=name, time=0))
    track.append(mido.Message("program_change", channel=0, program=0, time=0))

    timeline: list[tuple[int, int, mido.Message]] = []
    for event in events:
        note = int(event["midi"])
        start = max(0.0, float(event["start"]))
        end = max(start + 0.08, start + float(event["duration"]))
        start_tick = round(start * 960)
        end_tick = max(start_tick + 1, round(end * 960))
        velocity = max(35, min(115, int(event.get("velocity", 82))))
        timeline.append((start_tick, 1, mido.Message("note_on", channel=0, note=note, velocity=velocity)))
        timeline.append((end_tick, 0, mido.Message("note_off", channel=0, note=note, velocity=0)))

    timeline.sort(key=lambda item: (item[0], item[1]))
    previous_tick = 0
    for tick, _, message in timeline:
        message.time = tick - previous_tick
        track.append(message)
        previous_tick = tick
    track.append(mido.MetaMessage("end_of_track", time=0))


def write_piano_midi(path: str | Path, melody: list[dict], bass: list[dict]) -> Path:
    """Write a piano-only MIDI draft with separate melody and bass tracks."""
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    midi = mido.MidiFile(type=1, ticks_per_beat=480)
    tempo_track = mido.MidiTrack()
    midi.tracks.append(tempo_track)
    tempo_track.append(mido.MetaMessage("set_tempo", tempo=500000, time=0))
    _add_track(midi, "Melodia", melody)
    _add_track(midi, "Baixo", bass)
    midi.save(destination)
    return destination

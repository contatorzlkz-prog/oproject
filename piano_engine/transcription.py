from __future__ import annotations

import os
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np

from piano_engine.analysis import midi_name
from piano_engine.separation import configure_torch_cpu

ProgressCallback = Callable[[str, int], None]


@dataclass
class TranscriptionModels:
    transcriber: object
    repairer: object
    retune: object


_MODEL_CACHE: dict[str, TranscriptionModels] = {}
_MODEL_LOCK = threading.Lock()


def load_transcription_models(
    cache_dir: str | Path,
    progress: ProgressCallback | None = None,
) -> TranscriptionModels:
    """Load the note detector and its evidence-based correction model once per app process."""
    cache_path = Path(cache_dir).resolve()
    cache_path.mkdir(parents=True, exist_ok=True)
    cache_key = str(cache_path)

    with _MODEL_LOCK:
        if cache_key in _MODEL_CACHE:
            return _MODEL_CACHE[cache_key]

        # Keep the model weights inside the project-local cache so they can be
        # reused after restarting the app, without placing user audio there.
        os.environ.setdefault("HF_HOME", str(cache_path))
        os.environ.setdefault("HF_HUB_CACHE", str(cache_path / "hub"))
        os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

        if progress:
            progress("model", 8)

        try:
            import torch

            configure_torch_cpu(torch)
            from dettato.evidence import EvidenceRepairer
            from dettato.grouper import retune
            from dettato.transcriber import Transcriber

            transcriber = Transcriber.from_pretrained("cpu")
            if progress:
                progress("model", 55)
            repairer = EvidenceRepairer.from_pretrained("cpu")
        except Exception as exc:
            detail = str(exc).strip() or exc.__class__.__name__
            raise RuntimeError(
                "Não foi possível carregar os modelos de detecção. Na primeira "
                "execução, os pesos são baixados automaticamente; confira sua "
                f"conexão e o espaço disponível. Detalhe: {detail[-900:]}"
            ) from exc

        bundle = TranscriptionModels(
            transcriber=transcriber,
            repairer=repairer,
            retune=retune,
        )
        _MODEL_CACHE[cache_key] = bundle
        if progress:
            progress("model", 100)
        return bundle


def transcribe_stem(
    audio_path: str | Path,
    role: str,
    models: TranscriptionModels,
    progress: ProgressCallback | None = None,
) -> dict:
    """Detect and repair note events in one separated stem.

    The transcriber returns pitch/onset/offset evidence; the repair model can
    reject weak notes, correct note boundaries and add notes supported by the
    model's own evidence. Instrument labels are deliberately not used here:
    all pitched notes become one piano performance.
    """
    if role not in {"vocal", "other", "bass"}:
        raise ValueError(f"Faixa desconhecida para transcrição: {role}")

    try:
        from dettato.audio import load as load_audio

        source = load_audio(str(audio_path))
        audio16k = source.at(16000)
    except Exception as exc:
        raise RuntimeError(f"Não foi possível ler a faixa separada '{role}': {exc}") from exc

    if len(audio16k) < 4096:
        raise RuntimeError(f"A faixa separada '{role}' é curta demais para transcrever.")

    if progress:
        progress("prepare", 8)

    _, _, shift, ratio = models.retune.ratio(audio16k)
    tuned_audio = models.retune.resample(audio16k, ratio) if shift else audio16k

    if progress:
        progress("inference", 12)

    try:
        repaired, raw, stats = models.repairer(
            models.transcriber,
            tuned_audio,
            batch=2,
        )
    except Exception as exc:
        detail = str(exc).casefold()
        if "primitive" in detail or "mkldnn" in detail or "onednn" in detail:
            try:
                import torch

                torch.backends.mkldnn.enabled = False
                repaired, raw, stats = models.repairer(
                    models.transcriber,
                    tuned_audio,
                    batch=2,
                )
            except Exception as retry_exc:
                raise RuntimeError(
                    f"A detecção neural falhou na faixa '{role}', inclusive "
                    "após desativar o backend oneDNN. "
                    f"Detalhe: {str(retry_exc)[-900:]}"
                ) from retry_exc
        else:
            raise RuntimeError(
                f"A detecção neural falhou na faixa '{role}': {str(exc)[-900:]}"
            ) from exc

    # The tuning normalisation changes pitch and sample timing. Map event times
    # back onto the original song timeline before combining stems.
    if ratio != 1.0:
        repaired["onset"] = repaired["onset"] * ratio
        repaired["offset"] = repaired["offset"] * ratio

    duration = source.seconds

    # Dettato's native MIDI conversion derives velocity from the original
    # transcriber's onset confidence (20 + 107 * confidence). The evidence
    # repair score is only a keep/insert probability, not musical loudness.
    raw_onsets = np.asarray(raw.get("onset", []), dtype=np.float64) * ratio
    raw_pitches = np.asarray(raw.get("pitch", []), dtype=np.int64)
    raw_confidences = np.asarray(raw.get("conf", []), dtype=np.float64)
    raw_dynamics: dict[int, list[tuple[float, int]]] = {}
    for raw_onset, raw_pitch, raw_confidence in zip(
        raw_onsets, raw_pitches, raw_confidences
    ):
        if not np.isfinite(raw_onset) or not np.isfinite(raw_confidence):
            continue
        raw_velocity = int(np.clip(round(20 + 107 * raw_confidence), 1, 127))
        raw_dynamics.setdefault(int(raw_pitch), []).append(
            (float(raw_onset), raw_velocity)
        )
    all_velocities = [
        velocity
        for events in raw_dynamics.values()
        for _, velocity in events
    ]
    # Evidence-repairer insertions have no matching onset confidence. A robust
    # stem median is safer than borrowing the velocity of an unrelated pitch.
    fallback_velocity = (
        int(np.clip(round(float(np.median(all_velocities))), 1, 127))
        if all_velocities else 78
    )

    melody: list[dict] = []
    bass: list[dict] = []
    inserted_flags = np.asarray(
        repaired.get("inserted", np.zeros(len(repaired["pitch"]), dtype=bool)),
        dtype=bool,
    )
    for onset, offset, pitch_value, score_value, inserted in zip(
        repaired["onset"],
        repaired["offset"],
        repaired["pitch"],
        repaired["score"],
        inserted_flags,
    ):
        confidence = float(score_value)
        if (
            not np.isfinite(confidence)
            or not np.isfinite(onset)
            or not np.isfinite(offset)
        ):
            continue
        pitch = int(pitch_value)
        if confidence < 0.50 or not 0 <= pitch <= 127:
            continue
        if role == "vocal" and not 36 <= pitch <= 96:
            continue
        if role == "bass" and not 28 <= pitch <= 64:
            continue
        if role == "other" and not 28 <= pitch <= 108:
            continue

        start = max(0.0, float(onset))
        end = min(duration, float(offset))
        if start >= duration or end - start < 0.045:
            continue

        matching = raw_dynamics.get(pitch, [])
        if matching:
            nearest_onset, velocity = min(
                matching, key=lambda item: abs(item[0] - start)
            )
            if abs(nearest_onset - start) > 0.55:
                velocity = fallback_velocity
        else:
            velocity = fallback_velocity

        event = {
            "midi": pitch,
            "note": midi_name(pitch),
            "start": round(start, 3),
            "duration": round(end - start, 3),
            "velocity": int(np.clip(velocity, 1, 127)),
            "confidence": round(confidence, 3),
            "inserted": bool(inserted),
        }

        if role == "bass" or (role == "other" and pitch < 55):
            bass.append(event)
        else:
            melody.append(event)

    melody.sort(key=lambda item: (item["start"], item["midi"]))
    bass.sort(key=lambda item: (item["start"], item["midi"]))

    if progress:
        progress("complete", 100)

    return {
        "duration": round(duration, 3),
        "melody": melody,
        "bass": bass,
        "stats": {
            **stats,
            "accepted": len(melody) + len(bass),
            "inserted": sum(
                int(event["inserted"]) for event in melody + bass
            ),
            "mean_confidence": round(
                float(np.mean([
                    event["confidence"] for event in melody + bass
                ])) if melody or bass else 0.0,
                3,
            ),
            "source_sample_rate": source.rate,
        },
        "raw_note_count": len(raw.get("pitch", [])),
    }

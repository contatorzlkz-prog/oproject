from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Callable

ProgressCallback = Callable[[str, int], None]

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_CACHE_ROOT = PROJECT_ROOT / ".tools" / "huggingface"
os.environ.setdefault("HF_HOME", str(MODEL_CACHE_ROOT))
os.environ.setdefault("HF_HUB_CACHE", str(MODEL_CACHE_ROOT / "hub"))
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

MODEL_FILENAME = "htdemucs_ft.yaml"
STEM_OUTPUT_NAMES = {
    "Vocals": "piano_studio_vocals",
    "Drums": "piano_studio_drums",
    "Bass": "piano_studio_bass",
    "Other": "piano_studio_other",
}


def separate_sources(
    input_audio: str | Path,
    output_dir: str | Path,
    model_dir: str | Path,
    progress: ProgressCallback | None = None,
) -> dict[str, Path]:
    """Separate a mix into vocals, drums, bass and accompaniment using Demucs."""
    source = Path(input_audio)
    destination = Path(output_dir)
    cache = Path(model_dir)
    if not source.is_file():
        raise FileNotFoundError(f"Áudio para separação não encontrado: {source}")

    destination.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)

    try:
        from audio_separator.separator import Separator
    except ImportError as exc:
        raise RuntimeError(
            "O módulo de separação não está instalado. Execute novamente "
            "INICIAR-PIANO-STUDIO.bat para instalar as dependências da V0.5."
        ) from exc

    if progress:
        progress("model", 8)

    try:
        separator = Separator(
            log_level=logging.WARNING,
            model_file_dir=str(cache),
            output_dir=str(destination),
            output_format="WAV",
            normalization_threshold=0.92,
            demucs_params={
                # More shift averaging and overlap reduce separation artefacts.
                # This deliberately favours stem quality over conversion speed.
                "shifts": 6,
                "overlap": 0.40,
                "segments_enabled": True,
            },
        )
        # htdemucs_ft yields four independent stems. Model weights are cached
        # locally after their first download and reused by later conversions.
        separator.load_model(model_filename=MODEL_FILENAME)
        if progress:
            progress("model", 100)
            progress("separation", 5)

        output_files = separator.separate(
            str(source),
            {name: filename for name, filename in STEM_OUTPUT_NAMES.items()},
        )
    except Exception as exc:
        detail = str(exc).strip() or exc.__class__.__name__
        raise RuntimeError(
            "Não foi possível separar as quatro faixas de áudio. Na primeira "
            "execução, o modelo precisa ser baixado; confira a conexão com a "
            f"internet e tente novamente. Detalhe: {detail[-900:]}"
        ) from exc

    if progress:
        progress("separation", 92)

    stems: dict[str, Path] = {}
    expected = {
        "vocals": "piano_studio_vocals",
        "drums": "piano_studio_drums",
        "bass": "piano_studio_bass",
        "other": "piano_studio_other",
    }
    for output_file in output_files:
        output_path = Path(output_file)
        if not output_path.is_absolute():
            output_path = destination / output_path
        stem_name = output_path.stem.lower()
        for key, marker in expected.items():
            if marker in stem_name:
                stems[key] = output_path
                break

    missing = [name for name in expected if name not in stems]
    if missing:
        available = ", ".join(Path(item).name for item in output_files)
        raise RuntimeError(
            "A separação terminou sem gerar todas as faixas esperadas. "
            f"Ausentes: {', '.join(missing)}. Arquivos recebidos: {available or 'nenhum'}."
        )

    for name, path in stems.items():
        if not path.is_file() or path.stat().st_size < 4096:
            raise RuntimeError(f"A faixa separada '{name}' está vazia ou incompleta.")

    if progress:
        progress("verify", 100)
    return stems

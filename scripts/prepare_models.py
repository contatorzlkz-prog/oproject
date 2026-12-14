from __future__ import annotations

import argparse
import sys
import tempfile
import traceback
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
# When this file is launched as "python scripts\\prepare_models.py",
# Python puts only the scripts directory at sys.path[0], not the project root.
# Add the root explicitly so local packages such as piano_engine are importable.
ROOT_TEXT = str(ROOT)
if ROOT_TEXT not in sys.path:
    sys.path.insert(0, ROOT_TEXT)

TOOLS_DIR = ROOT / ".tools"
MARKER = TOOLS_DIR / "models-preflight-v053.ok"


def _write_test_audio(path: Path, duration: float = 8.5) -> None:
    sample_rate = 44100
    count = int(sample_rate * duration)
    time_axis = np.arange(count, dtype=np.float32) / sample_rate
    tone = (
        0.12 * np.sin(2 * np.pi * 220.0 * time_axis)
        + 0.07 * np.sin(2 * np.pi * 440.0 * time_axis)
        + 0.035 * np.sin(2 * np.pi * 110.0 * time_axis)
    )
    stereo = np.column_stack((tone, tone * 0.96))
    pcm = np.clip(stereo * 32767, -32768, 32767).astype("<i2")

    with wave.open(str(path), "wb") as output:
        output.setnchannels(2)
        output.setsampwidth(2)
        output.setframerate(sample_rate)
        output.writeframes(pcm.tobytes())


def _report(stage: str, percent: int) -> None:
    labels = {
        "model": "Baixando/carregando o modelo Demucs",
        "separation": "Testando a separação de quatro faixas",
        "fallback": "Ativando compatibilidade de CPU antiga",
        "verify": "Validando as quatro saídas de teste",
    }
    label = labels.get(stage, stage)
    print(f"  {label}: {percent}%", flush=True)


def prepare(force: bool = False) -> None:
    TOOLS_DIR.mkdir(parents=True, exist_ok=True)
    if MARKER.is_file() and not force:
        print("[OK] Modelos já foram preparados anteriormente.", flush=True)
        return

    from piano_engine.separation import separate_sources
    from piano_engine.transcription import load_transcription_models

    print("[1/3] Baixando/carregando os modelos de detecção de notas...", flush=True)
    load_transcription_models(
        TOOLS_DIR / "huggingface",
        progress=lambda stage, value: print(
            f"  Detecção neural: {value}%", flush=True
        ),
    )

    print("[2/3] Preparando o teste local do Demucs...", flush=True)
    with tempfile.TemporaryDirectory(prefix="piano-studio-preflight-") as folder:
        temporary = Path(folder)
        test_audio = temporary / "preflight.wav"
        _write_test_audio(test_audio)
        stems = separate_sources(
            input_audio=test_audio,
            output_dir=temporary / "stems",
            model_dir=TOOLS_DIR / "demucs",
            progress=_report,
        )
        if set(stems) != {"vocals", "drums", "bass", "other"}:
            raise RuntimeError(
                "O teste do Demucs não retornou as quatro faixas esperadas."
            )
        if not all(path.is_file() and path.stat().st_size > 4096 for path in stems.values()):
            raise RuntimeError("Uma das quatro faixas de teste está incompleta.")

    print("[3/3] Gravando a validação local dos modelos...", flush=True)
    MARKER.write_text(
        "Piano Studio 0.5.3\n"
        "Demucs htdemucs_ft: four-stem CPU smoke test passed\n"
        "Dettato: models loaded\n",
        encoding="utf-8",
    )
    print("[OK] Modelos preparados. As próximas conversões não precisarão baixar esses pesos novamente.", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepara os modelos locais do Piano Studio.")
    parser.add_argument("--force", action="store_true", help="Executa o teste mesmo se já existir validação.")
    args = parser.parse_args()

    try:
        prepare(force=args.force)
        return 0
    except Exception as exc:
        error_path = TOOLS_DIR / "models-preflight-error.log"
        detail = traceback.format_exc()
        try:
            error_path.write_text(detail, encoding="utf-8")
        except OSError:
            pass
        print("\n[ERRO] Não foi possível preparar os modelos locais.", file=sys.stderr)
        print(str(exc), file=sys.stderr)
        print(f"Diagnóstico completo: {error_path}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

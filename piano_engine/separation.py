from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path
from typing import Callable

ProgressCallback = Callable[[str, int], None]

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_CACHE_ROOT = PROJECT_ROOT / ".tools" / "demucs"
os.environ.setdefault("TORCH_HOME", str(MODEL_CACHE_ROOT / "torch"))
os.environ.setdefault("HF_HOME", str(PROJECT_ROOT / ".tools" / "huggingface"))
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

MODEL_NAME = "htdemucs_ft"
STEM_NAMES = ("vocals", "drums", "bass", "other")


def configure_torch_cpu(torch_module=None, force_no_mkldnn: bool = False) -> str:
    """Configure a conservative CPU runtime and avoid unsupported oneDNN kernels."""
    if torch_module is None:
        import torch as torch_module

    cpu_count = os.cpu_count() or 1
    try:
        torch_module.set_num_threads(max(1, min(2, cpu_count)))
    except (AttributeError, RuntimeError):
        pass
    try:
        torch_module.set_num_interop_threads(1)
    except (AttributeError, RuntimeError):
        # PyTorch only permits this before inter-op work begins.
        pass

    capability = "DEFAULT"
    try:
        capability = str(torch_module.backends.cpu.get_cpu_capability()).upper()
    except (AttributeError, RuntimeError):
        pass

    legacy_cpu = capability in {
        "DEFAULT", "SSE3", "SSE41", "SSE4.1", "SSE42", "SSE4.2",
    }
    if force_no_mkldnn or legacy_cpu:
        try:
            torch_module.backends.mkldnn.enabled = False
        except (AttributeError, RuntimeError):
            pass

    return capability


def _make_separator(
    Separator,
    torch_module,
    cache: Path,
    disable_mkldnn: bool,
    progress: ProgressCallback | None,
):
    if disable_mkldnn:
        configure_torch_cpu(torch_module, force_no_mkldnn=True)
    torch_module.hub.set_dir(str(cache / "torch"))

    def report_demucs(event: dict) -> None:
        if not progress:
            return
        try:
            models = max(1, int(event.get("models", 1)))
            model_index = max(0, int(event.get("model_idx_in_bag", 0)))
            shift_index = max(0, int(event.get("shift_idx", 0)))
            offset = max(0, int(event.get("segment_offset", 0)))
            audio_length = max(1, int(event.get("audio_length", 1)))
            within_model = min(1.0, offset / audio_length)
            fraction = min(
                1.0,
                (model_index + (shift_index + within_model) / 1.0) / models,
            )
            if event.get("state") == "end" and offset >= audio_length:
                fraction = min(1.0, (model_index + 1.0) / models)
            progress("separation", int(fraction * 100))
        except (TypeError, ValueError, ZeroDivisionError):
            return

    # One shift is the default CPU setting. Multiple shifts repeat inference
    # and multiply processing time; the fine-tuned four-stem model is already
    # heavier than the base htdemucs model.
    return Separator(
        model=MODEL_NAME,
        repo=None,
        device="cpu",
        shifts=1,
        overlap=0.25,
        split=True,
        jobs=0,
        callback=report_demucs,
        progress=False,
    )


def _write_stems(
    separated: dict,
    save_audio,
    separator,
    output_dir: Path,
) -> dict[str, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    saved: dict[str, Path] = {}
    for name in STEM_NAMES:
        if name not in separated:
            raise RuntimeError(
                "O Demucs não retornou a faixa '" + name + "'. "
                "Faixas recebidas: " + ", ".join(sorted(separated))
            )
        target = output_dir / ("piano_studio_" + name + ".wav")
        waveform = separated[name]
        if hasattr(waveform, "cpu"):
            waveform = waveform.cpu()
        save_audio(
            waveform,
            str(target),
            samplerate=separator.samplerate,
            clip="rescale",
            as_float=False,
            bits_per_sample=16,
        )
        if not target.is_file() or target.stat().st_size < 4096:
            raise RuntimeError(f"A faixa '{name}' foi salva vazia ou incompleta.")
        saved[name] = target
    return saved


def separate_sources(
    input_audio: str | Path,
    output_dir: str | Path,
    model_dir: str | Path,
    progress: ProgressCallback | None = None,
) -> dict[str, Path]:
    """Separate a mix into vocals, drums, bass and accompaniment with Demucs."""
    source = Path(input_audio)
    destination = Path(output_dir)
    cache = Path(model_dir)
    if not source.is_file():
        raise FileNotFoundError(f"Áudio para separação não encontrado: {source}")

    destination.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)

    try:
        import torch
        from demucs.api import Separator, save_audio
    except ImportError as exc:
        raise RuntimeError(
            "O Demucs não está instalado corretamente. Execute novamente "
            "INICIAR-PIANO-STUDIO.bat para reparar as dependências."
        ) from exc

    capability = configure_torch_cpu(torch)
    if progress:
        progress("model", 8)

    first_disable = not torch.backends.mkldnn.enabled
    attempts = [first_disable]
    if not first_disable:
        attempts.append(True)

    last_error: Exception | None = None
    for attempt_index, disable_mkldnn in enumerate(attempts, start=1):
        attempt_dir = destination / f".separation-attempt-{attempt_index}"
        if attempt_dir.exists():
            shutil.rmtree(attempt_dir, ignore_errors=True)
        attempt_dir.mkdir(parents=True, exist_ok=True)

        try:
            separator = _make_separator(
                Separator, torch, cache, disable_mkldnn, progress
            )
            if progress:
                progress("model", 100)
                progress("separation", 5)

            _, separated = separator.separate_audio_file(source)
            temporary_stems = _write_stems(
                separated, save_audio, separator, attempt_dir
            )

            final_stems: dict[str, Path] = {}
            for name, temporary_path in temporary_stems.items():
                final_path = destination / temporary_path.name
                os.replace(temporary_path, final_path)
                final_stems[name] = final_path

            shutil.rmtree(attempt_dir, ignore_errors=True)
            if progress:
                progress("separation", 92)
                progress("verify", 100)
            return final_stems

        except Exception as exc:
            last_error = exc
            shutil.rmtree(attempt_dir, ignore_errors=True)
            detail = str(exc).casefold()
            can_retry = (
                attempt_index == 1
                and len(attempts) > 1
                and ("primitive" in detail or "mkldnn" in detail or "onednn" in detail)
            )
            if not can_retry:
                break

            # Some older CPUs cannot create oneDNN LSTM primitives. Rebuild
            # the model with the native PyTorch CPU kernels and retry once.
            try:
                torch.backends.mkldnn.enabled = False
            except (AttributeError, RuntimeError):
                break
            if progress:
                progress("fallback", 6)

    if last_error is None:
        raise RuntimeError("A separação não foi iniciada.")

    detail = str(last_error).strip() or last_error.__class__.__name__
    if "primitive" in detail.casefold():
        raise RuntimeError(
            "O backend de CPU do PyTorch não conseguiu criar uma operação "
            "necessária ao Demucs, mesmo após a tentativa de compatibilidade "
            f"sem oneDNN. CPU detectada: {capability}. Detalhe: {detail[-1200:]}"
        ) from last_error

    raise RuntimeError(
        "O Demucs não conseguiu separar a música em quatro faixas. "
        "O download do modelo é feito pelo inicializador; confira o log "
        f"completo da conversão. Detalhe: {detail[-1200:]}"
    ) from last_error

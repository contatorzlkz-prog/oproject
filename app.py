from __future__ import annotations

import shutil
import subprocess
import wave
import threading
import traceback
import uuid
from pathlib import Path
from typing import Any

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from piano_engine.analysis import detect_percussion_onsets
from piano_engine.arrangement import build_piano_arrangement
from piano_engine.separation import separate_sources
from piano_engine.transcription import load_transcription_models, transcribe_stem
from piano_engine.validation import validate_export_bundle
from piano_engine.midi import write_piano_midi
from piano_engine.synthesis import render_piano_audio
from piano_engine.video import render_piano_video

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data" / "jobs"
STATIC_DIR = ROOT / "static"
MAX_UPLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav"}
VERSION = "0.5.3"

DATA_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="Piano Studio", version=VERSION)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

JOBS: dict[str, dict[str, Any]] = {}
JOBS_LOCK = threading.Lock()
ACTIVE_JOB_ID: str | None = None


def update_job(job_id: str, **changes: Any) -> None:
    with JOBS_LOCK:
        if job_id in JOBS:
            JOBS[job_id].update(changes)


def validate_job_id(job_id: str) -> None:
    allowed = set("0123456789abcdef")
    if len(job_id) != 12 or any(character not in allowed for character in job_id):
        raise HTTPException(status_code=404, detail="Trabalho não encontrado.")


def get_job_snapshot(job_id: str) -> dict[str, Any] | None:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        return dict(job) if job else None


def _decode_audio(ffmpeg: str, source: str | Path, destination: str | Path, channels: int, sample_rate: int) -> Path:
    target = Path(destination)
    command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", str(source), "-vn", "-ac", str(channels), "-ar", str(sample_rate), "-c:a", "pcm_s16le", str(target)]
    result = subprocess.run(command, capture_output=True, text=True, timeout=1800)
    if result.returncode != 0 or not target.is_file() or target.stat().st_size < 4096:
        detail = (result.stderr or "O FFmpeg não conseguiu preparar o áudio.").strip()
        raise RuntimeError(detail[-1200:])
    return target


def _wave_duration(path: str | Path) -> float:
    with wave.open(str(path), "rb") as source:
        if source.getnframes() <= 0 or source.getframerate() <= 0:
            raise RuntimeError("O áudio preparado está vazio.")
        return source.getnframes() / source.getframerate()


def run_job(job_id: str, source_path: str, output_format: str) -> None:
    global ACTIVE_JOB_ID
    job_dir = DATA_DIR / job_id
    decoded_path = job_dir / "decoded-stereo.wav"
    stem_dir = job_dir / "stems"
    mono_dir = job_dir / "analysis"
    midi_path = job_dir / "piano-arrangement.mid"
    audio_path = job_dir / "piano-grand.mp3"
    video_path = job_dir / "piano-visualizer.mp4"
    try:
        ffmpeg = shutil.which("ffmpeg")
        ffprobe = shutil.which("ffprobe")
        if not ffmpeg:
            raise RuntimeError("FFmpeg não foi encontrado. Confirme se 'ffmpeg -version' funciona no terminal.")
        if not ffprobe:
            candidate = Path(ffmpeg).with_name("ffprobe.exe" if Path(ffmpeg).suffix.lower() == ".exe" else "ffprobe")
            if candidate.is_file():
                ffprobe = str(candidate)
        if not ffprobe:
            raise RuntimeError("FFprobe não foi encontrado. Reinstale o pacote FFmpeg completo.")

        update_job(job_id, status="processing", stage="decode", percent=3, message="Preparando o áudio original em estéreo.")
        _decode_audio(ffmpeg, source_path, decoded_path, channels=2, sample_rate=44100)
        duration = _wave_duration(decoded_path)

        def report_separation(stage: str, percent: int) -> None:
            if stage == "model":
                overall = 7 + int(percent * 0.07)
                message = "Carregando o modelo de separação pela primeira vez." if percent < 100 else "Modelo carregado. Separando as faixas."
            elif stage == "separation":
                overall = 14 + int(percent * 0.19)
                message = "Separando voz, bateria, baixo e acompanhamento."
            elif stage == "fallback":
                overall = 18
                message = "Ajustando o backend de CPU e repetindo a separação."
            else:
                overall = 33
                message = "Conferindo as quatro faixas separadas."
            update_job(job_id, stage="analysis", percent=min(34, overall), message=message)

        stems = separate_sources(decoded_path, stem_dir, ROOT / ".tools" / "demucs", report_separation)
        mono_dir.mkdir(parents=True, exist_ok=True)
        drums_mono = _decode_audio(
            ffmpeg, stems["drums"], mono_dir / "drums.wav",
            channels=1, sample_rate=11025,
        )
        update_job(
            job_id, stage="analysis", percent=35,
            message="Faixas separadas. Carregando o detector de notas.",
        )

        def report_models(stage: str, value: int) -> None:
            overall = 35 + int(value * 0.07)
            message = (
                "Baixando e carregando os modelos de detecção pela primeira vez."
                if value < 100 else "Modelos de detecção carregados."
            )
            update_job(
                job_id, stage="analysis", percent=min(42, overall),
                message=message,
            )

        models = load_transcription_models(
            ROOT / ".tools" / "huggingface",
            progress=report_models,
        )

        def transcribe_role(stem_name: str, role: str, label: str, start: int) -> dict:
            def report(stage: str, value: int) -> None:
                if stage == "prepare":
                    local = int(value * 0.06)
                elif stage == "inference":
                    local = 6 + int(value * 0.88)
                else:
                    local = 100
                overall = start + int(local * 0.14)
                update_job(
                    job_id,
                    stage="analysis",
                    percent=min(start + 14, overall),
                    message="Detectando e corrigindo notas na faixa " + label + ".",
                )

            return transcribe_stem(
                stems[stem_name], role, models, progress=report
            )

        vocal_result = transcribe_role("vocals", "vocal", "vocal", 42)
        other_result = transcribe_role("other", "other", "instrumental", 56)
        bass_result = transcribe_role("bass", "bass", "baixo", 70)

        update_job(
            job_id, stage="analysis", percent=85,
            message="Analisando a bateria como referência rítmica.",
        )
        drum_onsets = detect_percussion_onsets(drums_mono)

        arrangement = build_piano_arrangement(vocal_result, other_result, bass_result, duration)
        melody = arrangement["melody"]
        bass = arrangement["bass"]
        update_job(job_id, stage="midi", percent=87, message="Consolidando as notas simultâneas em uma única execução de piano.")
        write_piano_midi(midi_path, melody, bass, duration=duration)

        def report_synthesis(stage: str, percent: int) -> None:
            update_job(job_id, stage="synth", percent=min(93, 88 + int(percent * 0.045)), message="Renderizando o piano com dinâmica e sustentação.")
        render_piano_audio(midi_path, audio_path, ROOT, ffmpeg, progress=report_synthesis)

        def report_video(stage: str, percent: int) -> None:
            update_job(job_id, stage="video", percent=min(98, 93 + int(percent * 0.045)), message="Renderizando o visualizador sincronizado com o áudio.")
        render_piano_video(melody, bass, audio_path, video_path, duration, output_format, ffmpeg, progress=report_video)

        update_job(job_id, stage="video", percent=99, message="Conferindo MIDI, áudio, vídeo, duração e sincronização.")
        verification = validate_export_bundle(midi_path, audio_path, video_path, ffmpeg, ffprobe, duration, output_format)
        result = {
            "duration": round(duration, 2),
            "melody_notes": len(melody),
            "bass_notes": len(bass),
            "note_count": arrangement["note_count"],
            "melody_preview": melody[:16],
            "bass_preview": bass[:16],
            "average_simultaneous_notes": arrangement["average_simultaneous_notes"],
            "method": "Four-stem separation + neural note detection + evidence correction",
            "stem_transcription_stats": {
                "vocals": vocal_result["stats"],
                "accompaniment": other_result["stats"],
                "bass": bass_result["stats"],
            },
            "stem_note_counts": arrangement["source_note_counts"],
            "drum_hits": len(drum_onsets),
            "separation_model": "Demucs htdemucs_ft (4 stems)",
            "format": output_format,
            "format_label": "Vertical 9:16" if output_format == "9:16" else "Horizontal 16:9",
            "audio_loudness": "alvo de -14 LUFS / -1 dBTP",
            "synthesizer": "FluidSynth + GeneralUser GS Grand Piano",
            "verification": verification,
        }
        update_job(job_id, status="completed", stage="completed", percent=100, message="Piano e vídeo conferidos e prontos para baixar.", result=result, download_url="/api/jobs/" + job_id + "/midi", audio_url="/api/jobs/" + job_id + "/audio", video_url="/api/jobs/" + job_id + "/video")
    except Exception as exc:
        diagnostic_path = job_dir / "pipeline-error.log"
        full_traceback = traceback.format_exc()
        try:
            diagnostic_path.write_text(
                "Piano Studio " + VERSION + "\n"
                + "Job: " + job_id + "\n"
                + "Input: " + Path(source_path).name + "\n\n"
                + full_traceback,
                encoding="utf-8",
            )
        except OSError:
            diagnostic_path = None
        error_message = str(exc).strip() or exc.__class__.__name__
        previous_state = get_job_snapshot(job_id) or {}
        failed_stage = previous_state.get("stage", "analysis")
        changes = {
            "status": "error",
            "stage": "error",
            "failed_stage": failed_stage,
            "message": error_message,
            "percent": 0,
        }
        if diagnostic_path is not None:
            changes["error_log_url"] = "/api/jobs/" + job_id + "/log"
        update_job(job_id, **changes)
    finally:
        with JOBS_LOCK:
            if ACTIVE_JOB_ID == job_id:
                ACTIVE_JOB_ID = None

@app.get("/")
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "app": "Piano Studio", "version": VERSION}


@app.post("/api/jobs")
async def create_job(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    output_format: str = Form("9:16"),
) -> dict[str, Any]:
    global ACTIVE_JOB_ID
    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Envie um arquivo MP3 ou WAV.")
    if output_format not in {"9:16", "16:9"}:
        raise HTTPException(status_code=422, detail="Formato de vídeo inválido.")

    job_id = uuid.uuid4().hex[:12]
    job_dir = DATA_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    source_path = job_dir / ("original" + extension)

    size = 0
    try:
        with source_path.open("wb") as destination:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    destination.close()
                    source_path.unlink(missing_ok=True)
                    raise HTTPException(status_code=413, detail="O arquivo ultrapassa o limite de 100 MB.")
                destination.write(chunk)
    finally:
        await file.close()

    if size == 0:
        source_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="O arquivo está vazio.")

    job = {
        "id": job_id, "status": "queued", "stage": "queued", "percent": 2,
        "message": "Arquivo recebido. A análise detalhada será iniciada.",
        "filename": Path(file.filename or "audio").name, "size": size,
        "format": output_format, "result": None,
        "download_url": None, "audio_url": None, "video_url": None,
    }
    with JOBS_LOCK:
        if ACTIVE_JOB_ID is not None:
            source_path.unlink(missing_ok=True)
            raise HTTPException(status_code=409, detail="Já existe uma conversão em andamento neste computador.")
        ACTIVE_JOB_ID = job_id
        JOBS[job_id] = job

    background_tasks.add_task(run_job, job_id, str(source_path), output_format)
    return job


@app.get("/api/jobs/{job_id}")
def read_job(job_id: str) -> dict[str, Any]:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Trabalho não encontrado.")
    return job


def _job_file(job_id: str, filename: str, media_type: str, download_name: str) -> FileResponse:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    target = DATA_DIR / job_id / filename
    if not job or not target.exists():
        raise HTTPException(status_code=404, detail="Este arquivo ainda não está disponível.")
    if job.get("status") != "completed":
        raise HTTPException(status_code=409, detail="O arquivo ainda não passou pela conferência final.")
    return FileResponse(target, media_type=media_type, filename=download_name)


@app.get("/api/jobs/{job_id}/log")
def download_job_log(job_id: str) -> FileResponse:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    target = DATA_DIR / job_id / "pipeline-error.log"
    if not job or not target.is_file():
        raise HTTPException(status_code=404, detail="Log de diagnóstico não encontrado.")
    return FileResponse(
        target,
        media_type="text/plain; charset=utf-8",
        filename="piano-studio-diagnostico-" + job_id + ".txt",
    )


@app.get("/api/jobs/{job_id}/midi")
def download_midi(job_id: str) -> FileResponse:
    return _job_file(job_id, "piano-arrangement.mid", "audio/midi", "piano-studio.mid")


@app.get("/api/jobs/{job_id}/audio")
def download_audio(job_id: str) -> FileResponse:
    return _job_file(job_id, "piano-grand.mp3", "audio/mpeg", "piano-studio-grand-piano.mp3")


@app.get("/api/jobs/{job_id}/video")
def download_video(job_id: str) -> FileResponse:
    return _job_file(job_id, "piano-visualizer.mp4", "video/mp4", "piano-studio-visualizer.mp4")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8765, reload=False, access_log=False)

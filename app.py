from __future__ import annotations

import shutil
import subprocess
import threading
import uuid
from pathlib import Path
from typing import Any

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from piano_engine.analysis import analyze_audio
from piano_engine.midi import write_piano_midi
from piano_engine.synthesis import render_piano_audio
from piano_engine.video import render_piano_video

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data" / "jobs"
STATIC_DIR = ROOT / "static"
MAX_UPLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav"}
VERSION = "0.4.0"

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


def run_job(job_id: str, source_path: str, output_format: str) -> None:
    global ACTIVE_JOB_ID
    job_dir = DATA_DIR / job_id
    decoded_path = job_dir / "decoded.wav"
    midi_path = job_dir / "piano-arrangement.mid"
    audio_path = job_dir / "piano-grand.mp3"
    video_path = job_dir / "piano-visualizer.mp4"

    try:
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError(
                "FFmpeg não foi encontrado. Confirme se 'ffmpeg -version' funciona no terminal."
            )

        update_job(
            job_id, status="processing", stage="decode", percent=4,
            message="Preparando o áudio para a análise detalhada.",
        )
        command = [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
            "-i", source_path, "-vn", "-ac", "1", "-ar", "11025",
            "-c:a", "pcm_s16le", str(decoded_path),
        ]
        decoded = subprocess.run(command, capture_output=True, text=True, timeout=1200)
        if decoded.returncode != 0 or not decoded_path.exists():
            detail = (decoded.stderr or "O FFmpeg não conseguiu preparar o áudio.").strip()
            raise RuntimeError(detail[-1200:])

        labels = {
            "spectrogram": "Lendo o áudio em alta resolução.",
            "hpss": "Reduzindo bateria e transientes para destacar notas sustentadas.",
            "salience": "Comparando fundamentais e harmônicos de cada nota.",
            "tracking": "Montando melodia, harmonia e baixo simultaneamente.",
        }

        def report_analysis(stage: str, percent: int) -> None:
            # Each pass has its own segment so the progress bar never jumps backwards.
            segments = {
                "spectrogram": (10, 7),
                "hpss": (17, 11),
                "salience": (28, 13),
                "tracking": (41, 18),
            }
            start, span = segments.get(stage, (10, 48))
            overall = start + int(percent * span / 100)
            update_job(
                job_id, stage="analysis", percent=min(59, overall),
                message=labels.get(stage, "Analisando a estrutura musical."),
            )

        analysis = analyze_audio(decoded_path, progress=report_analysis)

        update_job(
            job_id, stage="midi", percent=61,
            message="Unindo as notas em uma única execução polifônica de piano.",
        )
        write_piano_midi(midi_path, analysis["melody"], analysis["bass"], duration=analysis["duration"])

        def report_synthesis(stage: str, percent: int) -> None:
            overall = 63 + int(percent * 0.16)
            update_job(
                job_id, stage="synth", percent=min(80, overall),
                message="Renderizando as vozes simultâneas no Grand Piano.",
            )

        render_piano_audio(
            midi_path=midi_path,
            output_mp3=audio_path,
            project_root=ROOT,
            ffmpeg_path=ffmpeg,
            progress=report_synthesis,
        )
        update_job(
            job_id,
            download_url=f"/api/jobs/{job_id}/midi",
            audio_url=f"/api/jobs/{job_id}/audio",
            video_url=None,
            result={
                "duration": analysis["duration"],
                "melody_notes": len(analysis["melody"]),
                "bass_notes": len(analysis["bass"]),
                "note_count": analysis["note_count"],
                "melody_preview": analysis["melody"][:16],
                "bass_preview": analysis["bass"][:16],
                "melody_coverage": analysis["coverage"]["melody"],
                "bass_coverage": analysis["coverage"]["bass"],
                "average_simultaneous_notes": analysis["average_simultaneous_notes"],
                "method": analysis["method"],
                "format": output_format,
                "format_label": "Vertical 9:16" if output_format == "9:16" else "Horizontal 16:9",
                "audio_loudness": "alvo de -14 LUFS / -1 dBTP",
                "synthesizer": "FluidSynth + GeneralUser GS Grand Piano",
            },
        )

        def report_video(stage: str, percent: int) -> None:
            overall = 81 + int(percent * 0.18)
            update_job(
                job_id, stage="video", percent=min(99, overall),
                message="Desenhando as notas no tempo da música e codificando o MP4.",
            )

        render_piano_video(
            melody=analysis["melody"],
            bass=analysis["bass"],
            audio_path=audio_path,
            output_mp4=video_path,
            duration=analysis["duration"],
            output_format=output_format,
            ffmpeg_path=ffmpeg,
            progress=report_video,
        )

        update_job(
            job_id, status="completed", stage="completed", percent=100,
            message="Piano e vídeo sincronizado estão prontos.",
            video_url=f"/api/jobs/{job_id}/video",
        )
    except Exception as exc:
        update_job(job_id, status="error", stage="error", message=str(exc), percent=0)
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
    return FileResponse(target, media_type=media_type, filename=download_name)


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

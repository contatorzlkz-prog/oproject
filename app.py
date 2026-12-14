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

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data" / "jobs"
STATIC_DIR = ROOT / "static"
MAX_UPLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav"}

DATA_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="Piano Studio", version="0.3.1")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

JOBS: dict[str, dict[str, Any]] = {}
JOBS_LOCK = threading.Lock()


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
    job_dir = DATA_DIR / job_id
    decoded_path = job_dir / "decoded.wav"
    midi_path = job_dir / "piano-draft.mid"
    audio_path = job_dir / "piano-render.mp3"

    try:
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError(
                "FFmpeg não foi encontrado. Instale o FFmpeg e confirme que o comando "
                "'ffmpeg -version' funciona no terminal."
            )

        update_job(
            job_id,
            status="processing",
            stage="decode",
            percent=8,
            message="Preparando o áudio leve para rastrear melodia e baixo.",
        )
        command = [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
            "-i", source_path, "-vn", "-ac", "1", "-ar", "11025",
            "-c:a", "pcm_s16le", str(decoded_path),
        ]
        result = subprocess.run(command, capture_output=True, text=True, timeout=900)
        if result.returncode != 0 or not decoded_path.exists():
            detail = (result.stderr or "O FFmpeg não conseguiu decodificar o arquivo.").strip()
            raise RuntimeError(detail[-1200:])

        update_job(
            job_id,
            stage="analysis",
            percent=17,
            message="Áudio preparado. Procurando padrões de notas.",
        )

        def report(stage: str, percent: int) -> None:
            if stage == "melody":
                overall = 12 + int(percent * 0.46)
                label = "Encontrando a linha melódica principal."
            else:
                overall = 60 + int(percent * 0.18)
                label = "Acompanhando uma linha de baixo e filtrando impactos."
            update_job(job_id, stage=stage, percent=min(79, overall), message=label)

        analysis = analyze_audio(decoded_path, progress=report)

        update_job(
            job_id,
            stage="midi",
            percent=82,
            message="Montando uma melodia principal e uma linha de baixo sem notas passageiras.",
        )
        write_piano_midi(midi_path, analysis["melody"], analysis["bass"])

        def report_synthesis(stage: str, percent: int) -> None:
            overall = 84 + int(percent * 0.14)
            update_job(
                job_id,
                stage="synth",
                percent=min(98, overall),
                message="Renderizando o Grand Piano e ajustando o volume final.",
            )

        render_piano_audio(
            midi_path=midi_path,
            output_mp3=audio_path,
            project_root=ROOT,
            ffmpeg_path=ffmpeg,
            progress=report_synthesis,
        )

        melody_preview = [
            {"note": event["note"], "start": event["start"]}
            for event in analysis["melody"][:12]
        ]
        bass_preview = [
            {"note": event["note"], "start": event["start"]}
            for event in analysis["bass"][:12]
        ]

        update_job(
            job_id,
            status="completed",
            stage="completed",
            percent=100,
            message="Piano renderizado. O áudio e o MIDI estão prontos.",
            result={
                "duration": analysis["duration"],
                "melody_notes": len(analysis["melody"]),
                "bass_notes": len(analysis["bass"]),
                "low_impacts": len(analysis["low_impacts"]),
                "note_count": analysis["note_count"],
                "melody_preview": melody_preview,
                "bass_preview": bass_preview,
                "format": output_format,
                "format_label": "Vertical 9:16" if output_format == "9:16" else "Horizontal 16:9",
                "method": analysis["method"],
                "melody_coverage": analysis["coverage"]["melody"],
                "bass_coverage": analysis["coverage"]["bass"],
                "audio_loudness": "alvo de -14 LUFS / -1 dBTP",
                "synthesizer": "FluidSynth + GeneralUser GS Grand Piano",
            },
            download_url=f"/api/jobs/{job_id}/midi",
            audio_url=f"/api/jobs/{job_id}/audio",
        )
    except Exception as exc:
        update_job(
            job_id,
            status="error",
            stage="error",
            message=str(exc),
            percent=0,
        )


@app.get("/")
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "app": "Piano Studio", "version": "0.3.1"}


@app.post("/api/jobs")
async def create_job(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    output_format: str = Form("9:16"),
) -> dict[str, Any]:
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
        "id": job_id,
        "status": "queued",
        "stage": "queued",
        "percent": 2,
        "message": "Arquivo recebido. Preparando a análise.",
        "filename": Path(file.filename or "audio").name,
        "size": size,
        "format": output_format,
        "result": None,
        "download_url": None,
        "audio_url": None,
    }
    with JOBS_LOCK:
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


@app.get("/api/jobs/{job_id}/midi")
def download_midi(job_id: str) -> FileResponse:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    midi_path = DATA_DIR / job_id / "piano-draft.mid"
    if not job or job.get("status") != "completed" or not midi_path.exists():
        raise HTTPException(status_code=404, detail="O MIDI ainda não está disponível.")
    return FileResponse(
        midi_path,
        media_type="audio/midi",
        filename="piano-studio-rascunho.mid",
    )


@app.get("/api/jobs/{job_id}/audio")
def download_audio(job_id: str) -> FileResponse:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    audio_path = DATA_DIR / job_id / "piano-render.mp3"
    if not job or job.get("status") != "completed" or not audio_path.exists():
        raise HTTPException(status_code=404, detail="O áudio de piano ainda não está disponível.")
    return FileResponse(
        audio_path,
        media_type="audio/mpeg",
        filename="piano-studio-grand-piano.mp3",
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8765, reload=False, access_log=False)

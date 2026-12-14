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

from piano_engine.analysis import analyze_audio, detect_percussion_onsets
from piano_engine.validation import validate_audio_preview, validate_export_bundle
from piano_engine.midi import write_piano_midi
from piano_engine.synthesis import render_piano_audio
from piano_engine.video import render_piano_video

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data" / "jobs"
STATIC_DIR = ROOT / "static"
MAX_UPLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav"}
VERSION = "0.5.9"
ENGINE_NAME = "Native DSP / HPSS + Harmonic Foundation V2"

DATA_DIR.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="Piano Studio", version=VERSION)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

JOBS: dict[str, dict[str, Any]] = {}
JOBS_LOCK = threading.Lock()
ACTIVE_JOB_ID: str | None = None
JOB_WORK: dict[str, dict[str, Any]] = {}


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
    mono_dir = job_dir / "analysis"
    mono_path = mono_dir / "mix-mono.wav"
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

        update_job(
            job_id, status="processing", stage="decode", percent=3,
            message="Preparando a mixagem original para análise local.",
        )
        _decode_audio(ffmpeg, source_path, decoded_path, channels=2, sample_rate=44100)
        duration = _wave_duration(decoded_path)

        mono_dir.mkdir(parents=True, exist_ok=True)
        _decode_audio(
            ffmpeg, source_path, mono_path, channels=1, sample_rate=11025
        )

        def report_analysis(stage: str, value: int) -> None:
            ranges = {
                "spectrogram": (7, 25, "Calculando o espectrograma em blocos."),
                "hpss": (26, 45, "Separando harmônicos e transientes por análise espectral."),
                "salience": (46, 63, "Calculando a evidência de cada nota e seus harmônicos."),
                "tracking": (64, 84, "Acompanhando melodia, acordes e baixo ao longo da música."),
            }
            start_value, end_value, message = ranges.get(
                stage, (7, 84, "Analisando a mixagem.")
            )
            percent = start_value + int(
                max(0, min(100, value)) * (end_value - start_value) / 100
            )
            update_job(
                job_id,
                stage="analysis",
                percent=min(84, percent),
                message=message,
            )

        update_job(
            job_id, stage="analysis", percent=6,
            message="Engine própria iniciada. Nenhum modelo externo será baixado.",
        )
        analysis = analyze_audio(
            mono_path,
            progress=report_analysis,
            profile="full",
        )
        melody = analysis["melody"]
        bass = analysis["bass"]
        if not melody and not bass:
            raise RuntimeError(
                "A análise não encontrou notas confiáveis nesta gravação. "
                "Tente um áudio mais limpo ou com instrumentos mais definidos."
            )

        update_job(
            job_id, stage="analysis", percent=85,
            message="Localizando transientes rítmicos na mixagem.",
        )

        def report_rhythm(stage: str, value: int) -> None:
            update_job(
                job_id,
                stage="analysis",
                percent=85 + int(max(0, min(100, value)) * 0.01),
                message="Analisando os ataques rítmicos.",
            )

        rhythmic_impacts = detect_percussion_onsets(
            mono_path, progress=report_rhythm
        )
        note_count = len(melody) + len(bass)
        update_job(
            job_id, stage="midi", percent=86,
            message="Montando uma execução simultânea de piano a partir das notas detectadas.",
        )
        write_piano_midi(midi_path, melody, bass, duration=duration)

        def report_synthesis(stage: str, percent: int) -> None:
            update_job(
                job_id, stage="synth",
                percent=min(93, 87 + int(percent * 0.06)),
                message="Renderizando o Grand Piano.",
            )
        render_piano_audio(
            midi_path, audio_path, ROOT, ffmpeg,
            progress=report_synthesis,
            expected_duration=duration,
        )

        update_job(
            job_id, stage="preview", percent=96,
            message="Conferindo MIDI e MP3 antes de liberar a prévia.",
        )
        preview_verification = validate_audio_preview(
            midi_path, audio_path, ffmpeg, ffprobe, duration,
        )
        result = {
            "duration": round(duration, 2),
            "melody_notes": len(melody),
            "bass_notes": len(bass),
            "note_count": note_count,
            "melody_preview": melody[:16],
            "bass_preview": bass[:16],
            "average_simultaneous_notes": analysis["average_simultaneous_notes"],
            "analysis_coverage": analysis["coverage"],
            "method": analysis["method"],
            "analysis_engine": ENGINE_NAME,
            "harmony": {
                "key": analysis.get("harmony", {}).get("key"),
                "mode": analysis.get("harmony", {}).get("mode"),
                "key_confidence": analysis.get("harmony", {}).get("key_confidence", 0.0),
                "progression": analysis.get("harmony", {}).get("progression", [])[:12],
                "chord_count": analysis.get("harmony", {}).get("chord_count", 0),
                "foundation": analysis.get("harmony", {}).get("foundation", {}),
            },
            "drum_hits": len(rhythmic_impacts),
            "separation_model": "none - native signal processing",
            "format": output_format,
            "format_label": "Vertical 9:16" if output_format == "9:16" else "Horizontal 16:9",
            "synthesizer": "FluidSynth + GeneralUser GS Grand Piano",
            "preview_verification": preview_verification,
        }
        JOB_WORK[job_id] = {
            "melody": melody,
            "bass": bass,
            "duration": duration,
            "output_format": output_format,
            "ffmpeg": ffmpeg,
            "ffprobe": ffprobe,
            "midi_path": midi_path,
            "audio_path": audio_path,
            "video_path": video_path,
        }
        update_job(
            job_id, status="preview_ready", stage="preview_ready", percent=100,
            message="A prévia MP3 está pronta. Ouça antes de gerar o MP4.",
            result=result,
            download_url="/api/jobs/" + job_id + "/midi",
            audio_url="/api/jobs/" + job_id + "/audio",
            video_url=None,
        )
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


def run_video_job(job_id: str) -> None:
    global ACTIVE_JOB_ID
    work = JOB_WORK.get(job_id)
    try:
        if not work:
            raise RuntimeError("Os dados desta conversão não estão mais disponíveis. Faça a análise novamente.")
        duration = float(work["duration"])
        output_format = str(work["output_format"])
        ffmpeg = str(work["ffmpeg"])
        ffprobe = str(work["ffprobe"])
        midi_path = Path(work["midi_path"])
        audio_path = Path(work["audio_path"])
        video_path = Path(work["video_path"])

        def report_video(stage: str, percent: int) -> None:
            update_job(
                job_id,
                status="video_processing",
                stage="video",
                percent=max(1, min(96, int(percent * 0.96))),
                message="Renderizando os quadros do piano e sincronizando com o MP3.",
            )

        render_piano_video(
            work["melody"], work["bass"], audio_path, video_path,
            duration, output_format, ffmpeg, progress=report_video,
        )
        update_job(
            job_id, status="video_processing", stage="verify", percent=98,
            message="Conferindo vídeo, áudio, duração e sincronização.",
        )
        verification = validate_export_bundle(
            midi_path, audio_path, video_path, ffmpeg, ffprobe,
            duration, output_format,
        )
        snapshot = get_job_snapshot(job_id) or {}
        result = dict(snapshot.get("result") or {})
        result["verification"] = verification
        update_job(
            job_id, status="completed", stage="completed", percent=100,
            message="MP4 conferido e pronto para baixar.",
            result=result,
            video_url="/api/jobs/" + job_id + "/video",
        )
        JOB_WORK.pop(job_id, None)
    except Exception as exc:
        diagnostic_path = DATA_DIR / job_id / "pipeline-error.log"
        full_traceback = traceback.format_exc()
        try:
            diagnostic_path.write_text(
                "Piano Studio " + VERSION + "\n"
                + "Job: " + job_id + "\n\n"
                + full_traceback,
                encoding="utf-8",
            )
        except OSError:
            diagnostic_path = None
        previous_state = get_job_snapshot(job_id) or {}
        changes = {
            "status": "video_error",
            "stage": "video_error",
            "failed_stage": previous_state.get("stage", "video"),
            "message": str(exc).strip() or exc.__class__.__name__,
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


@app.post("/api/jobs/{job_id}/video")
def generate_video(job_id: str, background_tasks: BackgroundTasks) -> dict[str, Any]:
    global ACTIVE_JOB_ID
    validate_job_id(job_id)
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Trabalho não encontrado.")
        if job.get("status") not in {"preview_ready", "video_error"}:
            raise HTTPException(status_code=409, detail="A prévia ainda não está pronta ou o MP4 já está sendo gerado.")
        if job_id not in JOB_WORK:
            raise HTTPException(status_code=409, detail="Os dados temporários da conversão expiraram. Faça uma nova análise.")
        if ACTIVE_JOB_ID is not None:
            raise HTTPException(status_code=409, detail="Já existe outro processamento em andamento neste computador.")
        ACTIVE_JOB_ID = job_id
        job.update({
            "status": "video_processing",
            "stage": "video",
            "percent": 1,
            "message": "Prévia preservada. Iniciando a renderização do MP4.",
        })
        snapshot = dict(job)
    background_tasks.add_task(run_video_job, job_id)
    return snapshot


def _job_file(
    job_id: str,
    filename: str,
    media_type: str,
    download_name: str,
    allowed_statuses: set[str],
) -> FileResponse:
    validate_job_id(job_id)
    job = get_job_snapshot(job_id)
    target = DATA_DIR / job_id / filename
    if not job or not target.exists():
        raise HTTPException(status_code=404, detail="Este arquivo ainda não está disponível.")
    if job.get("status") not in allowed_statuses:
        raise HTTPException(status_code=409, detail="O arquivo ainda não passou pela conferência necessária.")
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
    return _job_file(
        job_id, "piano-arrangement.mid", "audio/midi", "piano-studio.mid",
        {"preview_ready", "video_processing", "video_error", "completed"},
    )


@app.get("/api/jobs/{job_id}/audio")
def download_audio(job_id: str) -> FileResponse:
    return _job_file(
        job_id, "piano-grand.mp3", "audio/mpeg", "piano-studio-grand-piano.mp3",
        {"preview_ready", "video_processing", "video_error", "completed"},
    )


@app.get("/api/jobs/{job_id}/video")
def download_video(job_id: str) -> FileResponse:
    return _job_file(
        job_id, "piano-visualizer.mp4", "video/mp4", "piano-studio-visualizer.mp4",
        {"completed"},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8765, reload=False, access_log=False)

@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Piano Studio V0.5.0 - Inicializador

echo.
echo  PIANO STUDIO ^| V0.5.0
echo  Preparando separacao de audio, deteccao musical e exportacao...
echo.

call :find_python
if not defined PYTHON_COMMAND (
    echo [1/6] Python 3.12 nao encontrado. Tentando instalar automaticamente...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] Python 3.12 nao encontrado e winget indisponivel.
        echo Instale Python 3.12: https://www.python.org/downloads/windows/
        goto :fail
    )
    winget install --id Python.Python.3.12 --exact --scope user --silent --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [ERRO] Nao foi possivel instalar Python 3.12.
        goto :fail
    )
    set "PATH=%LOCALAPPDATA%\Programs\Python\Python312;%LOCALAPPDATA%\Programs\Python\Python312\Scripts;%PATH%"
    call :find_python
)
if not defined PYTHON_COMMAND (
    echo [ERRO] Python 3.12 nao foi localizado depois da instalacao.
    goto :fail
)
echo [1/6] Python 3.12 confirmado.

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -c "import sys; raise SystemExit(0 if sys.version_info[:2] == (3,12) else 1)" >nul 2>&1
    if errorlevel 1 (
        echo [2/6] Recriando ambiente virtual incompativel...
        rmdir /s /q ".venv"
    )
)
if not exist ".venv\Scripts\python.exe" (
    echo [2/6] Criando ambiente virtual...
    %PYTHON_COMMAND% -m venv .venv
    if errorlevel 1 goto :fail
) else (
    echo [2/6] Ambiente virtual existente.
)

echo [3/6] Instalando dependencias, incluindo o separador de audio...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --upgrade pip
if errorlevel 1 goto :fail
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto :fail
".venv\Scripts\python.exe" -c "import numpy, scipy, PIL, fastapi, mido; from audio_separator.separator import Separator; from dettato.transcriber import Transcriber; from dettato.evidence import EvidenceRepairer; from app import app; print('Dependencias, separador, detector e engine carregados')"
if errorlevel 1 (
    echo [ERRO] Falha ao carregar uma dependencia. Confira o Microsoft Visual C++ Runtime.
    goto :fail
)

echo [4/6] Verificando FFmpeg...
where ffmpeg >nul 2>nul
if errorlevel 1 (
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] Instale FFmpeg: https://www.gyan.dev/ffmpeg/builds/
        goto :fail
    )
    winget install --id Gyan.FFmpeg --exact --silent --accept-package-agreements --accept-source-agreements
    set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Links;%ProgramFiles%\WinGet\Links;%PATH%"
    where ffmpeg >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] FFmpeg nao ficou disponivel. Feche e execute o BAT novamente.
        goto :fail
    )
)
ffmpeg -version >nul 2>nul
if errorlevel 1 goto :fail
ffprobe -version >nul 2>nul
if errorlevel 1 goto :fail

echo [5/6] Preparando FluidSynth e Grand Piano...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup_audio.ps1"
if errorlevel 1 goto :fail

echo [6/6] Iniciando Piano Studio V0.5.0...
echo Endereco local: http://127.0.0.1:8765
echo Feche esta janela para encerrar o aplicativo.
echo.
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:8765"
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto :fail
goto :end

:find_python
set "PYTHON_COMMAND="
where py >nul 2>nul
if not errorlevel 1 (
    py -3.12 -c "import sys; raise SystemExit(0 if sys.version_info[:2] == (3,12) else 1)" >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_COMMAND=py -3.12"
        exit /b 0
    )
)
where python >nul 2>nul
if not errorlevel 1 (
    python -c "import sys; raise SystemExit(0 if sys.version_info[:2] == (3,12) else 1)" >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_COMMAND=python"
        exit /b 0
    )
)
exit /b 0

:fail
echo.
echo [ERRO] O Piano Studio nao conseguiu iniciar.
pause
exit /b 1

:end
endlocal

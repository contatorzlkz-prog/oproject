@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Piano Studio V0.5.4 - Inicializador

echo.
echo  PIANO STUDIO ^| V0.5.4
echo  Engine propria de audio - sem downloads de modelos neurais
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

echo [3/6] Instalando somente as bibliotecas usadas pela engine propria...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto :dependency_fail

if not exist ".tools" mkdir ".tools"
if not exist ".tools\native-dsp-v054-cleanup.ok" (
    echo [3/6] Removendo modelos e pacotes neurais antigos uma unica vez...
    ".venv\Scripts\python.exe" -m pip uninstall -y audio-separator demucs dettato torch torchaudio torchvision onnx-weekly onnx2torch-py313 onnxruntime onnxruntime-gpu onnxruntime-directml >nul 2>&1
    if exist ".tools\demucs" rmdir /s /q ".tools\demucs"
    if exist ".tools\huggingface" rmdir /s /q ".tools\huggingface"
    if exist ".tools\audio-separator-models" rmdir /s /q ".tools\audio-separator-models"
    ".venv\Scripts\python.exe" -m pip cache purge >nul 2>&1
    echo Native DSP cleanup complete> ".tools\native-dsp-v054-cleanup.ok"
)

echo [3/6] Conferindo dependencias...
".venv\Scripts\python.exe" -m pip check
if errorlevel 1 goto :dependency_fail
".venv\Scripts\python.exe" -c "import numpy, scipy, PIL, fastapi, mido; from piano_engine.analysis import analyze_audio; from app import app; print('NumPy', numpy.__version__, '| SciPy', scipy.__version__); print('Engine DSP propria carregada; nenhum modelo externo')"
if errorlevel 1 goto :dependency_fail

echo [3/6] Executando testes internos...
".venv\Scripts\python.exe" -m compileall -q app.py piano_engine tests
if errorlevel 1 goto :test_fail
".venv\Scripts\python.exe" -m unittest discover -s tests -v
if errorlevel 1 goto :test_fail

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

echo [6/6] Iniciando Piano Studio V0.5.4...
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

:dependency_fail
echo.
echo [ERRO] As dependencias nao foram instaladas corretamente.
echo O aplicativo nao sera iniciado.
echo Confira a mensagem do pip acima. O ambiente .venv foi preservado.
goto :fail

:test_fail
echo.
echo [ERRO] A verificacao interna encontrou um problema.
echo O Piano Studio nao sera iniciado com os testes reprovados.
goto :fail

:fail
echo.
echo [ERRO] O Piano Studio nao conseguiu iniciar.
pause
exit /b 1

:end
endlocal

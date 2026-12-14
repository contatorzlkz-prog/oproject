@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Piano Studio V0.5.3 - Inicializador

echo.
echo  PIANO STUDIO ^| V0.5.3
echo  Preparando o motor local, verificando CPU e modelos...
echo.

call :find_python
if not defined PYTHON_COMMAND (
    echo [1/7] Python 3.12 nao encontrado. Tentando instalar automaticamente...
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
echo [1/7] Python 3.12 confirmado.

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -c "import sys; raise SystemExit(0 if sys.version_info[:2] == (3,12) else 1)" >nul 2>&1
    if errorlevel 1 (
        echo [2/7] Recriando ambiente virtual incompativel...
        rmdir /s /q ".venv"
    )
)
if not exist ".venv\Scripts\python.exe" (
    echo [2/7] Criando ambiente virtual...
    %PYTHON_COMMAND% -m venv .venv
    if errorlevel 1 goto :fail
) else (
    echo [2/7] Ambiente virtual existente.
)

echo [3/7] Instalando apenas o motor e as dependencias usadas...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --upgrade pip
if errorlevel 1 goto :dependency_fail
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto :dependency_fail

echo [3/7] Removendo pacotes antigos exclusivos do Audio Separator...
".venv\Scripts\python.exe" -m pip uninstall -y audio-separator onnx-weekly onnx2torch-py313 onnxruntime onnxruntime-gpu onnxruntime-directml >nul 2>&1

echo [3/7] Conferindo integridade das dependencias...
".venv\Scripts\python.exe" -m pip check
if errorlevel 1 goto :dependency_fail
".venv\Scripts\python.exe" -c "import numpy, scipy, torch, torchaudio, demucs.api, PIL, fastapi, mido; from dettato.transcriber import Transcriber; from dettato.evidence import EvidenceRepairer; from app import app; print('NumPy', numpy.__version__, '| PyTorch', torch.__version__); print('Demucs direto, Dettato e engine carregados')"
if errorlevel 1 goto :dependency_fail

echo [3/7] Executando verificacao interna...
".venv\Scripts\python.exe" -m compileall -q app.py piano_engine scripts tests
if errorlevel 1 goto :test_fail
".venv\Scripts\python.exe" -m unittest discover -s tests -v
if errorlevel 1 goto :test_fail

echo [4/7] Verificando FFmpeg...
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

echo [5/7] Preparando FluidSynth e Grand Piano...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup_audio.ps1"
if errorlevel 1 goto :fail

echo [6/7] Baixando e testando os modelos pelo CMD...
".venv\Scripts\python.exe" "scripts\prepare_models.py"
if errorlevel 1 goto :model_fail

echo [7/7] Iniciando Piano Studio V0.5.3...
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

:model_fail
echo.
echo [ERRO] A preparacao/teste dos modelos falhou.
echo O aplicativo nao sera iniciado com um motor de audio nao validado.
echo Verifique .tools\models-preflight-error.log
goto :fail

:fail
echo.
echo [ERRO] O Piano Studio nao conseguiu iniciar.
pause
exit /b 1

:end
endlocal

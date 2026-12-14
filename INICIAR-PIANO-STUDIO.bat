@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Piano Studio V0.3.1 - Inicializador

echo.
echo  PIANO STUDIO ^| V0.3.1
echo  Preparando o ambiente compativel...
echo.

call :find_python
if not defined PYTHON_COMMAND (
    echo [1/6] Python 3.12 nao encontrado. Tentando instalar automaticamente...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] O Python 3.12 nao esta instalado e o winget nao esta disponivel.
        echo Instale Python 3.12: https://www.python.org/downloads/windows/
        goto :fail
    )

    winget install --id Python.Python.3.12 --exact --scope user --silent --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [ERRO] Nao foi possivel instalar Python 3.12 automaticamente.
        echo Instale Python 3.12: https://www.python.org/downloads/windows/
        goto :fail
    )

    set "PATH=%LOCALAPPDATA%\Programs\Python\Python312;%LOCALAPPDATA%\Programs\Python\Python312\Scripts;%PATH%"
    call :find_python
)

if not defined PYTHON_COMMAND (
    echo [ERRO] Python 3.12 nao foi localizado depois da instalacao.
    echo Feche esta janela, abra novamente o BAT ou instale Python 3.12 manualmente.
    goto :fail
)

echo [1/6] Python 3.12 confirmado: %PYTHON_COMMAND%

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -c "import sys; raise SystemExit(0 if sys.version_info[:2] == (3,12) else 1)" >nul 2>&1
    if errorlevel 1 (
        echo [2/6] Ambiente antigo ou incompativel detectado. Recriando .venv...
        rmdir /s /q ".venv"
        if exist ".venv" (
            echo [ERRO] Nao foi possivel remover o ambiente antigo.
            goto :fail
        )
    )
)

if not exist ".venv\Scripts\python.exe" (
    echo [2/6] Criando ambiente virtual com Python 3.12...
    %PYTHON_COMMAND% -m venv .venv
    if errorlevel 1 (
        echo [ERRO] Nao foi possivel criar o ambiente virtual.
        goto :fail
    )
) else (
    echo [2/6] Ambiente virtual Python 3.12 existente.
)

echo [3/6] Instalando dependencias compativeis...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --upgrade pip
if errorlevel 1 (
    echo [ERRO] Falha ao preparar o pip.
    goto :fail
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 (
    echo [ERRO] Falha ao instalar as dependencias.
    goto :fail
)

echo.
echo Validando NumPy e os modulos do aplicativo...
".venv\Scripts\python.exe" -c "import numpy, fastapi, mido; from app import app; print('NumPy', numpy.__version__, '- dependencias carregadas')"
if errorlevel 1 (
    echo [ERRO] Uma biblioteca Python falhou ao carregar.
    echo O ambiente foi instalado, mas o teste de inicializacao nao passou.
    echo Verifique o Microsoft Visual C++ Runtime ou envie esta mensagem de erro.
    goto :fail
)

echo.
echo [4/6] Verificando FFmpeg...
where ffmpeg >nul 2>nul
if errorlevel 1 (
    echo FFmpeg nao encontrado. Tentando instalar pelo Windows Package Manager...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] O winget nao esta disponivel para instalar FFmpeg.
        echo Instale em https://www.gyan.dev/ffmpeg/builds/
        goto :fail
    )

    winget install --id Gyan.FFmpeg --exact --silent --accept-package-agreements --accept-source-agreements
    set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Links;%ProgramFiles%\WinGet\Links;%PATH%"
    where ffmpeg >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] FFmpeg ainda nao esta disponivel no PATH.
        echo Feche esta janela e execute o BAT novamente.
        goto :fail
    )
)

ffmpeg -version >nul 2>nul
if errorlevel 1 (
    echo [ERRO] FFmpeg foi encontrado, mas nao conseguiu iniciar.
    goto :fail
)

echo FFmpeg pronto.
echo.
echo [5/6] Preparando FluidSynth e o Grand Piano...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup_audio.ps1"
if errorlevel 1 (
    echo [ERRO] Nao foi possivel preparar o sintetizador de piano.
    goto :fail
)

echo.
echo [6/6] Iniciando Piano Studio V0.3.1...
echo Endereco local: http://127.0.0.1:8765
echo Para encerrar, feche esta janela.
echo.

start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:8765"
".venv\Scripts\python.exe" app.py

if errorlevel 1 (
    echo.
    echo [ERRO] O aplicativo foi encerrado com um erro.
    goto :fail
)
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
pause
exit /b 1

:end
endlocal

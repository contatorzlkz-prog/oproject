@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Piano Studio V0.1 - Inicializador

echo.
echo  PIANO STUDIO  ^|  V0.1
echo  Preparando o ambiente e iniciando o aplicativo...
echo.

set "PYTHON_COMMAND="

where py >nul 2>nul
if not errorlevel 1 (
    py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
    if not errorlevel 1 set "PYTHON_COMMAND=py -3"
)

if not defined PYTHON_COMMAND (
    where python >nul 2>nul
    if not errorlevel 1 (
        python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
        if not errorlevel 1 set "PYTHON_COMMAND=python"
    )
)

if not defined PYTHON_COMMAND (
    echo [ERRO] Python 3.10 ou superior nao foi encontrado.
    echo Instale o Python e marque a opcao "Add Python to PATH".
    echo https://www.python.org/downloads/
    goto :fail
)

echo [1/4] Python encontrado.
if not exist ".venv\Scripts\python.exe" (
    echo [2/4] Criando ambiente virtual...
    %PYTHON_COMMAND% -m venv .venv
    if errorlevel 1 (
        echo [ERRO] Nao foi possivel criar o ambiente virtual.
        goto :fail
    )
) else (
    echo [2/4] Ambiente virtual existente.
)

echo [3/4] Instalando e atualizando dependencias Python...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --upgrade pip
if errorlevel 1 (
    echo [ERRO] Falha ao preparar o pip.
    goto :fail
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 (
    echo [ERRO] Falha ao instalar as dependencias do projeto.
    goto :fail
)

echo.
echo Verificando FFmpeg...
where ffmpeg >nul 2>nul
if errorlevel 1 (
    echo FFmpeg nao encontrado. Tentando instalar pelo Windows Package Manager...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERRO] O winget nao esta disponivel para instalar o FFmpeg automaticamente.
        echo Instale o FFmpeg em https://www.gyan.dev/ffmpeg/builds/
        goto :fail
    )

    winget install --id Gyan.FFmpeg --exact --silent --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [ERRO] A instalacao automatica do FFmpeg falhou.
        echo Instale manualmente em https://www.gyan.dev/ffmpeg/builds/
        goto :fail
    )

    set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Links;%ProgramFiles%\WinGet\Links;%PATH%"
    where ffmpeg >nul 2>nul
    if errorlevel 1 (
        echo [AVISO] FFmpeg foi instalado, mas o Windows ainda nao atualizou o PATH.
        echo Feche esta janela e execute este arquivo BAT novamente.
        goto :fail
    )
)

ffmpeg -version >nul 2>nul
if errorlevel 1 (
    echo [ERRO] O FFmpeg foi encontrado, mas nao conseguiu iniciar.
    goto :fail
)

echo FFmpeg pronto.
echo.
echo [4/4] Iniciando o Piano Studio V0.1...
echo O navegador sera aberto em http://127.0.0.1:8765
echo Para encerrar o aplicativo, feche esta janela.
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8765"
".venv\Scripts\python.exe" app.py

if errorlevel 1 (
    echo.
    echo [ERRO] O aplicativo foi encerrado com um erro.
    goto :fail
)

goto :end

:fail
echo.
pause
exit /b 1

:end
endlocal

@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel%==0 goto use_py
where python >nul 2>&1
if %errorlevel%==0 goto use_python
echo Python nao encontrado. Abra index.html diretamente no navegador ou instale Python 3.
pause
exit /b 1

:use_py
start "RONIN Local Server" cmd /k "py -m http.server 8000"
goto open_game

:use_python
start "RONIN Local Server" cmd /k "python -m http.server 8000"

:open_game
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8000/"
exit /b 0

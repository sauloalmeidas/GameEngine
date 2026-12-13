@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 goto USE_NODE
where py >nul 2>nul
if not errorlevel 1 goto USE_PY
where python >nul 2>nul
if not errorlevel 1 goto USE_PYTHON

echo Nao encontrei Node.js nem Python 3.
echo Instale um deles e execute este arquivo novamente.
pause
exit /b 1

:USE_NODE
echo Iniciando PixelForge Studio com Node.js...
start "PixelForge Studio Server" cmd /k "node server.js"
goto OPEN_BROWSER

:USE_PY
 echo Iniciando PixelForge Studio com Python...
start "PixelForge Studio Server" cmd /k "py -m http.server 4173 --bind 127.0.0.1"
goto OPEN_BROWSER

:USE_PYTHON
echo Iniciando PixelForge Studio com Python...
start "PixelForge Studio Server" cmd /k "python -m http.server 4173 --bind 127.0.0.1"

:OPEN_BROWSER
timeout /t 2 >nul
start "" http://localhost:4173
endlocal

@echo off
rem Abre el sistema con doble clic: inicia el servidor local y muestra la pagina en el navegador.
setlocal
title Control de internos - No cierres esta ventana
set "DIRECCION=http://127.0.0.1:8017/"
pushd "%~dp0backend" || exit /b 1

if not exist ".venv\Scripts\python.exe" (
    echo Falta el entorno de Python. Revisa la instalacion en README.md.
    goto fin
)
if not exist ".env" (
    echo Falta la configuracion de la base de datos. Revisa la instalacion en README.md.
    goto fin
)
if not exist "..\frontend\dist\index.html" (
    echo Falta compilar las pantallas. Revisa la instalacion en README.md.
    goto fin
)

rem Si ya estaba abierto, solo muestra la pagina.
curl.exe -s -f -m 3 -o nul "%DIRECCION%api/"
if not errorlevel 1 (
    echo El sistema ya estaba abierto.
    start "" "%DIRECCION%"
    popd
    exit /b 0
)

echo Iniciando el sistema. Se abrira solo en el navegador.
echo Deja esta ventana abierta mientras lo uses. Para apagarlo, cierrala.
rem Espera a que el servidor responda, hasta un minuto, y entonces abre la pagina.
start "" /b cmd /c "for /l %%i in (1,1,30) do @(curl.exe -s -f -m 2 -o nul %DIRECCION%api/ && start "" %DIRECCION% && exit) || ping -n 2 127.0.0.1 >nul"
".venv\Scripts\python.exe" -m uvicorn servir:local --host 127.0.0.1 --port 8017 --no-access-log
echo.
echo El sistema se detuvo. Si no lo cerraste, revisa que PostgreSQL este encendido.

:fin
popd
pause
endlocal

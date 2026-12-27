@echo off
setlocal
title Docencia - Administracion local
pushd "%~dp0backend" || exit /b 1
if not exist ".venv\Scripts\python.exe" (
    echo Falta el entorno de Python. Revisa la instalacion en README.md.
    pause
    popd
    exit /b 1
)
".venv\Scripts\python.exe" -B crear_admin.py --menu
if not errorlevel 1 echo Acceso institucional en esta PC: http://127.0.0.1:8017/
popd
pause
endlocal

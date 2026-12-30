@echo off
cd /d "%~dp0"
title Perbarui data FireGuard
if not exist ".venv\Scripts\python.exe" (
  echo Jalankan jalankan.bat sekali dulu, lalu buka berkas ini lagi.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" perbarui_data.py %*
pause

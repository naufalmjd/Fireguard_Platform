@echo off
cd /d "%~dp0"
title FireGuard Intelligence
set "PY="
for %%V in (3.13 3.12 3.11 3.10 3.14) do if not defined PY py -%%V -c "import venv" >nul 2>&1 && set "PY=py -%%V"
if not defined PY python -c "import venv" >nul 2>&1 && set "PY=python"
if not defined PY goto tanpapython

if exist ".venv\siap.txt" goto jalan
echo Menyiapkan FireGuard. Ini hanya terjadi sekali dan butuh internet.
if not exist ".venv\Scripts\python.exe" %PY% -m venv .venv
if errorlevel 1 goto gagal
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --only-binary :all: -r backend\requirements.txt
if errorlevel 1 goto gagal
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --only-binary :all: -r backend\requirements-ml.txt
if errorlevel 1 echo Pustaka model gagal dipasang. Halaman web tetap bisa dipakai.
echo siap> ".venv\siap.txt"

:jalan
".venv\Scripts\python.exe" jalankan.py
pause
exit /b

:tanpapython
echo Python belum terpasang. Unduh Python 3.13 di https://www.python.org/downloads/
echo Saat memasang, centang "Add python.exe to PATH". Setelah itu klik dua kali berkas ini lagi.
pause
exit /b 1

:gagal
echo Pemasangan gagal. Periksa internet, hapus folder .venv, lalu coba lagi.
pause
exit /b 1

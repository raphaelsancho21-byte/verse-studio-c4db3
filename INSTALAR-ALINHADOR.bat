@echo off
cd /d "%~dp0"
py -3.11 -m venv .verse-align
if errorlevel 1 goto fail
.verse-align\Scripts\python.exe -m pip install torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu
if errorlevel 1 goto fail
echo Instalado. O modelo sera baixado no primeiro uso.
pause
exit /b 0
:fail
echo Falha. Verifique Python 3.11 e espaco livre.
pause
exit /b 1

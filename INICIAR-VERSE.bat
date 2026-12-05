@echo off
setlocal
cd /d "%~dp0"
title VERSE Studio V22 - Local
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 22 LTS ou superior e necessario.
 echo Baixe em https://nodejs.org/
 pause
 exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
 echo NPM nao encontrado. Reinstale o Node.js.
 pause
 exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
 echo Instalando dependencias pela primeira vez...
 call npm install --no-audit --no-fund
 if errorlevel 1 (
  echo Falha na instalacao.
  pause
  exit /b 1
 )
)
where ffmpeg >nul 2>&1
if errorlevel 1 (
 if exist "%~dp0ffmpeg.exe" (
  set "VERSE_FFMPEG=%~dp0ffmpeg.exe"
 ) else (
  echo FFmpeg nativo nao encontrado. O editor usara WebAssembly.
  echo Para acelerar, instale FFmpeg ou coloque ffmpeg.exe nesta pasta.
 )
)
echo Abrindo VERSE Studio em http://127.0.0.1:5173
echo Mantenha esta janela aberta enquanto usa o editor.
call npm run dev -- --open
pause

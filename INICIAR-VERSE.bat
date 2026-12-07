@echo off
setlocal
cd /d "%~dp0"
title VERSE Studio V2.0.0 - Local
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
  echo FFmpeg nativo nao encontrado. A exportacao MP4 e os efeitos de audio precisam do FFmpeg nativo.
  echo Instale FFmpeg ou coloque ffmpeg.exe nesta pasta. WebM continua disponivel.
 )
)
echo Abrindo VERSE Studio no navegador. A porta usada aparece abaixo.
echo Mantenha esta janela aberta enquanto usa o editor.
call node node_modules\vite\bin\vite.js --open
pause

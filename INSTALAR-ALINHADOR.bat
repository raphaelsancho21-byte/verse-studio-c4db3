@echo off
setlocal
cd /d "%~dp0"
set "PYEXE=.verse-align\Scripts\python.exe"
if exist "%PYEXE%" goto install
py -3.11 -m venv .verse-align
if not errorlevel 1 goto install
py -3.12 -m venv .verse-align
if not errorlevel 1 goto install
echo Python 3.11 ou 3.12 nao encontrado.
echo Instale com: winget install -e --id Python.Python.3.11
goto fail
:install
if exist .verse-align\model-ready del /q .verse-align\model-ready
"%PYEXE%" -m pip install torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu
if errorlevel 1 goto fail
echo Baixando e verificando o modelo acustico. Verifique o espaco livre no SSD.
"%PYEXE%" -c "import torch,torchaudio; torch.set_num_threads(2); b=torchaudio.pipelines.MMS_FA; m=b.get_model(with_star=False).eval(); print('MODELO OK:',len(b.get_labels(star=None)))"
if errorlevel 1 goto fail
echo ready>.verse-align\model-ready
echo Instalado e modelo carregado. Abra o VERSE.
pause
exit /b 0
:fail
echo Falha. Confira a mensagem acima, internet e espaco livre.
pause
exit /b 1

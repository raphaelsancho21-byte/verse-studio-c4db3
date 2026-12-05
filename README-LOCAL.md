# VERSE Studio V22 — Local
## Windows
1. Instale Node.js 22 LTS ou superior, caso ainda nao esteja instalado.
2. Extraia o ZIP inteiro.
3. Execute INICIAR-VERSE.bat. Na primeira vez, o npm instala as dependencias.
4. O editor abre no navegador em http://127.0.0.1:5173.
5. Mantenha a janela do terminal aberta. Para encerrar, pressione Ctrl+C ou feche a janela.

Nao requer Netlify, conta de hospedagem ou publicacao.
O FFmpeg WebAssembly roda localmente. A Groq e a busca LRCLIB ainda precisam de internet.
Configure novamente sua chave Groq no painel IA, pois o armazenamento do navegador depende do endereco do site.
A busca LRCLIB do editor classico e atendida pelo servidor Vite local.
A exportacao do editor principal usa WebM em tempo real.

## Reconhecimento rápido
Instale FFmpeg nativo no PATH ou coloque ffmpeg.exe ao lado de INICIAR-VERSE.bat. Sem ele, o editor usa WebAssembly. A preparação converte o trecho uma única vez; o cache mantém até 20 transcrições durante a sessão. Rápido usa Whisper Turbo; Alta precisão usa Whisper Large V3. O progresso indica etapas, não porcentagem estimada da Groq.

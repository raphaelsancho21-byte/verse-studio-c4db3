# VERSE Studio — V16 Web Beta

Editor de lyrics e tipografia cinética baseado na V15. FFmpeg em WebAssembly, chave Groq individual no armazenamento local do navegador e busca LRCLIB via Netlify Function. Nunca inclua a chave no repositório.

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/raphaelsancho21-byte/verse-studio)

Build: `npm install` e `npm run build`. Publicação: `dist`. Para testar localmente com a função LRCLIB, use `npx netlify dev`.

Beta: validar build, compatibilidade de navegador, CORS da Groq, transcrição, recortes e exportação antes de substituir a V15 local. O FFmpeg WASM carrega no primeiro processamento e pode ser mais lento que FFmpeg nativo. A exportação WebM usa MediaRecorder em tempo real. Alinhamento de referência requer trecho explícito e confirmação; tempos de palavras sem correspondência são estimados.

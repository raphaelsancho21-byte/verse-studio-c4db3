# VERSE Studio V33 — Local
## Windows
1. Instale Node.js 22 LTS ou superior, caso ainda nao esteja instalado.
2. Extraia o ZIP inteiro.
3. Execute INICIAR-VERSE.bat. Na primeira vez, o npm instala as dependencias.
4. O editor abre no navegador usando a primeira porta livre a partir de 5173. O endereço aparece no terminal.
5. Mantenha a janela do terminal aberta. Para encerrar, pressione Ctrl+C ou feche a janela.

Nao requer Netlify, conta de hospedagem ou publicacao.
O FFmpeg WebAssembly roda localmente. A Groq e a busca LRCLIB ainda precisam de internet.
Configure novamente sua chave Groq no painel IA, pois o armazenamento do navegador depende do endereço e da porta do site.
A busca LRCLIB do editor classico e atendida pelo servidor Vite local.
A gravação ocorre em tempo real. MP4 é o formato padrão, e WebM também está disponível. A conversão acontece após a gravação, com a aba aberta.

## Reconhecimento rápido
Instale FFmpeg nativo no PATH ou coloque ffmpeg.exe ao lado de INICIAR-VERSE.bat. Sem ele, o editor usa WebAssembly. A preparação converte o trecho uma única vez; o cache mantém até 20 transcrições durante a sessão. Rápido usa Whisper Turbo; Alta precisão usa Whisper Large V3. O progresso indica etapas, não porcentagem estimada da Groq.

## Correções V23
- Sete modelos de letras restaurados; Invert mantém alternância entre trechos.
- Exportação MP4 usa FFmpeg nativo quando disponível, com recuperação pelo navegador. A captura ainda é em tempo real.
- Tempos das palavras são ajustados ao cortar e dividir os trechos; mudanças de velocidade do áudio ajustam as letras vinculadas.
- Marca-d’água, fontes, revisão, tradução e editor clássico preservados.
- Validação: sintaxe JavaScript, chamadas de desenho dos sete modelos e processamento FFmpeg nativo com amostras. O build completo não foi executado por falta de dependências disponíveis no ambiente de teste.

## V31 — Segmentação semântica universal
A Groq analisa contexto, idioma, relações entre palavras e ritmo para selecionar os pontos de corte. Não há lista de expressões especiais nem limite fixo de palavras. Janelas de análise mantêm contexto sobreposto, sem impor cortes na fronteira de cada janela. Respostas inválidas são rejeitadas e repetidas uma vez; se falharem, o editor informa o erro em vez de substituir silenciosamente a segmentação por cortes arbitrários. Os timestamps e o texto do Whisper são preservados. Erros de transcrição não são corrigidos automaticamente por este sistema. Gere as letras novamente.

## V33 — Audio Studio
Efeitos e recorte em uma passagem de FFmpeg nativo. Necessita FFmpeg no PATH ou ffmpeg.exe junto ao BAT. Erros e limite de tempo são exibidos; a segmentação V31 não foi modificada.

## V34 — Sincronização ao mudar velocidade
Aplicar à timeline recalcula início, duração e tempos das palavras usando a velocidade efetiva solicitada, sem usar a duração MP3 (que inclui padding). Automático inclui letras vinculadas e letras sem vínculo no intervalo; se não houver letras vinculadas, inclui as letras inteiramente contidas no intervalo, inclusive de vocais separados. A faixa aplicada passa a ser a referência dessas letras. Outros áudios não são modificados automaticamente; não aplique o mesmo ajuste duas vezes às mesmas letras. Use Somente letras vinculadas ou Não ajustar letras para outras faixas. Pitch, volume e efeitos sem alteração de velocidade não modificam os tempos.

## V38 — Preservação de repetições
Todos os modos pedem a transcrição de cada ocorrência cantada. Antes de segmentar, o editor procura lacunas de pelo menos 0,85 s; verifica até seis recortes por reconhecimento, de até 12 s mais contexto. O modo musical também aproveita palavras da segunda análise que tenham tempos independentes em lacunas e metadados de confiança aceitáveis. As palavras existentes não são substituídas. A recuperação pode levar mais tempo e consumir mais créditos; não garante detectar frases omitidas quando não há lacuna temporal, nem distinguir perfeitamente voz e instrumental. Se os metadados de confiança não estiverem disponíveis, a recuperação é conservadora. A segmentação semântica V31 permanece intacta. Testes locais: node --test tests/repetition.test.js.

## V38 — Projetos e novos modelos
- Abra **Projetos** para criar, reabrir ou excluir composições locais. **Salvar** ou Ctrl+S grava imediatamente; alterações são verificadas a cada 2 segundos quando o editor está livre.
- O IndexedDB guarda a timeline, letras, tempos, estilos, marca-d’água, proporção e os arquivos de mídia originais/processados. Use o mesmo navegador, perfil e endereço local. Limpar dados do site pode excluir os projetos. Exportar JSON é uma cópia dos ajustes, não inclui mídias.
- Cinco modelos adicionais: Karaoke Focus, Editorial, Typewriter, Cascade e Spotlight.

## V39 — Nightfall
Modelo de letra fina, itálica e condensada, com brilho azul suave e revelação progressiva sincronizada por palavra. Use uma mídia própria na faixa de vídeo para o fundo. Cor, fonte, tamanho e posição usam os controles existentes.

## V40 — Correção por referência
Na aba de reconhecimento, abra Corrigir com letra de referência, selecione a faixa correspondente e cole somente a letra cantada no trecho, incluindo repetições. O alinhamento mantém âncoras de palavras reconhecidas, estima palavras alteradas e usa a segmentação semântica existente pela Groq. Confirme antes de aplicar; botão Desfazer. Não é um novo reconhecimento acústico: revise os tempos estimados.

## V40.1 — Interface da correção por referência
O formulário agora aparece na página principal e na página de vídeo, em Assistente > Letras sincronizadas, logo abaixo de Revisar ortografia. Gere as letras, cole a referência e clique em Corrigir e reajustar timeline com IA.

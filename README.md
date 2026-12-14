# Piano Studio

Aplicativo local para transformar músicas em uma interpretação de piano e, na etapa final, gerar vídeos musicais sincronizados com o teclado e as notas descendentes.

## Objetivo do produto

O usuário importa um MP3, escolhe o formato do vídeo e inicia a análise. O motor estima a linha melódica a partir do áudio misturado (incluindo o contorno melódico que pode estar presente na voz), acompanha as notas graves e identifica impactos de baixa frequência. Em seguida, organiza as estimativas em faixas MIDI de piano.

A voz não será exportada como faixa de áudio. Ela funciona apenas como uma possível referência para estimar a melodia. O resultado final é uma interpretação instrumental de piano.

## Referência visual

O visualizador é inspirado nos tutoriais de piano enviados como referência:
- teclado fixo na parte inferior;
- notas descendentes sincronizadas;
- azul para acompanhamento grave;
- verde para melodia;
- destaque da tecla quando a nota chega ao teclado.

A interface oferece dois enquadramentos:
- Vertical 9:16: TikTok, Reels e YouTube Shorts.
- Horizontal 16:9: YouTube tradicional.

## Estado atual — V0.2 experimental

Implementado nesta primeira etapa:
- interface local em navegador;
- importação de MP3/WAV;
- seleção de proporção 9:16 ou 16:9;
- painel de progresso com etapas identificáveis;
- análise espectral em duas janelas, com resolução temporal para a melodia e resolução maior para graves;
- estimativa de até três notas simultâneas na região melódica e duas na região grave;
- filtragem heurística de alguns harmônicos para reduzir notas duplicadas;
- detecção aproximada de impactos graves;
- geração de um MIDI de rascunho com duas faixas, ambas usando timbre de piano;
- download do MIDI para revisão.

Ainda não implementado:
- separação de fontes (voz, instrumentos e bateria);
- transcrição polifônica completa e confiável;
- editor visual para corrigir notas;
- sintetização final com SoundFont;
- renderização final do MP4;
- pré-visualização do vídeo gerado com o áudio final.

A transcrição polifônica da V0.2 é deliberadamente tratada como rascunho: em uma mixagem completa, frequências de voz, bateria e instrumentos podem se sobrepor. O motor não afirma separar essas fontes nesta versão.

## Tecnologias

- Python + NumPy: análise digital do áudio e estimativa de notas.
- FastAPI: serviço local e acompanhamento dos trabalhos.
- TypeScript/JavaScript, HTML e CSS: interface e visualizador.
- FFmpeg: decodificação dos MP3 para PCM.
- MIDI: representação editável das notas estimadas.

## Instalação no Windows

Use o inicializador incluído no repositório:

1. Baixe ou clone o projeto.
2. Dê dois cliques em `INICIAR-PIANO-STUDIO.bat`.
3. O script verifica Python 3.12, cria `.venv`, instala as dependências de `requirements.txt` e verifica o FFmpeg.
4. Se o FFmpeg estiver ausente e o `winget` estiver disponível, o script tenta instalá-lo automaticamente pelo pacote `Gyan.FFmpeg`.
5. O servidor local inicia e o navegador abre em `http://127.0.0.1:8765`.

Se Python 3.12 ou FFmpeg não puderem ser instalados automaticamente, o script informa o requisito pendente. O FFmpeg também pode ser instalado separadamente e precisa estar disponível no PATH.

## Instalação manual

Requisitos: Python 3.12 e FFmpeg disponível no PATH.

1. Crie um ambiente virtual Python.
2. Instale as dependências com `pip install -r requirements.txt`.
3. Confirme que `ffmpeg -version` funciona no terminal.
4. Execute `python app.py`.
5. Abra `http://127.0.0.1:8765` no navegador.

Dependências da V0.2: Python 3.12 e NumPy 1.26.4 (fixados para uma combinação compatível).

Versão do projeto: `0.2.0`.

## Organização

- `app.py`: API local, upload e acompanhamento dos trabalhos.
- `piano_engine/analysis.py`: FFT, estimativa de notas e detecção de impactos graves.
- `piano_engine/midi.py`: criação do MIDI.
- `static/`: interface, progresso e visualizador.

## Testes da V0.2

Execute `python -m unittest discover -s tests -v` para validar a identificação de notas simultâneas em um áudio sintético, a geração MIDI e os callbacks de progresso. Esses testes verificam o comportamento básico do algoritmo; não substituem a validação com músicas reais.\n\n## Próximas etapas

1. Melhorar a estimativa de melodia e baixo, avaliando também o contorno vocal sem exportar a voz.
2. Criar um editor de notas para correção manual.
3. Integrar um SoundFont de piano e sintetizar o MIDI.
4. Construir o renderizador de notas descendentes e teclado.
5. Exportar MP4 em 9:16 e 16:9, com áudio e animação sincronizados.
6. Empacotar o serviço e a interface como aplicativo desktop.

## Precisão e direitos de uso

A qualidade depende da gravação, da mixagem, da presença de instrumentos sobrepostos e da clareza das notas. O MIDI gerado nesta etapa precisa ser revisado antes de ser considerado uma transcrição fiel. O usuário deve possuir ou ter autorização para usar o áudio enviado e o material publicado.

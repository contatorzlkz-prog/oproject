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

## Estado atual — V0.3 experimental

Implementado:
- importação MP3/WAV e seleção de formato para a futura exportação de vídeo;
- análise espectral com uma linha de melodia principal e uma linha de baixo;
- filtragem de quadros ruidosos/percussivos e notas instáveis muito curtas;
- MIDI com canais separados e velocity mais forte;
- síntese do MIDI usando FluidSynth e o preset Grand Piano do GeneralUser GS;
- MP3 de piano com normalização de loudness para alvo de -14 LUFS e true peak de -1 dBTP;
- reprodução do resultado dentro do aplicativo e download de MP3/MIDI;
- painel de progresso por etapa e notas detectadas.

Ainda não implementado:
- separação de fontes (voz, instrumentos e bateria);
- transcrição polifônica completa e fiel de toda a mixagem;
- editor visual para corrigir notas;
- vídeo MP4 sincronizado com piano roll e teclado;
- exportação vertical 9:16 e horizontal 16:9.

A V0.3 deliberadamente não tenta converter todos os sons da música em notas. Ela prioriza uma melodia e um baixo. Como o áudio de entrada continua sendo uma mixagem completa, batidas, harmônicos e outros instrumentos ainda podem influenciar a estimativa. Os resultados devem ser conferidos antes da exportação final.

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
3. O script verifica Python 3.12, cria `.venv` e instala as dependências Python.
4. Se necessário, tenta instalar FFmpeg pelo Winget.
5. Baixa FluidSynth 2.6.4 para Windows x64 e GeneralUser GS 2.0.3. Os arquivos são verificados por SHA-256 antes de serem usados.
6. Testa o sintetizador, inicia o aplicativo e abre `http://127.0.0.1:8765`.

FluidSynth e o SoundFont ficam locais em `.tools/` e `assets/soundfonts/`. A licença do GeneralUser GS é guardada junto ao arquivo de som. Nenhum áudio é enviado para um serviço externo.

## Instalação manual

Requisitos: Python 3.12, FFmpeg e FluidSynth disponíveis no ambiente; SoundFont em `assets/soundfonts/GeneralUser-GS.sf2`.

1. Crie um ambiente virtual Python.
2. Instale as dependências com `pip install -r requirements.txt`.
3. Confirme que `ffmpeg -version` e `fluidsynth -V` funcionam.
4. Execute `python app.py`.
5. Abra `http://127.0.0.1:8765`.

Dependências principais: Python 3.12, NumPy 1.26.4, FluidSynth 2.6.4 e GeneralUser GS 2.0.3.

Versão do projeto: `0.3.0`.

## Organização

- `app.py`: API local, upload e acompanhamento dos trabalhos.
- `piano_engine/analysis.py`: análise FFT e rastreamento de melodia/baixo.
- `piano_engine/midi.py`: criação do MIDI com faixas e canais separados.
- `piano_engine/synthesis.py`: FluidSynth e normalização do MP3.
- `scripts/setup_audio.ps1`: instalação local do FluidSynth e SoundFont com verificação de hash.
- `static/`: interface, progresso e reprodução do áudio final.

## Testes da V0.3

Execute `python -m unittest discover -s tests -v` para validar a extração de melodia/baixo, a redução de notas passageiras, os canais e velocities MIDI e os callbacks de progresso. Esses testes verificam o comportamento básico do algoritmo; não substituem a validação com músicas reais.

## Próximas etapas

1. Validar a V0.3 com o MP3 original da música usada no teste anterior.
2. Criar um editor de notas para correção manual.
3. Construir o visualizador de notas descendentes e teclado.
4. Exportar MP4 em 9:16 e 16:9, com áudio e animação sincronizados.
5. Empacotar o serviço e a interface como aplicativo desktop.

## Precisão e direitos de uso

A qualidade depende da gravação, da mixagem, da presença de instrumentos sobrepostos e da clareza das notas. O MIDI gerado nesta etapa precisa ser revisado antes de ser considerado uma transcrição fiel. O usuário deve possuir ou ter autorização para usar o áudio enviado e o material publicado.

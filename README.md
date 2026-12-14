# Piano Studio

Aplicativo local para converter uma música em uma interpretação de piano e, futuramente, gerar um vídeo musical sincronizado.

## V0.3.1 — Ajuste de melodia, baixo e volume

A versão atual usa uma análise espectral própria para seguir apenas:
- uma linha de melodia principal na região média/aguda;
- uma linha de baixo na região grave;
- notas curtas/instáveis e quadros muito ruidosos são filtrados;
- o kick é tratado como referência de impacto, não como uma sequência de notas de piano.

O resultado é salvo como MIDI de duas faixas e renderizado em Grand Piano usando FluidSynth + GeneralUser GS. O MP3 recebe compressão moderada e normalização com alvo de -13 LUFS e true peak de -1 dBTP.

A voz não é exportada. Como o arquivo de entrada continua sendo uma mixagem completa, a estimativa pode confundir instrumentos, voz e harmônicos. A V0.3.1 é um rastreador focado e experimental, não uma separação de stems nem uma transcrição perfeita.

## O que ainda não está pronto

- Separação automática de voz, instrumentos e bateria.
- Editor visual de notas.
- Visualizador com barras descendentes e teclado sincronizado.
- Exportação MP4 vertical 9:16 e horizontal 16:9.

## Instalação no Windows

1. Baixe ou clone o repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12, o ambiente virtual e as dependências.
4. Verifica FFmpeg e prepara FluidSynth 2.6.4 + GeneralUser GS 2.0.3 localmente.
5. Abra `http://127.0.0.1:8765` quando o navegador iniciar.

FluidSynth e o SoundFont ficam locais em `.tools/` e `assets/soundfonts/`. Os arquivos baixados são verificados por SHA-256. Nenhuma faixa enviada é incorporada ao repositório.

## Instalação manual

Requisitos: Python 3.12, FFmpeg, FluidSynth e SoundFont GeneralUser GS em `assets/soundfonts/GeneralUser-GS.sf2`.

```bat
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Abra `http://127.0.0.1:8765`.

## Testes

Execute:

```bat
python -m unittest discover -s tests -v
```

Os testes verificam o rastreamento de uma melodia principal e uma linha grave, a rejeição de um tom de acorde mais fraco, os canais/velocities MIDI e o progresso por etapa. Os testes sintéticos não garantem transcrição perfeita de todas as músicas.

## Estrutura

- `app.py`: serviço local, upload e progresso.
- `piano_engine/analysis.py`: rastreamento vetorizado de melodia e baixo.
- `piano_engine/midi.py`: geração MIDI com duas faixas.
- `piano_engine/synthesis.py`: renderização Grand Piano e normalização do MP3.
- `scripts/setup_audio.ps1`: preparação local do sintetizador e SoundFont.
- `static/`: interface web local.

Versão: `0.3.1`.

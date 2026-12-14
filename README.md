# Piano Studio

Aplicativo local que transforma MP3/WAV em uma interpretação de Grand Piano e exporta um vídeo MP4 sincronizado com as notas.

## V0.4.0

- Análise espectral em maior resolução com filtragem HPSS para reduzir parte dos transientes percussivos.
- Detecção polifônica: múltiplas notas de melodia/harmonia e notas graves podem soar ao mesmo tempo.
- Uma única faixa MIDI de piano, evitando alternância artificial entre instrumentos.
- Renderização com FluidSynth + GeneralUser GS, polifonia ampliada, reverb moderado e normalização.
- Piano-roll sincronizado com o áudio, com notas verdes (registro superior), azuis (grave) e teclas acesas durante cada nota.
- Exportação MP4 H.264/AAC vertical 9:16 ou horizontal 16:9.

A análise é deliberadamente mais detalhada e pode demorar mais que a V0.3.1. O aplicativo processa uma conversão por vez para controlar a memória de computadores modestos.

**Limitação:** a entrada é uma mixagem completa. O HPSS reduz parte da percussão, mas não separa perfeitamente voz, instrumentos e bateria. A engine estima notas por conteúdo espectral; não promete uma transcrição musical perfeita.

## Instalação no Windows

1. Extraia o ZIP do repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12, dependências, FFmpeg, FluidSynth e o SoundFont.
4. O navegador abre em `http://127.0.0.1:8765`.

FluidSynth e o SoundFont são mantidos localmente. Os áudios enviados e os arquivos gerados ficam na pasta `data/jobs` e não são incluídos no repositório.

## Testes

```bat
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes sintéticos verificam notas simultâneas de acorde e baixo, sobreposição temporal e canal único de Grand Piano. O renderizador MP4 também foi testado com FFmpeg nos dois formatos.

## Estrutura

- `app.py`: API local e etapas da conversão.
- `piano_engine/analysis.py`: análise espectral e rastreamento polifônico.
- `piano_engine/midi.py`: montagem da faixa MIDI de piano.
- `piano_engine/synthesis.py`: renderização do Grand Piano.
- `piano_engine/video.py`: piano-roll e codificação MP4.
- `static/`: interface local.

Versão: `0.4.0`.

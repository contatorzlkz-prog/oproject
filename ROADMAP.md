# Plano de desenvolvimento

## V0.1 — Fundação executável
- [x] Importação MP3/WAV e processamento local.
- [x] Interface, progresso e inicializador Windows.

## V0.2 — Primeira tentativa polifônica
- [x] Estimativa de notas simultâneas.
- [x] Identificação de excesso de notas e artefatos em áudio real.

## V0.3 / V0.3.1 — Grand Piano
- [x] FluidSynth + GeneralUser GS.
- [x] Exportação MP3 e MIDI.
- [x] Ajustes iniciais de continuidade e volume.

## V0.4.0 — Engine polifônica + MP4
- [x] Aumentar a resolução temporal e espectral.
- [x] Reduzir transientes com filtro harmonico/percussivo.
- [x] Detectar órias notas simultâneas na melodia/harmonia e no baixo.
- [x] Reunir tudo em um único canal de piano MIDI.
- [x] Renderizar Grand Piano e exportar MP4 sincronizado.
- [x] Criar saídas 9:16 e 16:9.
- [ ] Validar qualidade final em diferentes músicas no Windows do ususårio.

## Princípios
- Sem APIs externos brigatórios.
- Processamento local; uma conversão por vez para proteger memória.
- Não incluir audióos enviados pelo usuário no repositório.
- Não afirmar separação perfeita de stems nem transcrição perfeita.

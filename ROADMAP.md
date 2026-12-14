# Piano Studio — plano de versões

## V0.1 — Fundação
- [x] Importação MP3/WAV e processamento local.
- [x] Interface, progresso e inicializador Windows.

## V0.2 — Primeira detecção polifônica
- [x] Estimativa de notas simultâneas.
- [x] Ajustes iniciais para reduzir notas aleatórias e artefatos.

## V0.3 / V0.3.1 — Piano e áudio
- [x] FluidSynth + GeneralUser GS.
- [x] Exportação MP3 e MIDI.
- [x] Ajustes iniciais de continuidade e volume.

## V0.4.0 — MP4 e notas simultâneas
- [x] Detecção polifônica de melodia, harmonia e baixo.
- [x] Uma única execução MIDI de piano.
- [x] Renderização de áudio Grand Piano.
- [x] Visualizador com barras descendentes e teclado sincronizado.
- [x] MP4 vertical 9:16 e horizontal 16:9.

## V0.5.0 — Qualidade automática
- [x] Separação local em voz, bateria, baixo e acompanhamento.
- [x] Detecção independente da melodia vocal, harmonia e baixo.
- [x] Detecção rítmica da bateria sem convertê-la em notas de piano.
- [x] Combinação de eventos entre as fontes, removendo duplicações evidentes.
- [x] Conferência do MIDI, nível e duração do MP3, codecs, duração e proporção do MP4.
- [x] Bloqueio de download quando a conferência estrutural reprovar um arquivo.
- [ ] Validar a qualidade musical e o tempo de processamento em diferentes músicas no Windows.

## V0.6 — Interface e fluxo
- [ ] Dividir a conversão em etapas claras e progressivas.
- [ ] Animações discretas entre etapas e nos estados de processamento.
- [ ] Escolha de saída MP3, MP4, MIDI ou WAV.
- [ ] Exibir apenas os controles relevantes para o formato escolhido.
- [ ] Reorganizar HTML e CSS e reduzir poluição visual.

## V0.7 — Auditoria e correções
- [ ] Auditar o comportamento de cada sistema da importação à exportação.
- [ ] Testar diferentes estilos musicais, instrumentos e qualidades de gravação.
- [ ] Identificar erros e recursos parcialmente implementados.
- [ ] Classificar por criticidade e corrigir os problemas prioritários.
- [ ] Repetir os testes após as correções.

## Princípios
- Processamento local, sem API paga obrigatória.
- Não incluir músicas enviadas pelo usuário no repositório.
- Não apresentar estimativas como transcrição perfeita.
- MIDI é o formato para quem quiser fazer ajustes manuais; o fluxo principal deve gerar a melhor interpretação automática possível.

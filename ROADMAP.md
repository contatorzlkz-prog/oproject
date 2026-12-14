# Plano de desenvolvimento

## V0.1 — Fundação executável
- [x] Base limpa do aplicativo musical.
- [x] Inicializador Windows e ambiente local.
- [x] Importação MP3/WAV e seleção de formato.
- [x] API local, progresso e geração MIDI inicial.

## V0.2 — Transcrição polifônica experimental
- [x] Estimativa de várias notas simultâneas.
- [x] Identificação do excesso de notas e notas aleatórias em uma conversão real.
- [x] Medição de longos intervalos sem notas no MP3 de piano.

## V0.3 — Piano e renderização de áudio
- [x] FluidSynth + GeneralUser GS Grand Piano.
- [x] MP3 sintetizado e download do MIDI.
- [x] Reprodução do MP3 dentro da interface.

## V0.3.1 — Correção de continuidade e volume
- [x] Trocar o filtro rígido por rastreamento espectral vetorizado.
- [x] Priorizar uma linha de melodia e uma linha de baixo.
- [x] Reduzir a taxa de amostragem para 11025 Hz e processar FFT em blocos pequenos.
- [x] Filtrar notas instáveis e exigir duração mínima maior para o baixo.
- [x] Aumentar a faixa de velocity MIDI.
- [x] Aplicar compressão moderada e normalização para alvo de -13 LUFS.
- [x] Usar uma faixa real apenas como teste local, sem incluí-la no repositório.
- [ ] Confirmar a qualidade do MP3 V0.3.1 no computador do usuário.

## V0.4 — Editor e visualizador
- [ ] Editor para corrigir notas erradas.
- [ ] Teclado fixo na base e barras descendentes.
- [ ] Azul para baixo e verde para melodia.
- [ ] Teclas iluminadas no instante da nota.
- [ ] Exportação MP4 9:16 e 16:9.

## Princípios
- Sem API paga ou serviço externo obrigatório.
- Processamento local e em blocos.
- Não converter kick e transientes em notas musicais.
- Não apresentar estimativa como transcrição perfeita.

# Plano de desenvolvimento

## V0.1 — Fundação executável
- [x] Criar uma base limpa para o aplicativo musical.
- [x] Criar inicializador Windows que configura o ambiente e inicia o servidor.
- [x] Fixar Python 3.12 e NumPy 1.26.4 para evitar incompatibilidade de binários.
- [x] Validar importação de NumPy e do aplicativo antes de iniciar o servidor.
- [x] Criar interface, importar MP3/WAV e escolher enquadramento.
- [x] Criar análise FFT inicial e gerar MIDI de rascunho.
- [x] Validar a instalação e a geração de MIDI em uma execução real.

## V0.2 — Transcrição polifônica experimental
- [x] Detectar até três notas melódicas e duas notas graves simultâneas.
- [x] Adicionar estimativa de impactos graves.
- [x] Exibir resumo das notas detectadas.
- [x] Reduzir consultas de progresso e adicionar favicon.
- [x] Testar o fluxo com uma música real.
- [x] Identificar excesso de notas e velocity insuficiente a partir do MIDI gerado.

## V0.3 — Piano focado e renderização de áudio
- [x] Reduzir a interpretação para uma melodia principal e uma linha de baixo.
- [x] Descartar quadros ruidosos e mudanças de nota instáveis/curtas.
- [x] Usar velocity MIDI mais forte e canais separados para as duas linhas.
- [x] Integrar FluidSynth com GeneralUser GS Grand Piano.
- [x] Instalar FluidSynth e SoundFont localmente com verificação SHA-256.
- [x] Gerar MP3 de piano com alvo de loudness normalizado.
- [x] Reproduzir e baixar o MP3 dentro da interface.
- [ ] Validar limpeza e volume com o MP3 original do teste anterior.
- [ ] Criar editor visual para corrigir notas.

## V0.4 — Visualizador e vídeo
- [ ] Teclado fixo na base.
- [ ] Barras descendentes com duração real.
- [ ] Azul para baixo e verde para melodia.
- [ ] Teclas iluminadas quando a nota chega ao teclado.
- [ ] Exportação MP4 vertical 9:16 e horizontal 16:9.
- [ ] Progresso real da renderização e pré-visualização.

## Princípios
- Sem API paga ou serviço externo obrigatório.
- Processamento local com uso de memória controlado.
- Não apresentar estimativas como transcrição perfeita.
- O progresso deve refletir etapas reais do trabalho.

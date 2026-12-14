# Plano de desenvolvimento

## V0.1 — Fundação executável
- [x] Criar uma base limpa para o aplicativo musical.
- [x] Criar inicializador Windows que configura o ambiente e inicia o servidor.
- [x] Fixar Python 3.12 e NumPy 1.26.4 para evitar incompatibilidade de binários.
- [x] Validar importação de NumPy e do aplicativo antes de iniciar o servidor.
- [x] Criar uma interface própria para o produto musical.
- [x] Importar MP3/WAV e escolher enquadramento 9:16 ou 16:9.
- [x] Exibir progresso por etapa e mensagem contextual.
- [x] Estimar uma linha melódica e uma linha de baixo com análise FFT.
- [x] Detectar impactos graves de forma aproximada.
- [x] Exportar MIDI de rascunho em duas faixas de piano.
- [ ] Validar a qualidade com músicas reais de estilos diferentes.

## V0.2 — Transcrição polifônica experimental
- [x] Estimar até três notas simultâneas na região melódica.
- [x] Estimar até duas notas simultâneas na região grave.
- [x] Usar janelas FFT diferentes para preservar detalhe temporal na melodia e resolução no baixo.
- [x] Aplicar filtragem heurística para reduzir alguns harmônicos confundidos com notas independentes.
- [x] Reduzir consultas de progresso e evitar requisições sobrepostas.
- [x] Adicionar favicon e resumo das notas detectadas.
- [x] Criar testes sintéticos para acordes, baixo e geração MIDI.
- [ ] Usar o contorno vocal como uma referência de melodia mais robusta, sem exportar a voz.
- [ ] Distinguir baixo afinado de kick e outros transientes com maior precisão.
- [ ] Medir confiança por nota e sinalizar trechos incertos.
- [ ] Incluir editor para mover, apagar, adicionar e alongar notas.
- [ ] Validar a transcrição em músicas reais de diferentes estilos.

## V0.3 — Piano e reprodução
- Integrar FluidSynth.
- Permitir selecionar um SoundFont de piano local.
- Oferecer Grand Piano como timbre padrão.
- Reproduzir a interpretação e comparar com o áudio de referência.

## V0.4 — Visualizador
- Teclado fixo na base.
- Barras de notas descendentes com duração real.
- Azul para baixo/acompanhamento e verde para melodia.
- Teclas iluminadas quando a nota chega ao teclado.
- Controle de velocidade, enquadramento e área visível do teclado.

## V1.0 — Renderização
- Renderizar MP4 vertical 9:16 e horizontal 16:9.
- Sincronizar áudio de piano, animação e linha do tempo.
- Pré-visualizar antes da exportação.
- Exibir progresso real de cada fase de renderização.
- Salvar os projetos localmente e permitir reabrir uma conversão.

## Princípios
- Sem API paga ou serviço externo obrigatório.
- Processamento local, por blocos, com uso de memória controlado.
- Não apresentar análise aproximada como transcrição perfeita.
- O progresso deve refletir etapas reais do trabalho, não uma barra animada sem relação com o processamento.

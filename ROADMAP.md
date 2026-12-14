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
- [x] Detecção neural de notas em cada parte melódica/instrumental.
- [x] Correção por evidências: filtrar notas duvidosas e ajustar início/fim.
- [x] Combinação das fontes em uma única execução de piano e remoção de duplicações evidentes.
- [x] Detecção da bateria como referência rítmica, sem torná-la notas de piano.
- [x] Conferência de MIDI, MP3, MP4, duração, codecs, sincronização, 48 kHz estéreo, resolução e 30 fps.
- [x] Separação ajustada para priorizar qualidade, com seis deslocamentos e 40% de sobreposição.
- [x] Fusão entre faixas com comparação de tempo e sobreposição para eliminar duplicatas sem engolir repetições da mesma fonte.
- [x] Dinâmica de notas recuperadas protegida contra associação com outro pitch.
- [x] Bloqueio de arquivos parciais ou reprovados na conferência.
- [x] Visualizador MP4 revisado: barras alinhadas às teclas, 88 teclas, 30 fps e menos poluição visual.
- [ ] Validar a qualidade musical e o tempo de processamento em diferentes músicas no Windows.

## V0.5.1 — Correções e polimento
- [x] Resolver o conflito entre NumPy 1.26.4 e Audio Separator 0.49.1.
- [x] Fixar NumPy 2.2.6 e alinhar SciPy com a faixa exigida pelo separador.
- [x] Atualizar o inicializador para validar dependências e executar a suíte de testes antes de abrir o app.
- [x] Testar sintaxe e testes offline em Windows e Linux com Python 3.12 / NumPy 2.
- [x] Adicionar validação da resolução completa de dependências no Windows.
- [ ] Confirmar instalação completa e primeira conversão no computador do usuário.

## V0.5.2 — Correção de importação do separador
- [x] Declarar `audioread>=3.1.0,<4` diretamente.
- [x] Validar a importação de `audioread` e do Audio Separator antes de iniciar o aplicativo.
- [x] Testar importação do módulo em Windows e Linux.
- [ ] Confirmar inicialização completa e primeira separação no computador do usuário.

## V0.5.3 — Separação direta e compatibilidade de CPU
- [x] Remover Audio Separator genérico e usar diretamente a API Demucs para as quatro faixas.
- [x] Eliminar a cadeia ONNX que não era usada pelo pipeline de separação.
- [x] Usar uma passagem de deslocamento e 25% de sobreposição.
- [x] Detectar CPUs antigas e desativar oneDNN; tentar novamente uma vez se ocorrer erro de primitive.
- [x] Salvar o traceback por conversão e oferecer link de diagnóstico na interface.
- [x] Baixar modelos pelo CMD e testar as quatro faixas com áudio sintético antes de abrir o site.
- [x] Encaminhar o progresso dos blocos do Demucs para a barra do site.
- [x] Corrigir o caminho de importação do script de preparação e testar execução fora da pasta raiz.
- [ ] Confirmar a primeira separação de uma música real no computador do usuário.

## V0.5.4 — Engine própria sem modelos externos
- [x] Retirar Demucs, Dettato, PyTorch, torchaudio, Audio Separator e ONNX do pipeline de execução.
- [x] Analisar a mixagem original diretamente com HPSS, saliência harmônica e rastreamento polifônico.
- [x] Estimar melodia/harmonia e baixo em paralelo, sem depender de stems neurais.
- [x] Processar espectrograma e filtros em blocos com atualização real de progresso.
- [x] Remover downloads e pré-testes de pesos neurais do inicializador.
- [x] Remover módulos, scripts e testes exclusivos da antiga pipeline neural.
- [x] Limpar caches e pacotes neurais antigos durante a atualização.
- [x] Mostrar na interface que a análise é DSP própria e não separação neural.
- [ ] Validar a qualidade musical com músicas reais em diferentes estilos e gravações no Windows.

## V0.6 — Interface e fluxo
- [ ] Dividir a conversão em etapas claras e progressivas.
- [ ] Animações discretas entre etapas e nos estados de processamento.
- [ ] Escolha de saída MP3, MP4, MIDI ou WAV.
- [ ] Exibir apenas as opções relevantes para o formato escolhido.
- [ ] Reorganizar HTML e CSS e reduzir poluição visual.

## V0.7 — Auditoria e correções
- [ ] Auditar o comportamento de cada sistema da importação à exportação.
- [ ] Testar diferentes estilos musicais, instrumentos e qualidades de gravação.
- [ ] Identificar erros e recursos parcialmente implementados.
- [ ] Classificar por criticidade e corrigir os problemas prioritários.
- [ ] Repetir os testes após as correções.

## Princípios
- Processamento local com engine DSP própria; sem API paga ou pesos neurais obrigatórios.
- Não incluir músicas enviadas pelo usuário no repositório.
- Não apresentar estimativas como transcrição perfeita.
- MIDI é a saída para ajustes manuais em outro programa; não criar editor visual de notas no fluxo principal.
- A engine principal não pode depender de download de modelos treinados para iniciar.

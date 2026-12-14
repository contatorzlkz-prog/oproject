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

## V0.5.0 — Primeira tentativa de qualidade automática (descontinuada)
- [x] Integração experimental de separação e detecção baseadas em modelos externos.
- [x] Identificação de problemas de instalação, dependências e tempo de inicialização.
- [x] Decisão de remover a cadeia neural em favor de uma engine DSP própria na V0.5.4.
- [ ] A separação neural não faz parte da versão atual e não deve ser apresentada como recurso disponível.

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

## V0.5.5 — Detecção e continuidade
- [x] Cobrir as notas médias G3-B3 que ficavam fora da faixa principal.
- [x] Estender a detecção grave de A1 até E1.
- [x] Reduzir o limite mínimo de duração para preservar notas melódicas rápidas.
- [x] Ajustar o filtro relativo para preservar notas de acordes com dinâmica desigual.
- [x] Considerar as notas ativas do quadro anterior para estabilizar acordes sustentados.
- [x] Incluir confiança relativa por evento e testes de registro médio, baixo e notas curtas.
- [ ] Avaliar transcrições auditivamente em músicas reais; testes sintéticos não comprovam precisão universal.

## V0.5.6 — Prévia e exportação em duas etapas
- [x] Gerar e validar MIDI/MP3 antes do MP4.
- [x] Liberar player e download do MP3 antes de iniciar a renderização do vídeo.
- [x] Criar ação separada para iniciar ou repetir a renderização MP4.
- [x] Manter a reprodução da prévia sem recarregar o player durante as atualizações de progresso.
- [x] Cortar a cauda do FluidSynth na duração da fonte e limitar notas MIDI ao fim da faixa.
- [x] Reduzir o custo do piano roll usando somente notas que podem aparecer no horizonte de cada quadro.
- [x] Testar duração do MIDI, filtro de corte, validação da prévia e rota independente do MP4.
- [ ] Validar a duração e a renderização completa com FluidSynth/FFmpeg no computador do usuário.

## V0.5.7 — Redução de artefatos vocais e harmônicos
- [x] Expandir a detecção de sobretons para os primeiros 16 harmônicos.
- [x] Avaliar a força da fundamental com peso maior na seleção de notas.
- [x] Manter candidatos adicionais antes do limite de polifonia, evitando descartar uma fundamental mais fraca antes de explicar seus parciais.
- [x] Reavaliar relações harmônicas após a seleção para não depender da ordem de classificação.
- [x] Adicionar testes com uma fonte harmônica semelhante a voz e com acorde independente.
- [ ] Validar a redução de notas falsas em músicas reais de estilos diferentes.

## V0.5.8 — Rastreamento temporal e estabilidade musical
- [x] Implementar histerese em três quadros para reduzir trocas e cortes de notas sustentadas.
- [x] Unir pequenas falhas somente quando há evidência confiável antes e depois da lacuna.
- [x] Exigir confiança maior em eventos curtos e fracos, preservando ataques curtos fortes.
- [x] Aplicar critério mais rigoroso a eventos curtos do baixo.
- [x] Adicionar testes para picos espectrais isolados, histerese, lacunas e eventos curtos.
- [ ] Validar a redução de fragmentação e falsos eventos em músicas reais.

## V0.5.9 — Harmonic Foundation V2
- [x] Extrair cromagrama por classe de altura a partir da saliência harmônica.
- [x] Estimar tonalidade maior/menor pela distribuição global de classes de altura.
- [x] Comparar tríades maiores, menores e diminutas com suporte de baixo.
- [x] Aplicar decodificação Viterbi com penalidade de transição para estabilizar progressões.
- [x] Filtrar eventos fracos que não combinam com o acorde ou tonalidade estimados.
- [x] Gerar voicings de piano e notas fundamentais de baixo, com condução de vozes entre acordes.
- [x] Adicionar testes de progressão, filtragem e geração de base harmônica.
- [ ] Validar acordes e tonalidade em músicas reais com diferentes estilos e mixagens.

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
